import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  apps,
  licenseActivations,
  licenses,
} from '../../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';

export const licensesRouter = Router();

const validateSchema = z.object({
  appId: z.string().trim().min(1),
  key: z.string().trim().min(5).max(64),
  machineId: z.string().trim().min(1).max(200),
});

licensesRouter.get('/mine', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = req.dbUser!;
    const rows = await db
      .select({
        id: licenses.id,
        key: licenses.key,
        appId: licenses.appId,
        appName: apps.name,
        maxActivations: licenses.maxActivations,
        revokedAt: licenses.revokedAt,
        expiresAt: licenses.expiresAt,
        createdAt: licenses.createdAt,
        activationCount: sql<number>`(SELECT count(*) FROM license_activations la WHERE la.license_id = ${licenses.id})::int`,
      })
      .from(licenses)
      .innerJoin(apps, eq(licenses.appId, apps.id))
      .where(eq(licenses.userId, user.id))
      .orderBy(desc(licenses.createdAt));

    res.json({ licenses: rows });
  } catch (err) {
    next(err);
  }
});

licensesRouter.post('/validate', async (req, res, next) => {
  try {
    const body = validateSchema.parse(req.body);
    const [lic] = await db
      .select()
      .from(licenses)
      .where(eq(licenses.key, body.key.toUpperCase()));

    if (!lic || lic.appId !== body.appId) {
      res.json({ valid: false, reason: 'not_found' });
      return;
    }

    if (lic.revokedAt) {
      res.json({ valid: false, reason: 'revoked' });
      return;
    }

    if (lic.expiresAt && lic.expiresAt.getTime() < Date.now()) {
      res.json({ valid: false, reason: 'expired' });
      return;
    }

    const activations = await db
      .select()
      .from(licenseActivations)
      .where(eq(licenseActivations.licenseId, lic.id));

    const existingMachine = activations.find(
      (a) => a.machineId === body.machineId,
    );

    if (existingMachine) {
      await db
        .update(licenseActivations)
        .set({ lastSeenAt: new Date(), ip: req.ip ?? null })
        .where(eq(licenseActivations.id, existingMachine.id));

      res.json({
        valid: true,
        expiresAt: lic.expiresAt,
        activationsUsed: activations.length,
        maxActivations: lic.maxActivations,
        revalidateAfterSeconds: 86400,
      });
      return;
    }

    if (activations.length >= lic.maxActivations) {
      res.json({
        valid: false,
        reason: 'max_activations',
        activationsUsed: activations.length,
        maxActivations: lic.maxActivations,
      });
      return;
    }

    await db.insert(licenseActivations).values({
      id: crypto.randomUUID(),
      licenseId: lic.id,
      machineId: body.machineId,
      ip: req.ip ?? null,
    });

    res.json({
      valid: true,
      expiresAt: lic.expiresAt,
      activationsUsed: activations.length + 1,
      maxActivations: lic.maxActivations,
      revalidateAfterSeconds: 86400,
    });
  } catch (err) {
    next(err);
  }
});

licensesRouter.post(
  '/:key/revoke',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const key = String(req.params.key).toUpperCase();
      const [lic] = await db
        .select()
        .from(licenses)
        .where(eq(licenses.key, key));

      if (!lic) throw new HttpError(404, 'Licencia no encontrada.');

      const [appRow] = await db
        .select({ ownerId: apps.ownerId })
        .from(apps)
        .where(eq(apps.id, lic.appId));

      const isAdmin = req.dbUser!.role === 'ADMIN';
      const isAuthorizedOwner =
        (req.dbUser!.role === 'OWNER' || req.dbUser!.canPublish) &&
        appRow?.ownerId === req.dbUser!.id;

      if (!isAdmin && !isAuthorizedOwner) {
        throw new HttpError(403, 'Acceso denegado.');
      }

      const now = new Date();
      await db
        .update(licenses)
        .set({ revokedAt: now })
        .where(and(eq(licenses.id, lic.id)));

      res.json({ ok: true, revokedAt: now });
    } catch (err) {
      next(err);
    }
  },
);
