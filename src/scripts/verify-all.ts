import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { apps, appVersions } from '../db/schema.ts';
import { verifyVersionChecksum } from '../server/services/checksum.ts';

async function main() {
  const rows = await db
    .select({
      versionId: appVersions.id,
      version: appVersions.version,
      fileKey: appVersions.fileKey,
      checksum: appVersions.checksum,
      appName: apps.name,
      appType: apps.type,
    })
    .from(appVersions)
    .innerJoin(apps, eq(appVersions.appId, apps.id))
    .where(eq(apps.type, 'DOWNLOAD'));

  if (rows.length === 0) {
    console.log('No hay versiones descargables registradas.');
    process.exit(0);
  }

  let okCount = 0;
  let failCount = 0;

  for (const row of rows) {
    if (!row.fileKey) {
      console.log(`[MISSING] ${row.appName} v${row.version} — sin fileKey`);
      failCount++;
      continue;
    }

    try {
      const result = await verifyVersionChecksum(row.versionId);
      if (result.verified) {
        console.log(
          `[OK] ${row.appName} v${row.version} — SHA-256 ${result.actual?.slice(0, 12)}...`,
        );
        okCount++;
      } else {
        console.error(
          `[CORRUPT] ${row.appName} v${row.version} — esperado=${result.expected} actual=${result.actual}`,
        );
        failCount++;
      }
    } catch (err) {
      console.error(`[ERROR] ${row.appName} v${row.version}`, err);
      failCount++;
    }
  }

  console.log(`\nResumen: ${okCount} verificadas, ${failCount} con fallos.`);
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('verify:all fatal error:', err);
  process.exit(1);
});
