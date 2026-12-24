import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import multer from 'multer';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  apps,
  appVersions,
  licenses,
  requests,
  users,
  type AppCurrencyPrice,
} from '../../db/schema.ts';
import {
  optionalAuth,
  requireAuth,
  requireRole,
  type AuthRequest,
  type DbUser,
} from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { sha256Hex, verifyVersionChecksum } from '../services/checksum.ts';
import { notifyOwner, notifyUser } from '../services/notify.ts';
import { createPayPalOrder } from '../services/paypal.ts';
import { issueLicense } from '../services/license.ts';
import { env, isPayPalConfigured } from '../env.ts';
import { deleteObject, getObjectStream, putObject, sanitizeFileName } from '../storage.ts';
import { rateLimit } from 'express-rate-limit';

export const appsRouter = Router();

const versionUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 500 * 1024 * 1024 },
});

const coverUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function detectImageType(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buffer.length >= 6 &&
    buffer.subarray(0, 6).toString('ascii').startsWith('GIF8')
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString('ascii') === 'ftyp' &&
    ['avif', 'avis', 'heic', 'mif1'].includes(buffer.subarray(8, 12).toString('ascii'))
  ) {
    const brand = buffer.subarray(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis') {
      return { ext: 'avif', mime: 'image/avif' };
    }
  }
  if (buffer.length >= 2 && buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return { ext: 'bmp', mime: 'image/bmp' };
  }
  return null;
}

const COVER_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  bmp: 'image/bmp',
};

function isSafeCoverUrl(value: string): boolean {
  if (value.startsWith('/')) return !value.startsWith('//');
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function canUserPublish(user: DbUser): boolean {
  return user.role === 'ADMIN' || Boolean(user.canPublish);
}

function canUserManageApp(user: DbUser, ownerId: string): boolean {
  return user.role === 'ADMIN' || (Boolean(user.canPublish) && ownerId === user.id);
}

function normalizeAppPrices(
  inputPrices: AppCurrencyPrice[] | undefined,
  fallbackPrice: number,
  fallbackCurrency: string,
): { primaryPrice: number; primaryCurrency: string; prices: AppCurrencyPrice[] } {
  const cleanFallbackCurrency = fallbackCurrency.trim().toUpperCase() || 'USD';
  const cleanFallbackPrice = Math.max(0, Number(fallbackPrice.toFixed(2)));

  if (!inputPrices || inputPrices.length === 0) {
    return {
      primaryPrice: cleanFallbackPrice,
      primaryCurrency: cleanFallbackCurrency,
      prices: [{ currency: cleanFallbackCurrency, amount: cleanFallbackPrice }],
    };
  }

  const seen = new Set<string>();
  const deduped: AppCurrencyPrice[] = [];
  for (const row of inputPrices) {
    const code = row.currency.trim().toUpperCase();
    if (!code || seen.has(code)) continue;
    seen.add(code);
    deduped.push({ currency: code, amount: Math.max(0, Number(row.amount.toFixed(2))) });
  }

  if (deduped.length === 0) {
    return {
      primaryPrice: cleanFallbackPrice,
      primaryCurrency: cleanFallbackCurrency,
      prices: [{ currency: cleanFallbackCurrency, amount: cleanFallbackPrice }],
    };
  }

  const matched = deduped.find((p) => p.currency === cleanFallbackCurrency);
  const primary = matched ?? deduped[0];
  return {
    primaryPrice: primary.amount,
    primaryCurrency: primary.currency,
    prices: deduped,
  };
}

function getEffectivePrices(appRow: typeof apps.$inferSelect): AppCurrencyPrice[] {
  const baseCurrency = (appRow.currency || 'USD').toUpperCase();
  const basePrice = Number(appRow.price);
  if (Array.isArray(appRow.prices) && appRow.prices.length > 0) {
    const normalized = appRow.prices
      .filter((p) => p && typeof p.currency === 'string' && Number.isFinite(Number(p.amount)))
      .map((p) => ({
        currency: p.currency.toUpperCase(),
        amount: Math.max(0, Number(Number(p.amount).toFixed(2))),
      }));
    if (normalized.length > 0) return normalized;
  }
  return [{ currency: baseCurrency, amount: basePrice }];
}

const requestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes. Intenta de nuevo en un minuto.' },
});

