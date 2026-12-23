import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import multer from 'multer';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  apps,
  appVersions,
  licenseActivations,
  licenses,
  requests,
  users,
} from '../../db/schema.ts';
import {
  optionalAuth,
  requireAuth,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { sha256Hex, verifyVersionChecksum } from '../services/checksum.ts';
import { notifyOwner } from '../services/notify.ts';
import { createPayPalOrder } from '../services/paypal.ts';
import { issueLicense } from '../services/license.ts';
import { notifyUser } from '../services/notify.ts';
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
  limits: { fileSize: 5 * 1024 * 1024 },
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
  return null;
}

const COVER_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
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

const requestLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes. Intenta de nuevo en un minuto.' },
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
    .max(100000, 'El precio supera el límite permitido.'),
  currency: z
    .string()
    .trim()
    .min(3, 'La moneda debe tener al menos 3 letras (ej: USD).')
    .max(5, 'La moneda no debe superar 5 letras.')
    .default('USD'),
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
  // NEVER expose fileKey or externalUrl in public/pre-payment responses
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
      return {
        id: a.id,
        name: a.name,
        description: a.description,
        type: a.type,
        price: Number(a.price),
        currency: a.currency,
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

appsRouter.get(
  '/admin/all',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res, next) => {
    try {
      const allApps = await db.select().from(apps).orderBy(desc(apps.createdAt));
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
        apps: allApps.map((a) => ({
          id: a.id,
          name: a.name,
          description: a.description,
          type: a.type,
          price: Number(a.price),
          currency: a.currency,
          maxActivations: a.maxActivations,
          coverImage: a.coverImage,
          published: a.published,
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
  requireRole('ADMIN'),
  coverUpload.single('image'),
  async (req: AuthRequest, res, next) => {
    try {
      if (!req.file) {
        throw new HttpError(400, 'Debes seleccionar una imagen para subir.');
      }
      const detected = detectImageType(req.file.buffer);
      if (!detected) {
        throw new HttpError(
          400,
          'Formato de imagen no admitido. Usa JPG, PNG, WebP o GIF.',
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
    if (!/^[a-zA-Z0-9._-]+\.(jpg|jpeg|png|gif|webp)$/i.test(file)) {
      throw new HttpError(400, 'Nombre de imagen inválido.');
    }
    const ext = file.split('.').pop()?.toLowerCase() ?? 'jpg';
    const { stream } = await getObjectStream(`covers/${file}`);
    res.setHeader('Content-Type', COVER_MIME_BY_EXT[ext] ?? 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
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

    const isAdmin = req.dbUser?.role === 'ADMIN';
    if (!appRow.published && !isAdmin) {
      throw new HttpError(404, 'Aplicación no encontrada.');
    }

    const versions = await db
      .select()
      .from(appVersions)
      .where(eq(appVersions.appId, appRow.id))
      .orderBy(desc(appVersions.createdAt));

    const latest = versions.find((v) => v.isLatest) ?? versions[0] ?? null;

    res.json({
      app: {
        id: appRow.id,
        name: appRow.name,
        description: appRow.description,
        type: appRow.type,
        price: Number(appRow.price),
        currency: appRow.currency,
        maxActivations: Number(appRow.price) <= 0 ? 1 : appRow.maxActivations,
        coverImage: appRow.coverImage,
        published: appRow.published,
        createdAt: appRow.createdAt,
        latestVersion: latest ? sanitizeVersionPublic(latest) : null,
        versions: versions.map((v) =>
          isAdmin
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
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const body = createAppSchema.parse(req.body);
      const id = crypto.randomUUID();
      const [created] = await db
        .insert(apps)
        .values({
          id,
          ownerId: req.dbUser!.id,
          name: body.name,
          description: body.description,
          type: body.type,
          price: body.price.toFixed(2),
          currency: body.currency.toUpperCase(),
          maxActivations: body.price <= 0 ? 1 : body.maxActivations,
          coverImage: body.coverImage || null,
          published: false,
        })
        .returning();

      res.status(201).json({
        app: {
          ...created,
          price: Number(created.price),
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
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const body = updateAppSchema.parse(req.body);
      const [existing] = await db.select().from(apps).where(eq(apps.id, id));
      if (!existing) throw new HttpError(404, 'Aplicación no encontrada.');

      const nextPrice = body.price ?? Number(existing.price);
      const [updated] = await db
        .update(apps)
        .set({
          name: body.name ?? existing.name,
          description: body.description ?? existing.description,
          type: body.type ?? existing.type,
          price: nextPrice.toFixed(2),
          currency: (body.currency ?? existing.currency).toUpperCase(),
          maxActivations:
            nextPrice <= 0 ? 1 : (body.maxActivations ?? existing.maxActivations),
          coverImage:
            body.coverImage !== undefined ? body.coverImage : existing.coverImage,
        })
        .where(eq(apps.id, id))
        .returning();

      res.json({ app: { ...updated, price: Number(updated.price) } });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.patch(
  '/:id/publish',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const body = publishSchema.parse(req.body);
      const [existing] = await db.select().from(apps).where(eq(apps.id, id));
      if (!existing) throw new HttpError(404, 'Aplicación no encontrada.');

      const [updated] = await db
        .update(apps)
        .set({ published: body.published })
        .where(eq(apps.id, id))
        .returning();

      res.json({ app: { ...updated, price: Number(updated.price) } });
    } catch (err) {
      next(err);
    }
  },
);

appsRouter.delete(
  '/:id',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const [existing] = await db.select().from(apps).where(eq(apps.id, id));
      if (!existing) throw new HttpError(404, 'Aplicación no encontrada.');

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
  requireRole('ADMIN'),
  versionUpload.single('file'),
  async (req: AuthRequest, res, next) => {
    try {
      const appId = String(req.params.id);
      const [appRow] = await db.select().from(apps).where(eq(apps.id, appId));
      if (!appRow) throw new HttpError(404, 'Aplicación no encontrada.');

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
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const appId = String(req.params.id);
      const vid = String(req.params.vid);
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
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const appId = String(req.params.id);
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

      const priceNum = Number(appRow.price);
      const isPaid = priceNum > 0;

      if (isPaid) {
        const method = body.paymentMethod ?? 'PAYPAL';

        // Check active duplicate request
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
          paymentCurrency: appRow.currency,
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
              currency: appRow.currency,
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
        paymentCurrency: appRow.currency,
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
