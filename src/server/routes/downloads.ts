import { Router } from 'express';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  apps,
  appVersions,
  downloadTokens,
  requests,
  users,
} from '../../db/schema.ts';
import { streamWithWatermark } from '../services/watermark.ts';
import { sanitizeFileName } from '../storage.ts';

export const downloadsRouter = Router();

downloadsRouter.get('/:token', async (req, res, next) => {
  try {
    const token = String(req.params.token);
    if (!token || token.length < 16) {
      res.status(410).json({ error: 'Token de descarga inválido o expirado.' });
      return;
    }

    const now = new Date();

    // Atomic single-use claim BEFORE starting the stream
    const claimed = await db
      .update(downloadTokens)
      .set({ usedAt: now, ip: req.ip ?? null })
      .where(
        and(
          eq(downloadTokens.token, token),
          isNull(downloadTokens.usedAt),
          gt(downloadTokens.expiresAt, now),
        ),
      )
      .returning();

    if (!claimed[0]) {
      res
        .status(410)
        .json({ error: 'Token de descarga inexistente, ya usado o expirado.' });
      return;
    }

    const [reqRow] = await db
      .select()
      .from(requests)
      .where(eq(requests.id, claimed[0].requestId));

    if (!reqRow) {
      res.status(404).json({ error: 'Solicitud asociada no encontrada.' });
      return;
    }

    const [appRow] = await db
      .select()
      .from(apps)
      .where(eq(apps.id, reqRow.appId));
    const [buyer] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, reqRow.userId));
    const [versionRow] = reqRow.versionId
      ? await db
          .select()
          .from(appVersions)
          .where(eq(appVersions.id, reqRow.versionId))
      : [];

    if (!appRow || !buyer || !versionRow || !versionRow.fileKey) {
      res.status(404).json({ error: 'Archivo no disponible.' });
      return;
    }

    if (!versionRow.checksumVerifiedAt) {
      res
        .status(409)
        .json({ error: 'Checksum SHA-256 no verificado para esta versión.' });
      return;
    }

    await db
      .update(requests)
      .set({ status: 'DELIVERED' })
      .where(eq(requests.id, reqRow.id));

    const downloadFilename =
      versionRow.fileName ??
      `${sanitizeFileName(appRow.name)}-${versionRow.version}.zip`;

    await streamWithWatermark(res, versionRow.fileKey, downloadFilename, {
      buyerEmail: buyer.email,
      requestId: reqRow.id,
      appName: appRow.name,
      version: versionRow.version,
    });
  } catch (err) {
    next(err);
  }
});
