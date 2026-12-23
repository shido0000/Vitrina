import 'dotenv/config';
import { count, desc, eq } from 'drizzle-orm';
import { Bot, run } from 'node-telegram-bot-api/node';
import { db } from '../db/index.ts';
import { apps, requests, users } from '../db/schema.ts';
import { env } from '../server/env.ts';
import {
  confirmPaymentAndIssue,
  rejectManualPayment,
} from '../server/services/payments.ts';

if (!env.TELEGRAM_BOT_TOKEN) {
  console.error(
    'TELEGRAM_BOT_TOKEN no está configurado. Define TELEGRAM_BOT_TOKEN y TELEGRAM_OWNER_CHAT_ID en el entorno.',
  );
  process.exit(1);
}

const ownerChatId = env.TELEGRAM_OWNER_CHAT_ID.trim();
const bot = new Bot(env.TELEGRAM_BOT_TOKEN);

function isOwner(chatId: number | string | undefined): boolean {
  if (!ownerChatId || chatId === undefined) return false;
  return String(chatId) === ownerChatId;
}

bot.command('start', async (ctx) => {
  const chatId = ctx.chat?.id;
  if (chatId === undefined) return;
  const authorized = isOwner(chatId);
  const lines = [
    `<b>Vitrina Marketplace Bot</b>`,
    `Tu chat ID: <code>${String(chatId)}</code>`,
    '',
    authorized
      ? 'Comandos disponibles:\n/pending — Lista pagos manuales en revisión\n/confirm &lt;requestId&gt; — Confirma pago y emite licencia\n/reject &lt;requestId&gt; [motivo] — Rechaza comprobante\n/stats — Resumen del marketplace'
      : 'Usa tu chat ID para vincular notificaciones en tu perfil de Vitrina (/me). Los comandos de administración solo responden al propietario configurado.',
  ];
  await ctx.api.sendMessage({
    chat_id: chatId,
    text: lines.join('\n'),
    parse_mode: 'HTML',
  });
});

bot.command('pending', async (ctx) => {
  const chatId = ctx.chat?.id;
  if (!isOwner(chatId) || chatId === undefined) return;

  const rows = await db
    .select({
      id: requests.id,
      amount: requests.paymentAmount,
      currency: requests.paymentCurrency,
      appName: apps.name,
      buyerEmail: users.email,
    })
    .from(requests)
    .innerJoin(apps, eq(requests.appId, apps.id))
    .innerJoin(users, eq(requests.userId, users.id))
    .where(eq(requests.paymentStatus, 'REVIEW'))
    .orderBy(desc(requests.createdAt))
    .limit(20);

  if (rows.length === 0) {
    await ctx.api.sendMessage({
      chat_id: chatId,
      text: 'No hay pagos manuales pendientes en revisión.',
    });
    return;
  }

  const text = rows
    .map(
      (r) =>
        `• <b>${r.appName}</b> (${r.amount ?? '0'} ${r.currency ?? 'USD'})\n  Usuario: ${r.buyerEmail}\n  ID: <code>${r.id}</code>`,
    )
    .join('\n\n');

  await ctx.api.sendMessage({
    chat_id: chatId,
    text: `<b>Pagos en revisión (${rows.length}):</b>\n\n${text}`,
    parse_mode: 'HTML',
  });
});

bot.command('confirm', async (ctx) => {
  const chatId = ctx.chat?.id;
  if (!isOwner(chatId) || chatId === undefined) return;
  const rawArgs = typeof ctx.match === 'string' ? ctx.match.trim() : '';
  const requestId = rawArgs.split(/\s+/)[0];
  if (!requestId) {
    await ctx.api.sendMessage({
      chat_id: chatId,
      text: 'Uso: /confirm <requestId>',
    });
    return;
  }

  const result = await confirmPaymentAndIssue({
    requestId,
    confirmedById: `telegram:${String(chatId)}`,
  });

  if (!result.ok) {
    await ctx.api.sendMessage({
      chat_id: chatId,
      text: `No se pudo confirmar: ${result.reason}`,
    });
    return;
  }

  await ctx.api.sendMessage({
    chat_id: chatId,
    text: result.licenseKey
      ? `Pago confirmado para <code>${requestId}</code>.\nLicencia emitida: <code>${result.licenseKey}</code>`
      : `Pago confirmado para <code>${requestId}</code>.`,
    parse_mode: 'HTML',
  });
});

bot.command('reject', async (ctx) => {
  const chatId = ctx.chat?.id;
  if (!isOwner(chatId) || chatId === undefined) return;
  const rawArgs = typeof ctx.match === 'string' ? ctx.match.trim() : '';
  const parts = rawArgs.split(/\s+/);
  const requestId = parts[0];
  const reason = parts.slice(1).join(' ').trim();
  if (!requestId) {
    await ctx.api.sendMessage({
      chat_id: chatId,
      text: 'Uso: /reject <requestId> [motivo]',
    });
    return;
  }

  const result = await rejectManualPayment({
    requestId,
    confirmedById: `telegram:${String(chatId)}`,
    reason: reason || undefined,
  });

  if (!result.ok) {
    await ctx.api.sendMessage({
      chat_id: chatId,
      text: `No se pudo rechazar: ${result.reason}`,
    });
    return;
  }

  await ctx.api.sendMessage({
    chat_id: chatId,
    text: `Comprobante rechazado para <code>${requestId}</code>.${reason ? ` Motivo: ${reason}` : ''}`,
    parse_mode: 'HTML',
  });
});

bot.command('stats', async (ctx) => {
  const chatId = ctx.chat?.id;
  if (!isOwner(chatId) || chatId === undefined) return;

  const [totalUsers] = await db.select({ value: count() }).from(users);
  const [totalRequests] = await db.select({ value: count() }).from(requests);
  const [paid] = await db
    .select({ value: count() })
    .from(requests)
    .where(eq(requests.paymentStatus, 'PAID'));
  const [review] = await db
    .select({ value: count() })
    .from(requests)
    .where(eq(requests.paymentStatus, 'REVIEW'));

  await ctx.api.sendMessage({
    chat_id: chatId,
    text: [
      '<b>Estadísticas de Vitrina</b>',
      `Usuarios: ${Number(totalUsers?.value ?? 0)}`,
      `Solicitudes totales: ${Number(totalRequests?.value ?? 0)}`,
      `Pagadas: ${Number(paid?.value ?? 0)}`,
      `Pendientes en revisión: ${Number(review?.value ?? 0)}`,
    ].join('\n'),
    parse_mode: 'HTML',
  });
});

console.log('Telegram bot worker iniciado en modo polling.');
run(bot).catch((err) => {
  console.error('Telegram bot stopped with error:', err);
  process.exit(1);
});
