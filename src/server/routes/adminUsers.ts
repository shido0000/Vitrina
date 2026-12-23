import { Router } from 'express';
import { desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { users } from '../../db/schema.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';

export const adminUsersRouter = Router();

const publishAccessSchema = z.object({
  canPublish: z.boolean(),
  publishFeeMode: z.enum(['FREE', 'PAID']).default('FREE'),
  publishFeeAmount: z.coerce
    .number()
    .min(0, 'El costo no puede ser negativo.')
    .max(1000000, 'El costo supera el límite permitido.')
    .default(0),
  publishFeeCurrency: z
    .string()
    .trim()
    .min(2, 'Código de moneda inválido.')
    .max(8, 'Código de moneda inválido.')
    .regex(/^[a-zA-Z0-9]+$/, 'La moneda solo debe contener letras o números.')
    .default('USD'),
});

adminUsersRouter.get(
  '/',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res, next) => {
    try {
      const rows = await db
        .select({
          id: users.id,
          username: users.username,
          email: users.email,
          displayName: users.displayName,
          role: users.role,
          canPublish: users.canPublish,
          publishFeeMode: users.publishFeeMode,
          publishFeeAmount: users.publishFeeAmount,
          publishFeeCurrency: users.publishFeeCurrency,
          createdAt: users.createdAt,
          appCount: sql<number>`(SELECT count(*) FROM apps a WHERE a.owner_id = ${users.id})::int`,
        })
        .from(users)
        .orderBy(desc(users.createdAt));

      res.json({
        users: rows.map((u) => ({
          ...u,
          publishFeeAmount: Number(u.publishFeeAmount ?? 0),
          publishFeeMode: u.publishFeeMode === 'PAID' ? 'PAID' : 'FREE',
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

adminUsersRouter.patch(
  '/:id/publish-access',
  requireAuth,
  requireRole('ADMIN'),
  async (req, res, next) => {
    try {
      const userId = String(req.params.id);
      const body = publishAccessSchema.parse(req.body);

      const [existing] = await db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(eq(users.id, userId));

      if (!existing) {
        throw new HttpError(404, 'Usuario no encontrado.');
      }

      const normalizedMode =
        body.publishFeeMode === 'PAID' && body.publishFeeAmount > 0 ? 'PAID' : 'FREE';
      const normalizedAmount =
        normalizedMode === 'PAID' ? body.publishFeeAmount.toFixed(2) : '0.00';

      const [updated] = await db
        .update(users)
        .set({
          canPublish: body.canPublish,
          publishFeeMode: normalizedMode,
          publishFeeAmount: normalizedAmount,
          publishFeeCurrency: body.publishFeeCurrency.toUpperCase(),
        })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          username: users.username,
          email: users.email,
          displayName: users.displayName,
          role: users.role,
          canPublish: users.canPublish,
          publishFeeMode: users.publishFeeMode,
          publishFeeAmount: users.publishFeeAmount,
          publishFeeCurrency: users.publishFeeCurrency,
          createdAt: users.createdAt,
        });

      res.json({
        user: {
          ...updated,
          publishFeeAmount: Number(updated.publishFeeAmount ?? 0),
          publishFeeMode: updated.publishFeeMode === 'PAID' ? 'PAID' : 'FREE',
        },
      });
    } catch (err) {
      next(err);
    }
  },
);
