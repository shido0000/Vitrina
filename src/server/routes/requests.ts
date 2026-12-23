import crypto from 'node:crypto';
import { Router } from 'express';
import { desc, eq } from 'drizzle-orm';
import multer from 'multer';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  apps,
  appVersions,
  downloadTokens,
  licenses,
  requests,
  users,
} from '../../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import { notifyOwner } from '../services/notify.ts';
import {
  confirmPaymentAndIssue,
  rejectManualPayment,
} from '../services/payments.ts';
import { getObjectStream, putObject, sanitizeFileName } from '../storage.ts';

export const requestsRouter = Router();

const proofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const rejectSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

function validateSafeRedirectUrl(raw: string): string {
  const parsed = new URL(raw);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new HttpError(400, 'URL de redirección inválida.');
  }
  return parsed.toString();
}

requestsRouter.get('/mine', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select({
        id: requests.id,
        status: requests.status,
        paymentMethod: requests.paymentMethod,
        paymentStatus: requests.paymentStatus,
        paymentAmount: requests.paymentAmount,
        paymentCurrency: requests.paymentCurrency,
        paymentProofName: requests.paymentProofName,
        hasProof: requests.paymentProofKey,
        rejectReason: requests.rejectReason,
        confirmedAt: requests.confirmedAt,
        createdAt: requests.createdAt,
        appId: apps.id,
        appName: apps.name,
        appType: apps.type,
        appPrice: apps.price,
        appCurrency: apps.currency,
        appCoverImage: apps.coverImage,
        versionId: appVersions.id,
        versionLabel: appVersions.version,
        fileName: appVersions.fileName,
        checksumVerifiedAt: appVersions.checksumVerifiedAt,
        licenseKey: licenses.key,
        licenseMaxActivations: licenses.maxActivations,
        licenseRevokedAt: licenses.revokedAt,
      })
      .from(requests)
      .innerJoin(apps, eq(requests.appId, apps.id))
      .leftJoin(appVersions, eq(requests.versionId, appVersions.id))
      .leftJoin(licenses, eq(requests.licenseId, licenses.id))
      .where(eq(requests.userId, user.id))
      .orderBy(desc(requests.createdAt));

    res.json({
      requests: rows.map((r) => ({
        id: r.id,
        status: r.status,
        paymentMethod: r.paymentMethod,
        paymentStatus: r.paymentStatus,
        paymentAmount: Number(r.paymentAmount ?? r.appPrice),
        paymentCurrency: r.paymentCurrency ?? r.appCurrency,
        hasProof: Boolean(r.hasProof),
        paymentProofName: r.paymentProofName,
        rejectReason: r.rejectReason,
        confirmedAt: r.confirmedAt,
        createdAt: r.createdAt,
        app: {
          id: r.appId,
          name: r.appName,
          type: r.appType,
          price: Number(r.appPrice),
          currency: r.appCurrency,
          coverImage: r.appCoverImage,
        },
        version: r.versionId
          ? {
              id: r.versionId,
              version: r.versionLabel,
              fileName: r.fileName,
              checksumVerifiedAt: r.checksumVerifiedAt,
            }
          : null,
        license: r.licenseKey
          ? {
              key: r.licenseKey,
              maxActivations: r.licenseMaxActivations,
              revokedAt: r.licenseRevokedAt,
            }
          : null,
      })),
    });
  } catch (err) {
    next(err);
  }
});