const currencyPriceSchema = z.object({
  currency: z
    .string()
    .trim()
    .min(2, 'Código de moneda inválido.')
    .max(8, 'Código de moneda inválido.')
    .regex(/^[a-zA-Z0-9]+$/, 'La moneda solo debe contener letras o números.'),
  amount: z.coerce
    .number()
    .min(0, 'El precio no puede ser negativo.')
    .max(1000000, 'El precio supera el límite permitido.'),
});

const createAppSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(120, 'El nombre es demasiado largo (máx. 120 caracteres).'),
  description: z
    .string()
    .trim()
    .min(3, 'La descripción debe tener al menos 3 caracteres.')
    .max(4000, 'La descripción es demasiado larga (máx. 4000 caracteres).'),
  type: z.enum(['DOWNLOAD', 'WEB']),
  price: z.coerce
    .number()
    .min(0, 'El precio no puede ser negativo.')
    .max(1000000, 'El precio supera el límite permitido.')
    .default(0),
  currency: z
    .string()
    .trim()
    .min(2, 'La moneda debe tener al menos 2 caracteres (ej: USD).')
    .max(8, 'La moneda no debe superar 8 caracteres.')
    .regex(/^[a-zA-Z0-9]+$/, 'La moneda solo debe contener letras o números.')
    .default('USD'),
  prices: z.array(currencyPriceSchema).max(12, 'Máximo 12 monedas por aplicación.').optional(),
  maxActivations: z.coerce
    .number()
    .int('Las activaciones deben ser un número entero.')
    .min(1, 'Mínimo 1 activación.')
    .max(500, 'Máximo 500 activaciones.')
    .default(5),
  coverImage: z
    .string()
    .trim()
    .max(500)
    .refine(isSafeCoverUrl, 'La URL o ruta de la imagen no es válida.')
    .optional()
    .nullable(),
});

const updateAppSchema = createAppSchema.partial();

const publishSchema = z.object({
  published: z.boolean(),
});

const requestAppSchema = z.object({
  paymentMethod: z.enum(['PAYPAL', 'MANUAL']).optional(),
  currency: z.string().trim().min(2).max(8).optional(),
});

const rejectFeeSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

const createVersionMetaSchema = z.object({
  version: z
    .string()
    .trim()
    .min(1, 'Indica el número de versión.')
    .max(50, 'La versión es demasiado larga.'),
  changelog: z.string().trim().max(4000).optional(),
  externalUrl: z
    .string()
    .trim()
    .url('La URL externa no es válida (debe empezar por https://).')
    .optional(),
  checksum: z
    .string()
    .trim()
    .regex(/^[a-fA-F0-9]{64}$/, 'El SHA-256 debe tener exactamente 64 caracteres hexadecimales.')
    .optional(),
});

function validateSafeExternalUrl(raw: string): string {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new HttpError(400, 'La URL externa debe usar http o https.');
  }
  return parsed.toString();
}

function sanitizeVersionPublic(v: typeof appVersions.$inferSelect) {
  return {
    id: v.id,
    version: v.version,
    changelog: v.changelog,
    isLatest: v.isLatest,
    fileName: v.fileName,
    fileSize: v.fileSize,
    checksum: v.checksum,
    checksumVerifiedAt: v.checksumVerifiedAt,
    createdAt: v.createdAt,
  };
}

appsRouter.get('/', async (_req, res, next) => {
  try {
    const publishedApps = await db
      .select()
      .from(apps)
      .where(eq(apps.published, true))
      .orderBy(desc(apps.createdAt));

    const allLatestVersions = await db
      .select()
      .from(appVersions)
      .where(eq(appVersions.isLatest, true));

    const versionByApp = new Map<string, typeof appVersions.$inferSelect>();
    for (const v of allLatestVersions) {
      versionByApp.set(v.appId, v);
    }

    const result = publishedApps.map((a) => {
      const latest = versionByApp.get(a.id);
      const effectivePrices = getEffectivePrices(a);
      return {
        id: a.id,
        name: a.name,
        description: a.description,
        type: a.type,
        price: Number(a.price),
        currency: a.currency,
        prices: effectivePrices,
        maxActivations: Number(a.price) <= 0 ? 1 : a.maxActivations,
        coverImage: a.coverImage,
        published: a.published,
        createdAt: a.createdAt,
        latestVersion: latest ? sanitizeVersionPublic(latest) : null,
      };
    });

    res.json({ apps: result });
  } catch (err) {
    next(err);
  }
});

