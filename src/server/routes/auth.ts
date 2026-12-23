import crypto from 'node:crypto';
import { Router } from 'express';
import { and, count, desc, eq, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { notifications, pushSubs, users } from '../../db/schema.ts';
import { env } from '../env.ts';
import { requireAuth, type AuthRequest, type DbUser } from '../middleware/auth.ts';
import { HttpError } from '../middleware/error.ts';
import {
  hashPassword,
  safeStringEqual,
  signSessionToken,
  verifyPassword,
} from '../services/credentials.ts';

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

const usernameRegex = /^[a-zA-Z0-9._-]+$/;

const loginSchema = z.object({
  identifier: z.string().trim().min(2).max(120),
  password: z.string().min(1).max(200),
});

const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(usernameRegex, 'Solo letras, números, puntos, guiones y guiones bajos.'),
  email: z.string().trim().email().max(160),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(200),
});

const setupAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(usernameRegex, 'Solo letras, números, puntos, guiones y guiones bajos.'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres.').max(200),
  email: z.string().trim().email().max(160).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().max(200).optional(),
  newPassword: z
    .string()
    .min(6, 'La nueva contraseña debe tener al menos 6 caracteres.')
    .max(200)
    .optional(),
  newUsername: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(usernameRegex, 'Solo letras, números, puntos, guiones y guiones bajos.')
    .optional(),
});

function sanitizeUser(user: DbUser) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    canPublish: Boolean(user.canPublish),
    publishFeeMode: user.publishFeeMode === 'PAID' ? 'PAID' : 'FREE',
    publishFeeAmount: Number(user.publishFeeAmount ?? 0),
    publishFeeCurrency: user.publishFeeCurrency || 'USD',
    telegramChatId: user.telegramChatId,
    emailOptIn: user.emailOptIn,
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt,
  };
}

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  const user = req.dbUser!;
  const [unreadRow] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), isNull(notifications.readAt)));

  res.json({
    user: sanitizeUser(user),
    unreadNotifications: Number(unreadRow?.value ?? 0),
  });
});

authRouter.post('/setup-admin', async (req, res, next) => {
  try {
    if (env.ADMIN_USERNAME && env.ADMIN_PASSWORD) {
      throw new HttpError(
        403,
        'Las credenciales de administrador ya están configuradas en el servidor.',
      );
    }

    const body = setupAdminSchema.parse(req.body);
    const usernameLower = body.username.toLowerCase();
    const emailLower = (body.email ?? `${usernameLower}@vitrina.local`).toLowerCase();
    const passwordHash = hashPassword(body.password);

    const created = await db.transaction(async (tx) => {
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

      const [existingConflict] = await tx
        .select({ id: users.id })
        .from(users)
        .where(or(eq(users.username, usernameLower), eq(users.email, emailLower)));

      if (existingConflict) {
        throw new HttpError(409, 'Ese usuario o correo ya está registrado.');
      }

      const id = crypto.randomUUID();
      const [row] = await tx
        .insert(users)
        .values({
          id,
          uid: `local:${id}`,
          username: usernameLower,
          passwordHash,
          email: emailLower,
          displayName: body.username,
          role: 'ADMIN',
        })
        .returning();
      return row;
    });

    const token = signSessionToken(created.id, created.role);
    res.status(201).json({
      token,
      user: sanitizeUser(created),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const idLower = body.identifier.toLowerCase();

    // Env-configured admin credentials always override stored fallback hashes
    if (env.ADMIN_USERNAME && env.ADMIN_PASSWORD) {
      const envUserMatch = safeStringEqual(
        idLower,
        env.ADMIN_USERNAME.trim().toLowerCase(),
      );
      const envPassMatch = safeStringEqual(body.password, env.ADMIN_PASSWORD);
      if (envUserMatch && envPassMatch) {
        const envUsername = env.ADMIN_USERNAME.trim().toLowerCase();
        const envEmail = `${envUsername}@admin.local`;

        let [adminRow] = await db
          .select()
          .from(users)
          .where(or(eq(users.username, envUsername), eq(users.email, envEmail)));

        if (!adminRow) {
          const id = crypto.randomUUID();
          [adminRow] = await db
            .insert(users)
            .values({
              id,
              uid: `env-admin:${envUsername}`,
              username: envUsername,
              passwordHash: null,
              email: envEmail,
              displayName: env.ADMIN_USERNAME.trim(),
              role: 'ADMIN',
            })
            .returning();
        } else if (adminRow.role !== 'ADMIN') {
          [adminRow] = await db
            .update(users)
            .set({ role: 'ADMIN' })
            .where(eq(users.id, adminRow.id))
            .returning();
        }

        const token = signSessionToken(adminRow.id, adminRow.role);
        res.json({ token, user: sanitizeUser(adminRow) });
        return;
      }
    }

    const [found] = await db
      .select()
      .from(users)
      .where(or(eq(users.username, idLower), eq(users.email, idLower)));

    if (!found || !found.passwordHash || !verifyPassword(body.password, found.passwordHash)) {
      throw new HttpError(401, 'Usuario o contraseña incorrectos.');
    }

    const token = signSessionToken(found.id, found.role);
    res.json({ token, user: sanitizeUser(found) });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const usernameLower = body.username.toLowerCase();
    const emailLower = body.email.toLowerCase();

    const [conflict] = await db
      .select({ id: users.id })
      .from(users)
      .where(or(eq(users.username, usernameLower), eq(users.email, emailLower)));

    if (conflict) {
      throw new HttpError(409, 'El usuario o correo ya está en uso.');
    }

    const id = crypto.randomUUID();
    const [created] = await db
      .insert(users)
      .values({
        id,
        uid: `local:${id}`,
        username: usernameLower,
        passwordHash: hashPassword(body.password),
        email: emailLower,
        displayName: body.username,
        role: 'USER',
      })
      .returning();

    const token = signSessionToken(created.id, created.role);
    res.status(201).json({
      token,
      user: sanitizeUser(created),
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/change-password',
  requireAuth,
  async (req: AuthRequest, res, next) => {
    try {
      const user = req.dbUser!;
      const body = changePasswordSchema.parse(req.body);

      if (!body.newPassword && !body.newUsername) {
        throw new HttpError(400, 'Indica un nuevo usuario o una nueva contraseña.');
      }

      if (user.passwordHash) {
        if (!body.currentPassword) {
          throw new HttpError(400, 'Introduce tu contraseña actual.');
        }
        if (!verifyPassword(body.currentPassword, user.passwordHash)) {
          throw new HttpError(401, 'La contraseña actual no es correcta.');
        }
      }

      let nextUsername = user.username;
      if (body.newUsername) {
        const candidate = body.newUsername.toLowerCase();
        if (candidate !== user.username) {
          const [taken] = await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.username, candidate));
          if (taken && taken.id !== user.id) {
            throw new HttpError(409, 'Ese nombre de usuario ya está en uso.');
          }
        }
        nextUsername = candidate;
      }

      const [updated] = await db
        .update(users)
        .set({
          username: nextUsername,
          passwordHash: body.newPassword
            ? hashPassword(body.newPassword)
            : user.passwordHash,
        })
        .where(eq(users.id, user.id))
        .returning();

      res.json({ ok: true, user: sanitizeUser(updated) });
    } catch (err) {
      next(err);
    }
  },
);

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
        user: sanitizeUser(result),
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
        user: sanitizeUser(updated),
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
