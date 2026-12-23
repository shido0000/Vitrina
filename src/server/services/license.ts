import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { licenses, requests } from '../../db/schema.ts';

const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function generateLicenseKey(): string {
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    const bytes = crypto.randomBytes(5);
    let group = '';
    for (let i = 0; i < 5; i++) {
      group += ALPHABET[bytes[i] % ALPHABET.length];
    }
    groups.push(group);
  }
  return groups.join('-');
}

export async function issueLicense(params: {
  appId: string;
  userId: string;
  requestId: string;
  maxActivations: number;
  expiresAt?: Date | null;
}) {
  const key = generateLicenseKey();
  const id = crypto.randomUUID();

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(licenses)
      .values({
        id,
        key,
        appId: params.appId,
        userId: params.userId,
        maxActivations: Math.max(1, params.maxActivations),
        expiresAt: params.expiresAt ?? null,
      })
      .returning();

    await tx
      .update(requests)
      .set({ licenseId: created.id })
      .where(eq(requests.id, params.requestId));

    return created;
  });
}