appsRouter.get('/mine', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = req.dbUser!;
    const myApps = await db
      .select()
      .from(apps)
      .where(eq(apps.ownerId, user.id))
      .orderBy(desc(apps.createdAt));

    const allVersions = await db
      .select()
      .from(appVersions)
      .orderBy(desc(appVersions.createdAt));

    const versionsMap = new Map<string, typeof appVersions.$inferSelect[]>();
    for (const v of allVersions) {
      const list = versionsMap.get(v.appId) ?? [];
      list.push(v);
      versionsMap.set(v.appId, list);
    }

    res.json({
      apps: myApps.map((a) => ({
        id: a.id,
        ownerId: a.ownerId,
        name: a.name,
        description: a.description,
        type: a.type,
        price: Number(a.price),
        currency: a.currency,
        prices: getEffectivePrices(a),
        maxActivations: a.maxActivations,
        coverImage: a.coverImage,
        published: a.published,
        listingFeeStatus: a.listingFeeStatus,
        listingFeeAmount: Number(a.listingFeeAmount ?? 0),
        listingFeeCurrency: a.listingFeeCurrency || 'USD',
        hasListingProof: Boolean(a.listingFeeProofKey),
        listingFeeProofName: a.listingFeeProofName,
        listingFeeRejectReason: a.listingFeeRejectReason,
        createdAt: a.createdAt,
        versions: (versionsMap.get(a.id) ?? []).map(sanitizeVersionPublic),
      })),
    });
  } catch (err) {
    next(err);
  }
});

