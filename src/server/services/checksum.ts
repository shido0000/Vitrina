import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { appVersions } from '../../db/schema.ts';
import { getObjectStream } from '../storage.ts';

export function sha256Hex(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export async function hashFromStorage(fileKey: string): Promise<string> {
  const { stream } = await getObjectStream(fileKey);
  const hash = crypto.createHash('sha256');
  return new Promise((resolve, reject) => {
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

export async function verifyVersionChecksum(versionId: string): Promise<{
  verified: boolean;
  expected: string | null;
  actual: string | null;
  verifiedAt: Date | null;
}> {
  const [version] = await db
    .select()
    .from(appVersions)
    .where(eq(appVersions.id, versionId));

  if (!version || !version.fileKey) {
    return {
      verified: false,
      expected: version?.checksum ?? null,
      actual: null,
      verifiedAt: null,
    };
  }

  const actual = await hashFromStorage(version.fileKey);
  const matches =
    !version.checksum ||
    version.checksum.trim().toLowerCase() === actual.toLowerCase();

  if (matches) {
    const now = new Date();
    await db
      .update(appVersions)
      .set({
        checksum: version.checksum ?? actual,
        checksumVerifiedAt: now,
      })
      .where(eq(appVersions.id, versionId));
    return {
      verified: true,
      expected: version.checksum ?? actual,
      actual,
      verifiedAt: now,
    };
  }

  await db
    .update(appVersions)
    .set({ checksumVerifiedAt: null })
    .where(eq(appVersions.id, versionId));

  return {
    verified: false,
    expected: version.checksum,
    actual,
    verifiedAt: null,
  };
}
