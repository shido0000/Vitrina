import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users } from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import { adminEmailSet } from '../env.ts';
import { verifySessionToken } from '../services/credentials.ts';

export type AppRole = 'USER' | 'OWNER' | 'ADMIN';

export interface DbUser {
  id: string;
  uid: string;
  username: string | null;
  passwordHash: string | null;
  email: string;
  displayName: string | null;
  role: AppRole;
  canPublish: boolean;
  publishFeeMode: string;
  publishFeeAmount: string;
  publishFeeCurrency: string;
  telegramChatId: string | null;
  emailOptIn: boolean;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  dbUser?: DbUser;
}

export async function syncFirebaseUser(params: {
  uid: string;
  email: string;
  displayName?: string | null;
}): Promise<DbUser> {
  const emailLower = params.email.trim().toLowerCase();
  const isEnvAdmin = adminEmailSet.has(emailLower);

  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid));

    if (existing[0]) {
      const needsAdminUpgrade = isEnvAdmin && existing[0].role !== 'ADMIN';
      const needsNameUpdate =
        Boolean(params.displayName) &&
        existing[0].displayName !== params.displayName;
      if (needsAdminUpgrade || needsNameUpdate) {
        const [updated] = await db
          .update(users)
          .set({
            email: emailLower,
            displayName: params.displayName ?? existing[0].displayName,
            role: needsAdminUpgrade ? 'ADMIN' : existing[0].role,
          })
          .where(eq(users.id, existing[0].id))
          .returning();
        return updated;
      }
      return existing[0];
    }

    const [created] = await db
      .insert(users)
      .values({
        id: crypto.randomUUID(),
        uid: params.uid,
        email: emailLower,
        displayName: params.displayName ?? null,
        role: isEnvAdmin ? 'ADMIN' : 'USER',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: emailLower,
          displayName: params.displayName ?? null,
        },
      })
      .returning();

    return created;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

async function resolveBearerUser(token: string): Promise<DbUser | null> {
  const session = verifySessionToken(token);
  if (session) {
    const [found] = await db
      .select()
      .from(users)
      .where(eq(users.id, session.sub));
    return found ?? null;
  }

  const decoded = await adminAuth.verifyIdToken(token);
  const email = decoded.email ?? `${decoded.uid}@users.local`;
  return syncFirebaseUser({
    uid: decoded.uid,
    email,
    displayName: decoded.name ?? null,
  });
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No autorizado: falta el token de sesión.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'No autorizado: token vacío.' });
    return;
  }

  try {
    const dbUser = await resolveBearerUser(token);
    if (!dbUser) {
      res.status(401).json({ error: 'No autorizado: sesión no válida.' });
      return;
    }
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth verification error:', error);
    res.status(401).json({ error: 'No autorizado: token inválido o expirado.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const dbUser = await resolveBearerUser(token);
    if (dbUser) req.dbUser = dbUser;
  } catch {
    // Ignore invalid optional token
  }
  next();
};

export const requireRole = (...roles: AppRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    if (!roles.includes(req.dbUser.role)) {
      res.status(403).json({ error: 'Acceso denegado: permisos insuficientes.' });
      return;
    }
    next();
  };
};
