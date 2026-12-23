import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users } from '../../db/schema.ts';
import { env } from '../env.ts';

export async function sendTelegram(
  chatId: string,
  text: string,
): Promise<boolean> {
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) return false;
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
        }),
      },
    );
    return res.ok;
  } catch (err) {
    console.error('Telegram delivery failed:', err);
    return false;
  }
}

export async function sendTelegramToOwner(text: string): Promise<boolean> {
  if (!env.TELEGRAM_OWNER_CHAT_ID) return false;
  return sendTelegram(env.TELEGRAM_OWNER_CHAT_ID, text);
}

export async function sendTelegramToUser(
  userId: string,
  text: string,
): Promise<boolean> {
  const [user] = await db
    .select({ telegramChatId: users.telegramChatId })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.telegramChatId) return false;
  return sendTelegram(user.telegramChatId, text);
}