appsRouter.get(
  '/admin/listing-fees',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res, next) => {
    try {
      const rows = await db
        .select({
          id: apps.id,
          name: apps.name,
          type: apps.type,
          listingFeeStatus: apps.listingFeeStatus,
          listingFeeAmount: apps.listingFeeAmount,
          listingFeeCurrency: apps.listingFeeCurrency,
          listingFeeProofKey: apps.listingFeeProofKey,
          listingFeeProofName: apps.listingFeeProofName,
          createdAt: apps.createdAt,
          ownerEmail: users.email,
          ownerUsername: users.username,
        })
        .from(apps)
        .innerJoin(users, eq(apps.ownerId, users.id))
        .where(eq(apps.listingFeeStatus, 'REVIEW'))
        .orderBy(desc(apps.createdAt));

      res.json({
        listingFees: rows.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          listingFeeStatus: r.listingFeeStatus,
          listingFeeAmount: Number(r.listingFeeAmount ?? 0),
          listingFeeCurrency: r.listingFeeCurrency || 'USD',
          hasProof: Boolean(r.listingFeeProofKey),
          proofName: r.listingFeeProofName,
          createdAt: r.createdAt,
          ownerEmail: r.ownerEmail,
          ownerUsername: r.ownerUsername,
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.get(
  '/admin/all',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res, next) => {
    try {
      const allApps = await db
        .select({
          app: apps,
          ownerEmail: users.email,
          ownerUsername: users.username,
        })
        .from(apps)
        .innerJoin(users, eq(apps.ownerId, users.id))
        .orderBy(desc(apps.createdAt));

      const allVersions = await db
        .select()
        .from(appVersions)
        .orderBy(desc(appVersions.createdAt));

      const versionsMap = new Map<string, typeof appVersions.$inferSelect[]>();
      for (const v of allVersions) {
        const list = versionsMap.get(v.appId) ?? [];
        list.push(v);
        versionsMap.set(v.appId, list);
      }

      res.json({
        apps: allApps.map(({ app: a, ownerEmail, ownerUsername }) => ({
          id: a.id,
          ownerId: a.ownerId,
          ownerEmail,
          ownerUsername,
          name: a.name,
          description: a.description,
          type: a.type,
          price: Number(a.price),
          currency: a.currency,
          prices: getEffectivePrices(a),
          maxActivations: a.maxActivations,
          coverImage: a.coverImage,
          published: a.published,
          listingFeeStatus: a.listingFeeStatus,
          listingFeeAmount: Number(a.listingFeeAmount ?? 0),
          listingFeeCurrency: a.listingFeeCurrency || 'USD',
          hasListingProof: Boolean(a.listingFeeProofKey),
          listingFeeProofName: a.listingFeeProofName,
          listingFeeRejectReason: a.listingFeeRejectReason,
          createdAt: a.createdAt,
          versions: (versionsMap.get(a.id) ?? []).map(sanitizeVersionPublic),
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.post(
  '/cover',
  requireAuth,
  coverUpload.single('image'),
  async (req: AuthRequest, res, next) => {
    try {
      if (!canUserPublish(req.dbUser!)) {
        throw new HttpError(403, 'No tienes permiso para subir imágenes de portada.');
      }
      if (!req.file) {
        throw new HttpError(400, 'Debes seleccionar una imagen para subir.');
      }
      const detected = detectImageType(req.file.buffer);
      if (!detected) {
        throw new HttpError(
          400,
          'Formato de imagen no admitido. Usa JPG, PNG, WebP, AVIF, BMP o GIF.',
        );
      }
      const fileName = `${crypto.randomUUID()}.${detected.ext}`;
      const key = `covers/${fileName}`;
      await putObject(key, req.file.buffer, detected.mime);
      res.status(201).json({ coverImage: `/api/apps/covers/${fileName}` });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.get('/covers/:file', async (req, res, next) => {
  try {
    const file = String(req.params.file);
    if (!/^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|gif|webp|avif|bmp)$/i.test(file)) {
      throw new HttpError(400, 'Nombre de imagen inválido.');
    }
    const ext = file.split('.').pop()?.toLowerCase() ?? 'jpg';
    const { stream, contentLength } = await getObjectStream(`covers/${file}`);
    res.setHeader('Content-Type', COVER_MIME_BY_EXT[ext] ?? 'image/jpeg');
    if (contentLength > 0) {
      res.setHeader('Content-Length', String(contentLength));
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.on('error', next);
    stream.pipe(res);
  } catch (err) {
    if (err instanceof Error && err.message.includes('no encontrado')) {
      res.status(404).json({ error: 'Imagen no encontrada.' });
      return;
    }
    next(err);
  }
});

appsRouter.get('/:id', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const [appRow] = await db.select().from(apps).where(eq(apps.id, id));
    if (!appRow) {
      throw new HttpError(404, 'Aplicación no encontrada.');
    }

    const canManage = req.dbUser ? canUserManageApp(req.dbUser, appRow.ownerId) : false;
    if (!appRow.published && !canManage) {
      throw new HttpError(404, 'Aplicación no encontrada.');
    }

    const versions = await db
      .select()
      .from(appVersions)
      .where(eq(appVersions.appId, appRow.id))
      .orderBy(desc(appVersions.createdAt));

    const latest = versions.find((v) => v.isLatest) ?? versions[0] ?? null;
    const effectivePrices = getEffectivePrices(appRow);

    res.json({
      app: {
        id: appRow.id,
        ownerId: appRow.ownerId,
        name: appRow.name,
        description: appRow.description,
        type: appRow.type,
        price: Number(appRow.price),
        currency: appRow.currency,
        prices: effectivePrices,
        maxActivations: Number(appRow.price) <= 0 ? 1 : appRow.maxActivations,
        coverImage: appRow.coverImage,
        published: appRow.published,
        ...(canManage
          ? {
              listingFeeStatus: appRow.listingFeeStatus,
              listingFeeAmount: Number(appRow.listingFeeAmount ?? 0),
              listingFeeCurrency: appRow.listingFeeCurrency || 'USD',
              hasListingProof: Boolean(appRow.listingFeeProofKey),
              listingFeeProofName: appRow.listingFeeProofName,
              listingFeeRejectReason: appRow.listingFeeRejectReason,
            }
          : {}),
        createdAt: appRow.createdAt,
        latestVersion: latest ? sanitizeVersionPublic(latest) : null,
        versions: versions.map((v) =>
          canManage
            ? { ...sanitizeVersionPublic(v), hasFile: Boolean(v.fileKey), hasExternalUrl: Boolean(v.externalUrl) }
            : sanitizeVersionPublic(v),
        ),
      },
    });
  } catch (err) {
    next(err);
  }
});

appsRouter.post(
  '/',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const user = req.dbUser!;
      if (!canUserPublish(user)) {
        throw new HttpError(
          403,
          'No tienes permiso para subir aplicaciones. Solicita acceso al administrador.',
        );
      }

      const body = createAppSchema.parse(req.body);
      const { primaryPrice, primaryCurrency, prices } = normalizeAppPrices(
        body.prices,
        body.price,
        body.currency,
      );

      const isAdmin = user.role === 'ADMIN';
      const feeAmountNum = Number(user.publishFeeAmount ?? 0);
      const requiresFee = !isAdmin && user.publishFeeMode === 'PAID' && feeAmountNum > 0;

      const id = crypto.randomUUID();
      const [created] = await db
        .insert(apps)
        .values({
          id,
          ownerId: user.id,
          name: body.name,
          description: body.description,
          type: body.type,
          price: primaryPrice.toFixed(2),
          currency: primaryCurrency,
          prices,
          maxActivations: primaryPrice <= 0 ? 1 : body.maxActivations,
          coverImage: body.coverImage || null,
          published: false,
          listingFeeStatus: requiresFee ? 'PENDING' : 'NOT_REQUIRED',
          listingFeeAmount: requiresFee ? feeAmountNum.toFixed(2) : '0.00',
          listingFeeCurrency: requiresFee ? (user.publishFeeCurrency || 'USD').toUpperCase() : 'USD',
        })
        .returning();

      res.status(201).json({
        app: {
          ...created,
          price: Number(created.price),
          prices: getEffectivePrices(created),
          listingFeeAmount: Number(created.listingFeeAmount ?? 0),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.patch(
  '/:id',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const user = req.dbUser!;
      const body = updateAppSchema.parse(req.body);
      const [existing] = await db.select().from(apps).where(eq(apps.id, id));
      if (!existing) throw new HttpError(404, 'Aplicación no encontrada.');
      if (!canUserManageApp(user, existing.ownerId)) {
        throw new HttpError(403, 'No tienes permiso para editar esta aplicación.');
      }

      const fallbackPrice = body.price ?? Number(existing.price);
      const fallbackCurrency = body.currency ?? existing.currency;
      const shouldUpdatePrices =
        body.prices !== undefined || body.price !== undefined || body.currency !== undefined;

      const normalized = shouldUpdatePrices
        ? normalizeAppPrices(
            body.prices ?? (body.price !== undefined || body.currency !== undefined ? undefined : getEffectivePrices(existing)),
            fallbackPrice,
            fallbackCurrency,
          )
        : {
            primaryPrice: Number(existing.price),
            primaryCurrency: existing.currency,
            prices: getEffectivePrices(existing),
          };

      const [updated] = await db
        .update(apps)
        .set({
          name: body.name ?? existing.name,
          description: body.description ?? existing.description,
          type: body.type ?? existing.type,
          price: normalized.primaryPrice.toFixed(2),
          currency: normalized.primaryCurrency,
          prices: normalized.prices,
          maxActivations:
            normalized.primaryPrice <= 0 ? 1 : (body.maxActivations ?? existing.maxActivations),
          coverImage:
            body.coverImage !== undefined ? body.coverImage : existing.coverImage,
        })
        .where(eq(apps.id, id))
        .returning();

      res.json({
        app: {
          ...updated,
          price: Number(updated.price),
          prices: getEffectivePrices(updated),
          listingFeeAmount: Number(updated.listingFeeAmount ?? 0),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.patch(
  '/:id/publish',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const user = req.dbUser!;
      const body = publishSchema.parse(req.body);
      const [existing] = await db.select().from(apps).where(eq(apps.id, id));
      if (!existing) throw new HttpError(404, 'Aplicación no encontrada.');
      if (!canUserManageApp(user, existing.ownerId)) {
        throw new HttpError(403, 'No tienes permiso para cambiar el estado de esta aplicación.');
      }

      if (
        body.published &&
        user.role !== 'ADMIN' &&
        existing.listingFeeStatus !== 'NOT_REQUIRED' &&
        existing.listingFeeStatus !== 'PAID'
      ) {
        throw new HttpError(
          403,
          'Debes pagar y obtener la confirmación del administrador antes de publicar esta aplicación.',
        );
      }

      const [updated] = await db
        .update(apps)
        .set({ published: body.published })
        .where(eq(apps.id, id))
        .returning();

      res.json({
        app: {
          ...updated,
          price: Number(updated.price),
          prices: getEffectivePrices(updated),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.post(
  '/:id/listing-proof',
  requireAuth,
  proofUpload.single('proof'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const user = req.dbUser!;
      if (!req.file) {
        throw new HttpError(400, 'Debes adjuntar el comprobante de pago.');
      }

      const [appRow] = await db.select().from(apps).where(eq(apps.id, id));
      if (!appRow) throw new HttpError(404, 'Aplicación no encontrada.');
      if (appRow.ownerId !== user.id && user.role !== 'ADMIN') {
        throw new HttpError(403, 'No tienes permiso sobre esta aplicación.');
      }
      if (
        appRow.listingFeeStatus !== 'PENDING' &&
        appRow.listingFeeStatus !== 'REVIEW' &&
        appRow.listingFeeStatus !== 'REJECTED'
      ) {
        throw new HttpError(400, 'Esta aplicación no requiere comprobante de publicación.');
      }

      const safeName = sanitizeFileName(req.file.originalname);
      const key = `listing-proofs/${appRow.id}/${Date.now()}-${safeName}`;
      await putObject(key, req.file.buffer, req.file.mimetype);

      await db
        .update(apps)
        .set({
          listingFeeProofKey: key,
          listingFeeProofName: safeName,
          listingFeeStatus: 'REVIEW',
          listingFeeRejectReason: null,
        })
        .where(eq(apps.id, id));

      await notifyOwner('PAYMENT_PROOF', {
        appName: `${appRow.name} (tarifa de publicación)`,
        buyerEmail: user.email,
      });

      res.json({ ok: true, listingFeeStatus: 'REVIEW', proofName: safeName });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.get(
  '/:id/listing-proof',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const user = req.dbUser!;
      const [appRow] = await db.select().from(apps).where(eq(apps.id, id));
      if (!appRow || !appRow.listingFeeProofKey) {
        throw new HttpError(404, 'Comprobante no encontrado.');
      }
      if (appRow.ownerId !== user.id && user.role !== 'ADMIN') {
        throw new HttpError(403, 'Acceso denegado.');
      }

      const { stream, contentType } = await getObjectStream(appRow.listingFeeProofKey);
      const safeName = sanitizeFileName(appRow.listingFeeProofName ?? 'comprobante');
      res.setHeader('Content-Type', contentType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.post(
  '/:id/listing-confirm',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const [appRow] = await db.select().from(apps).where(eq(apps.id, id));
      if (!appRow) throw new HttpError(404, 'Aplicación no encontrada.');

      await db
        .update(apps)
        .set({ listingFeeStatus: 'PAID', listingFeeRejectReason: null })
        .where(eq(apps.id, id));

      await notifyUser(appRow.ownerId, 'PAYMENT_CONFIRMED', {
        appName: `${appRow.name} (publicación habilitada)`,
      });

      res.json({ ok: true, listingFeeStatus: 'PAID' });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.post(
  '/:id/listing-reject',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res, next) => {
    try {
      const id = String(req.params.id);
      const body = rejectFeeSchema.parse(req.body ?? {});
      const [appRow] = await db.select().from(apps).where(eq(apps.id, id));
      if (!appRow) throw new HttpError(404, 'Aplicación no encontrada.');

      await db
        .update(apps)
        .set({
          listingFeeStatus: 'REJECTED',
          listingFeeRejectReason: body.reason ?? 'Comprobante inválido o incompleto.',
        })
        .where(eq(apps.id, id));

      await notifyUser(appRow.ownerId, 'PAYMENT_REJECTED', {
        appName: `${appRow.name} (tarifa de publicación)`,
        reason: body.reason ?? 'Comprobante inválido o incompleto.',
      });

      res.json({ ok: true, listingFeeStatus: 'REJECTED' });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.delete(
  '/:id',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const user = req.dbUser!;
      const [existing] = await db.select().from(apps).where(eq(apps.id, id));
      if (!existing) throw new HttpError(404, 'Aplicación no encontrada.');
      if (!canUserManageApp(user, existing.ownerId)) {
        throw new HttpError(403, 'No tienes permiso para eliminar esta aplicación.');
      }

      const versions = await db
        .select({ fileKey: appVersions.fileKey })
        .from(appVersions)
        .where(eq(appVersions.appId, id));

      await db.delete(apps).where(eq(apps.id, id));

      for (const v of versions) {
        if (v.fileKey) {
          deleteObject(v.fileKey).catch(() => {});
        }
      }

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.post(
  '/:id/versions',
  requireAuth,
  versionUpload.single('file'),
  async (req: AuthRequest, res, next) => {
    try {
      const appId = String(req.params.id);
      const user = req.dbUser!;
      const [appRow] = await db.select().from(apps).where(eq(apps.id, appId));
      if (!appRow) throw new HttpError(404, 'Aplicación no encontrada.');
      if (!canUserManageApp(user, appRow.ownerId)) {
        throw new HttpError(403, 'No tienes permiso para subir versiones a esta aplicación.');
      }

      const meta = createVersionMetaSchema.parse({
        version: req.body?.version,
        changelog: req.body?.changelog || undefined,
        externalUrl: req.body?.externalUrl || undefined,
        checksum: req.body?.checksum || undefined,
      });

      const versionId = crypto.randomUUID();
      let fileKey: string | null = null;
      let fileName: string | null = null;
      let fileSize: number | null = null;
      let checksum: string | null = null;
      let checksumVerifiedAt: Date | null = null;
      let externalUrl: string | null = null;

      if (appRow.type === 'DOWNLOAD') {
        if (!req.file) {
          throw new HttpError(
            400,
            'Debes adjuntar el archivo binario para una aplicación descargable.',
          );
        }
        const computed = sha256Hex(req.file.buffer);
        if (
          meta.checksum &&
          meta.checksum.toLowerCase() !== computed.toLowerCase()
        ) {
          throw new HttpError(
            400,
            'El checksum SHA-256 enviado no coincide con el archivo.',
          );
        }
        const safeName = sanitizeFileName(req.file.originalname);
        fileKey = `apps/${appRow.id}/${meta.version}-${Date.now()}-${safeName}`;
        await putObject(fileKey, req.file.buffer, req.file.mimetype);
        fileName = safeName;
        fileSize = req.file.size;
        checksum = computed;
        checksumVerifiedAt = new Date();
      } else {
        if (!meta.externalUrl) {
          throw new HttpError(
            400,
            'Debes indicar la URL externa para una aplicación web.',
          );
        }
        externalUrl = validateSafeExternalUrl(meta.externalUrl);
      }

      const created = await db.transaction(async (tx) => {
        await tx
          .update(appVersions)
          .set({ isLatest: false })
          .where(eq(appVersions.appId, appRow.id));

        const [row] = await tx
          .insert(appVersions)
          .values({
            id: versionId,
            appId: appRow.id,
            version: meta.version,
            changelog: meta.changelog ?? null,
            isLatest: true,
            fileKey,
            fileName,
            fileSize,
            checksum,
            checksumVerifiedAt,
            externalUrl,
          })
          .returning();
        return row;
      });

      res.status(201).json({ version: sanitizeVersionPublic(created) });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.post(
  '/:id/versions/:vid/verify',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const appId = String(req.params.id);
      const vid = String(req.params.vid);
      const [appRow] = await db.select().from(apps).where(eq(apps.id, appId));
      if (!appRow) throw new HttpError(404, 'Aplicación no encontrada.');
      if (!canUserManageApp(req.dbUser!, appRow.ownerId)) {
        throw new HttpError(403, 'No tienes permiso para verificar esta versión.');
      }

      const [version] = await db
        .select()
        .from(appVersions)
        .where(and(eq(appVersions.id, vid), eq(appVersions.appId, appId)));
      if (!version) throw new HttpError(404, 'Versión no encontrada.');

      const result = await verifyVersionChecksum(vid);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.get(
  '/:id/licenses',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const appId = String(req.params.id);
      const [appRow] = await db.select().from(apps).where(eq(apps.id, appId));
      if (!appRow) throw new HttpError(404, 'Aplicación no encontrada.');
      if (!canUserManageApp(req.dbUser!, appRow.ownerId)) {
        throw new HttpError(403, 'No tienes permiso para ver las licencias de esta aplicación.');
      }

      const rows = await db
        .select({
          id: licenses.id,
          key: licenses.key,
          maxActivations: licenses.maxActivations,
          revokedAt: licenses.revokedAt,
          expiresAt: licenses.expiresAt,
          createdAt: licenses.createdAt,
          userEmail: users.email,
          activationCount: sql<number>`(SELECT count(*) FROM license_activations la WHERE la.license_id = ${licenses.id})::int`,
        })
        .from(licenses)
        .innerJoin(users, eq(licenses.userId, users.id))
        .where(eq(licenses.appId, appId))
        .orderBy(desc(licenses.createdAt));

      res.json({ licenses: rows });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.post(
  '/:appId/request',
  requestLimiter,
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const appId = String(req.params.appId);
      const user = req.dbUser!;
      const body = requestAppSchema.parse(req.body ?? {});

      const [appRow] = await db.select().from(apps).where(eq(apps.id, appId));
      if (!appRow || !appRow.published) {
        throw new HttpError(404, 'Aplicación no encontrada o no publicada.');
      }

      const [latest] = await db
        .select()
        .from(appVersions)
        .where(
          and(eq(appVersions.appId, appRow.id), eq(appVersions.isLatest, true)),
        );
      if (!latest) {
        throw new HttpError(
          400,
          'Esta aplicación aún no tiene una versión disponible.',
        );
      }

      const availablePrices = getEffectivePrices(appRow);
      let selectedPrice = availablePrices[0];
      if (body.currency) {
        const wanted = body.currency.toUpperCase();
        const found = availablePrices.find((p) => p.currency === wanted);
        if (!found) {
          throw new HttpError(
            400,
            `La moneda "${wanted}" no está disponible para esta aplicación.`,
          );
        }
        selectedPrice = found;
      }

      const priceNum = selectedPrice.amount;
      const currencyCode = selectedPrice.currency;
      const isPaid = priceNum > 0;

      if (isPaid) {
        const method = body.paymentMethod ?? 'PAYPAL';

        const existingRows = await db
          .select()
          .from(requests)
          .where(
            and(eq(requests.userId, user.id), eq(requests.appId, appRow.id)),
          )
          .orderBy(desc(requests.createdAt));

        const active = existingRows.find(
          (r) =>
            r.paymentStatus === 'PENDING' ||
            r.paymentStatus === 'REVIEW' ||
            r.paymentStatus === 'PAID',
        );

        if (active) {
          const nextStep =
            active.paymentStatus === 'PAID'
              ? appRow.type === 'DOWNLOAD'
                ? 'download'
                : 'redirect'
              : active.paymentMethod === 'MANUAL'
                ? 'manual'
                : 'paypal';

          res.json({
            requestId: active.id,
            existing: true,
            next: nextStep,
            paymentStatus: active.paymentStatus,
            instructions:
              nextStep === 'manual' ? env.MANUAL_PAYMENT_INSTRUCTIONS : undefined,
          });
          return;
        }

        const requestId = crypto.randomUUID();
        const paymentStatus = method === 'PAYPAL' ? 'PENDING' : 'REVIEW';

        await db.insert(requests).values({
          id: requestId,
          appId: appRow.id,
          versionId: latest.id,
          userId: user.id,
          status: 'AUTO_APPROVED',
          paymentMethod: method,
          paymentStatus,
          paymentAmount: priceNum.toFixed(2),
          paymentCurrency: currencyCode,
        });

        await notifyOwner('NEW_REQUEST', {
          requestId,
          appName: appRow.name,
          paymentMethod: method,
          buyerEmail: user.email,
        });

        if (method === 'PAYPAL') {
          if (isPayPalConfigured) {
            const order = await createPayPalOrder({
              amount: priceNum,
              currency: currencyCode,
              referenceId: requestId,
              appName: appRow.name,
            });
            await db
              .update(requests)
              .set({ paymentRef: order.id })
              .where(eq(requests.id, requestId));

            res.status(201).json({
              requestId,
              existing: false,
              next: 'paypal',
              approvalUrl: order.approveUrl,
              orderId: order.id,
            });
            return;
          }

          res.status(201).json({
            requestId,
            existing: false,
            next: 'paypal',
            approvalUrl: null,
            paypalConfigured: false,
            message:
              'La solicitud PayPal fue creada. Configura PAYPAL_CLIENT_ID y PAYPAL_SECRET en el entorno para redirigir al checkout real.',
          });
          return;
        }

        res.status(201).json({
          requestId,
          existing: false,
          next: 'manual',
          instructions: env.MANUAL_PAYMENT_INSTRUCTIONS,
        });
        return;
      }

      // Free app flow
      const requestId = crypto.randomUUID();
      await db.insert(requests).values({
        id: requestId,
        appId: appRow.id,
        versionId: latest.id,
        userId: user.id,
        status: 'AUTO_APPROVED',
        paymentMethod: null,
        paymentStatus: 'NOT_REQUIRED',
        paymentAmount: '0.00',
        paymentCurrency: currencyCode,
      });

      await notifyOwner('NEW_REQUEST', {
        requestId,
        appName: appRow.name,
        paymentMethod: 'GRATIS',
        buyerEmail: user.email,
      });

      if (appRow.type === 'DOWNLOAD') {
        const lic = await issueLicense({
          appId: appRow.id,
          userId: user.id,
          requestId,
          maxActivations: 1,
        });
        await notifyUser(user.id, 'LICENSE_ISSUED', {
          requestId,
          appName: appRow.name,
          licenseKey: lic.key,
        });
        res.status(201).json({
          requestId,
          existing: false,
          next: 'download',
          licenseKey: lic.key,
        });
        return;
      }

      res.status(201).json({
        requestId,
        existing: false,
        next: 'redirect',
      });
    } catch (err) {
      next(err);
    }
  },
);
