import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { Resend } from 'resend';
import * as webPush from 'web-push';
import { db } from '../../db/index.ts';
import { notifications, pushSubs, users } from '../../db/schema.ts';
import { env, isVapidConfigured } from '../env.ts';
import { sendTelegramToOwner, sendTelegramToUser } from './telegram.ts';

export type NotificationType =
  | 'NEW_REQUEST'
  | 'PAYMENT_CONFIRMED'
  | 'PAYMENT_PROOF'
  | 'PAYMENT_REJECTED'
  | 'LICENSE_ISSUED';

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

if (isVapidConfigured) {
  webPush.setVapidDetails(
    env.VAPID_SUBJECT,
    env.VAPID_PUBLIC,
    env.VAPID_PRIVATE,
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatMessage(
  type: NotificationType,
  payload: Record<string, unknown>,
): { title: string; body: string } {
  const appName = String(payload.appName ?? 'Aplicación');
  const reqId = String(payload.requestId ?? '');
  switch (type) {
    case 'NEW_REQUEST':
      return {
        title: `Nueva solicitud: ${appName}`,
        body: `Solicitud ${reqId} registrada (${String(payload.paymentMethod ?? 'Gratis')}).`,
      };
    case 'PAYMENT_CONFIRMED':
      return {
        title: `Pago confirmado: ${appName}`,
        body: `Tu pago fue verificado. Ya puedes acceder o descargar ${appName}.`,
      };
    case 'PAYMENT_PROOF':
      return {
        title: `Comprobante recibido: ${appName}`,
        body: `Se subió un comprobante manual para la solicitud ${reqId}.`,
      };
    case 'PAYMENT_REJECTED':
      return {
        title: `Comprobante rechazado: ${appName}`,
        body: payload.reason
          ? `Motivo: ${String(payload.reason)}. Puedes volver a subir un comprobante.`
          : 'Puedes volver a subir un comprobante desde Mis solicitudes.',
      };
    case 'LICENSE_ISSUED':
      return {
        title: `Licencia emitida: ${appName}`,
        body: `Tu licencia para ${appName} está lista en Mis solicitudes.`,
      };
  }
}

export async function notifyUser(
  userId: string,
  type: NotificationType,
  payload: Record<string, unknown>,
): Promise<void> {
  // Always persist in-app notification
  await db.insert(notifications).values({
    id: crypto.randomUUID(),
    userId,
    type,
    payload,
  });

  const [user] = await db
    .select({
      email: users.email,
      emailOptIn: users.emailOptIn,
      telegramChatId: users.telegramChatId,
    })
    .from(users)
    .where(eq(users.id, userId));

  if (!user) return;
  const { title, body } = formatMessage(type, payload);

  // Email via Resend if opted in
  if (resend && user.emailOptIn && user.email) {
    resend.emails
      .send({
        from: env.EMAIL_FROM,
        to: user.email,
        subject: title,
        html: `<p><strong>${escapeHtml(title)}</strong></p><p>${escapeHtml(body)}</p>`,
      })
      .catch((err) => console.error('Resend error:', err));
  }

  // Telegram if linked
  if (user.telegramChatId) {
    sendTelegramToUser(
      userId,
      `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}`,
    ).catch((err) => console.error('Telegram user notify error:', err));
  }

  // Web Push if VAPID configured and user has subscriptions
  if (isVapidConfigured) {
    const subs = await db
      .select()
      .from(pushSubs)
      .where(eq(pushSubs.userId, userId));
    for (const sub of subs) {
      webPush
        .sendNotification(
          sub.subscription as webPush.PushSubscription,
          JSON.stringify({ title, body, type }),
        )
        .catch(() => {
          // Ignore expired subscriptions quietly
        });
    }
  }
}

export async function notifyOwner(
  type: NotificationType,
  payload: Record<string, unknown>,
): Promise<void> {
  const { title, body } = formatMessage(type, payload);

  // Notify Telegram owner
  sendTelegramToOwner(`<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}`).catch(
    (err) => console.error('Telegram owner notify error:', err),
  );

  // Also record in-app notification for all ADMIN users
  const admins = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, 'ADMIN'));

  for (const admin of admins) {
    await db.insert(notifications).values({
      id: crypto.randomUUID(),
      userId: admin.id,
      type,
      payload,
    });
  }
}