requestsRouter.get(
  '/inbox',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res, next) => {
    try {
      const rows = await db
        .select({
          id: requests.id,
          paymentMethod: requests.paymentMethod,
          paymentStatus: requests.paymentStatus,
          paymentAmount: requests.paymentAmount,
          paymentCurrency: requests.paymentCurrency,
          paymentProofKey: requests.paymentProofKey,
          paymentProofName: requests.paymentProofName,
          createdAt: requests.createdAt,
          userEmail: users.email,
          appId: apps.id,
          appName: apps.name,
          appType: apps.type,
        })
        .from(requests)
        .innerJoin(users, eq(requests.userId, users.id))
        .innerJoin(apps, eq(requests.appId, apps.id))
        .where(eq(requests.paymentStatus, 'REVIEW'))
        .orderBy(desc(requests.createdAt));

      res.json({
        inbox: rows.map((r) => ({
          id: r.id,
          paymentMethod: r.paymentMethod,
          paymentStatus: r.paymentStatus,
          paymentAmount: Number(r.paymentAmount ?? 0),
          paymentCurrency: r.paymentCurrency,
          hasProof: Boolean(r.paymentProofKey),
          paymentProofName: r.paymentProofName,
          createdAt: r.createdAt,
          userEmail: r.userEmail,
          app: { id: r.appId, name: r.appName, type: r.appType },
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

requestsRouter.post(
  '/:id/proof',
  requireAuth,
  proofUpload.single('proof'),
  async (req: AuthRequest, res, next) => {
    try {
      const requestId = String(req.params.id);
      const user = req.dbUser!;

      if (!req.file) {
        throw new HttpError(400, 'Debes adjuntar el archivo de comprobante.');
      }

      const [reqRow] = await db
        .select()
        .from(requests)
        .where(eq(requests.id, requestId));

      if (!reqRow) throw new HttpError(404, 'Solicitud no encontrada.');
      if (reqRow.userId !== user.id) {
        throw new HttpError(403, 'No tienes permiso sobre esta solicitud.');
      }
      if (reqRow.paymentMethod !== 'MANUAL') {
        throw new HttpError(
          400,
          'Solo las solicitudes de pago manual admiten comprobante.',
        );
      }
      if (
        reqRow.paymentStatus !== 'PENDING' &&
        reqRow.paymentStatus !== 'REVIEW' &&
        reqRow.paymentStatus !== 'REJECTED'
      ) {
        throw new HttpError(
          400,
          'No es posible subir comprobante en el estado actual.',
        );
      }

      const safeName = sanitizeFileName(req.file.originalname);
      const key = `proofs/${reqRow.id}/${Date.now()}-${safeName}`;
      await putObject(key, req.file.buffer, req.file.mimetype);

      await db
        .update(requests)
        .set({
          paymentProofKey: key,
          paymentProofName: safeName,
          paymentStatus: 'REVIEW',
          confirmedById: null,
          confirmedAt: null,
          rejectReason: null,
        })
        .where(eq(requests.id, reqRow.id));

      const [appRow] = await db
        .select({ name: apps.name })
        .from(apps)
        .where(eq(apps.id, reqRow.appId));

      await notifyOwner('PAYMENT_PROOF', {
        requestId: reqRow.id,
        appName: appRow?.name ?? 'Aplicación',
        buyerEmail: user.email,
      });

      res.json({ ok: true, paymentStatus: 'REVIEW', proofName: safeName });
    } catch (err) {
      next(err);
    }
  },
);

requestsRouter.get(
  '/:id/proof',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const requestId = String(req.params.id);
      const user = req.dbUser!;

      const [reqRow] = await db
        .select()
        .from(requests)
        .where(eq(requests.id, requestId));
      if (!reqRow || !reqRow.paymentProofKey) {
        throw new HttpError(404, 'Comprobante no encontrado.');
      }
      if (reqRow.userId !== user.id && user.role !== 'ADMIN') {
        throw new HttpError(403, 'Acceso denegado.');
      }

      const { stream, contentType } = await getObjectStream(reqRow.paymentProofKey);
      const safeName = sanitizeFileName(reqRow.paymentProofName ?? 'comprobante');
      res.setHeader('Content-Type', contentType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'no-store');
      stream.pipe(res);
    } catch (err) {
      next(err);
    }
  },
);

requestsRouter.post(
  '/:id/confirm',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const requestId = String(req.params.id);
      const result = await confirmPaymentAndIssue({
        requestId,
        confirmedById: req.dbUser!.id,
      });
      if (!result.ok) {
        throw new HttpError(400, result.reason ?? 'No se pudo confirmar.');
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

requestsRouter.post(
  '/:id/reject',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res, next) => {
    try {
      const requestId = String(req.params.id);
      const body = rejectSchema.parse(req.body ?? {});
      const result = await rejectManualPayment({
        requestId,
        confirmedById: req.dbUser!.id,
        reason: body.reason,
      });
      if (!result.ok) {
        throw new HttpError(400, result.reason ?? 'No se pudo rechazar.');
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

requestsRouter.get(
  '/:id/download',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const requestId = String(req.params.id);
      const user = req.dbUser!;

      const [reqRow] = await db
        .select()
        .from(requests)
        .where(eq(requests.id, requestId));

      if (!reqRow) throw new HttpError(404, 'Solicitud no encontrada.');
      if (reqRow.userId !== user.id) {
        throw new HttpError(403, 'No tienes permiso sobre esta solicitud.');
      }

      const [appRow] = await db
        .select()
        .from(apps)
        .where(eq(apps.id, reqRow.appId));
      if (!appRow || appRow.type !== 'DOWNLOAD') {
        throw new HttpError(400, 'Esta aplicación no es descargable.');
      }

      if (
        reqRow.paymentStatus !== 'NOT_REQUIRED' &&
        reqRow.paymentStatus !== 'PAID'
      ) {
        throw new HttpError(
          403,
          'El pago debe estar confirmado antes de descargar.',
        );
      }

      const [versionRow] = reqRow.versionId
        ? await db
            .select()
            .from(appVersions)
            .where(eq(appVersions.id, reqRow.versionId))
        : [];

      if (!versionRow || !versionRow.fileKey) {
        throw new HttpError(404, 'Archivo de versión no disponible.');
      }
      if (!versionRow.checksumVerifiedAt) {
        throw new HttpError(
          409,
          'Descarga bloqueada: el checksum SHA-256 de esta versión aún no está verificado.',
        );
      }

      const [licenseRow] = reqRow.licenseId
        ? await db
            .select()
            .from(licenses)
            .where(eq(licenses.id, reqRow.licenseId))
        : [];

      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

      await db.insert(downloadTokens).values({
        id: crypto.randomUUID(),
        requestId: reqRow.id,
        token,
        expiresAt,
        ip: req.ip ?? null,
      });

      const fileName =
        versionRow.fileName ?? `${sanitizeFileName(appRow.name)}-${versionRow.version}.zip`;

      res.json({
        downloadUrl: `/api/download/${token}`,
        licenseKey: licenseRow?.key ?? null,
        fileName,
        expiresAt,
      });
    } catch (err) {
      next(err);
    }
  },
);

requestsRouter.get(
  '/:id/open',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const requestId = String(req.params.id);
      const user = req.dbUser!;

      const [reqRow] = await db
        .select()
        .from(requests)
        .where(eq(requests.id, requestId));
      if (!reqRow) throw new HttpError(404, 'Solicitud no encontrada.');
      if (reqRow.userId !== user.id) {
        throw new HttpError(403, 'No tienes permiso sobre esta solicitud.');
      }

      const [appRow] = await db
        .select()
        .from(apps)
        .where(eq(apps.id, reqRow.appId));
      if (!appRow || appRow.type !== 'WEB') {
        throw new HttpError(400, 'Esta aplicación no es de tipo web.');
      }
      if (
        reqRow.paymentStatus !== 'NOT_REQUIRED' &&
        reqRow.paymentStatus !== 'PAID'
      ) {
        throw new HttpError(403, 'El pago debe estar confirmado.');
      }

      const [versionRow] = reqRow.versionId
        ? await db
            .select()
            .from(appVersions)
            .where(eq(appVersions.id, reqRow.versionId))
        : [];
      if (!versionRow || !versionRow.externalUrl) {
        throw new HttpError(404, 'URL externa no disponible.');
      }

      const safeUrl = validateSafeRedirectUrl(versionRow.externalUrl);

      await db
        .update(requests)
        .set({ status: 'DELIVERED' })
        .where(eq(requests.id, reqRow.id));

      // Support SPA navigation (Accept: application/json) as well as direct 302 redirect
      if (req.query.format === 'json') {
        res.json({ url: safeUrl });
        return;
      }
      res.redirect(302, safeUrl);
    } catch (err) {
      next(err);
    }
  },
);
