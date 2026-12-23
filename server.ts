import 'dotenv/config';
import cors from 'cors';
import { count, eq } from 'drizzle-orm';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { requests, users, apps } from './src/db/schema.ts';
import {
  env,
  isPayPalConfigured,
  isS3Configured,
  isVapidConfigured,
} from './src/server/env.ts';
import { requireAuth, requireRole } from './src/server/middleware/auth.ts';
import { errorHandler } from './src/server/middleware/error.ts';
import { adminUsersRouter } from './src/server/routes/adminUsers.ts';
import { appsRouter } from './src/server/routes/apps.ts';
import { authRouter } from './src/server/routes/auth.ts';
import { downloadsRouter } from './src/server/routes/downloads.ts';
import { licensesRouter } from './src/server/routes/licenses.ts';
import { requestsRouter } from './src/server/routes/requests.ts';
import { webhooksRouter } from './src/server/routes/webhooks.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const isProd = env.NODE_ENV === 'production';

  app.use(
    helmet({
      contentSecurityPolicy: isProd ? undefined : false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      frameguard: false,
    }),
  );

  const allowedOrigins = env.CORS_ORIGIN
    ? env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.length === 0) {
          callback(null, origin || false);
          return;
        }
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: false,
    }),
  );

  const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', globalLimiter);

  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
  });

  // PayPal webhook MUST read raw JSON bytes BEFORE express.json()
  app.use(
    '/api/webhooks',
    express.raw({ type: 'application/json', limit: '2mb' }),
    webhooksRouter,
  );

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/config/public', async (_req, res, next) => {
    try {
      const [adminCount] = await db
        .select({ value: count() })
        .from(users)
        .where(eq(users.role, 'ADMIN'));

      res.json({
        manualInstructions: env.MANUAL_PAYMENT_INSTRUCTIONS,
        defaultCurrency: env.DEFAULT_CURRENCY,
        paypalConfigured: isPayPalConfigured,
        s3Configured: isS3Configured,
        vapidPublic: isVapidConfigured ? env.VAPID_PUBLIC : null,
        hasAdmin:
          Number(adminCount?.value ?? 0) > 0 ||
          Boolean(env.ADMIN_USERNAME && env.ADMIN_PASSWORD),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get(
    '/api/admin/stats',
    requireAuth,
    requireRole('ADMIN'),
    async (_req, res, next) => {
      try {
        const [totalUsers] = await db.select({ value: count() }).from(users);
        const [totalApps] = await db.select({ value: count() }).from(apps);
        const [totalRequests] = await db
          .select({ value: count() })
          .from(requests);
        const [paidRequests] = await db
          .select({ value: count() })
          .from(requests)
          .where(eq(requests.paymentStatus, 'PAID'));
        const [reviewRequests] = await db
          .select({ value: count() })
          .from(requests)
          .where(eq(requests.paymentStatus, 'REVIEW'));
        const [pendingRequests] = await db
          .select({ value: count() })
          .from(requests)
          .where(eq(requests.paymentStatus, 'PENDING'));

        res.json({
          totalUsers: Number(totalUsers?.value ?? 0),
          totalApps: Number(totalApps?.value ?? 0),
          totalRequests: Number(totalRequests?.value ?? 0),
          paidRequests: Number(paidRequests?.value ?? 0),
          reviewRequests: Number(reviewRequests?.value ?? 0),
          pendingRequests: Number(pendingRequests?.value ?? 0),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  app.use('/api/admin/users', adminUsersRouter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/apps', appsRouter);
  app.use('/api/requests', requestsRouter);
  app.use('/api/download', downloadsRouter);
  app.use('/api/licenses', licensesRouter);

  // Unknown API route returns JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint no encontrado.' });
  });

  // Centralized error handler for API routes
  app.use('/api', errorHandler);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET') {
        next();
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      next();
    });
  }

  app.use(errorHandler);

  const listenPort = isProd ? env.PORT : 3000;
  app.listen(listenPort, '0.0.0.0', () => {
    console.log(`Vitrina server running on http://0.0.0.0:${listenPort}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
