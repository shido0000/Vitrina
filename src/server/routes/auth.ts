import crypto from 'node:crypto';
import { Router } from 'express';
import { count, desc, eq, isNull, and } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { notifications, pushSubs, users } from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';

export const authRouter = Router();

const telegramSchema = z.object({
  chatId: z.string().trim().min(3).max(64),
});

const preferencesSchema = z.object({
  emailOptIn: z.boolean().optional(),
  displayName: z.string().trim().min(1).max(80).optional(),
});

const pushSubSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z
      .object({
        p256dh: z.string().min(1),
        auth: z.string().min(1),
      })
      .optional(),
  }),
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const user = req.dbUser!;
  const [unreadRow] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));

  res.json({
    user: {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      telegramChatId: user.telegramChatId,
      emailOptIn: user.emailOptIn,
      createdAt: user.createdAt,
    },
    unreadNotifications: Number(unreadRow?.value ?? 0),
  });
});

authRouter.post(
  '/bootstrap-admin',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const user = req.dbUser!;
      const result = await db.transaction(async (tx) => {
        const [adminCount] = await tx
          .select({ value: count() })
          .from(users)
          .where(eq(users.role, 'ADMIN'));

        if (Number(adminCount?.value ?? 0) > 0) {
          throw new HttpError(
            403,
            'Ya existe un administrador configurado en el marketplace.',
          );
        }

        const [updated] = await tx
          .update(users)
          .set({ role: 'ADMIN' })
          .where(eq(users.id, user.id))
          .returning();
        return updated;
      });

      res.json({
        ok: true,
        user: {
          id: result.id,
          email: result.email,
          displayName: result.displayName,
          role: result.role,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/telegram/link',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const body = telegramSchema.parse(req.body);
      const user = req.dbUser!;
      const [updated] = await db
        .update(users)
        .set({ telegramChatId: body.chatId })
        .where(eq(users.id, user.id))
        .returning();
      res.json({
        ok: true,
        telegramChatId: updated.telegramChatId,
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.patch(
  '/preferences',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const body = preferencesSchema.parse(req.body);
      const user = req.dbUser!;
      const [updated] = await db
        .update(users)
        .set({
          emailOptIn: body.emailOptIn ?? user.emailOptIn,
          displayName: body.displayName ?? user.displayName,
        })
        .where(eq(users.id, user.id))
        .returning();
      res.json({
        ok: true,
        user: {
          id: updated.id,
          email: updated.email,
          displayName: updated.displayName,
          role: updated.role,
          telegramChatId: updated.telegramChatId,
          emailOptIn: updated.emailOptIn,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/push-subscribe',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const body = pushSubSchema.parse(req.body);
      const user = req.dbUser!;
      await db.insert(pushSubs).values({
        id: crypto.randomUUID(),
        userId: user.id,
        subscription: body.subscription,
      });
      res.status(201).json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.get(
  '/notifications',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.dbUser!.id))
        .orderBy(desc(notifications.createdAt))
        .limit(50);
      res.json({ notifications: rows });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/notifications/:id/read',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(notifications.id, id),
            eq(notifications.userId, req.dbUser!.id),
          ),
        );
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/notifications/read-all',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(
            eq(notifications.userId, req.dbUser!.id),
            isNull(notifications.readAt),
          ),
        );
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  },
);
