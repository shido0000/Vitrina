import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { apps, appVersions, users } from './schema.ts';
import { sha256Hex } from '../server/services/checksum.ts';
import { putObject } from '../server/storage.ts';

async function seed() {
  // Ensure a catalog publisher record exists for initial sample storefront items
  const ownerId = 'seed-publisher';
  const existingOwner = await db
    .select()
    .from(users)
    .where(eq(users.id, ownerId));

  if (!existingOwner[0]) {
    await db
      .insert(users)
      .values({
        id: ownerId,
        uid: 'seed-publisher-uid',
        email: 'catalogo@vitrina.local',
        displayName: 'Vitrina Studio',
        role: 'OWNER',
        emailOptIn: false,
      })
      .onConflictDoNothing();
  }

  const catalog = [
    {
      id: 'app-pulso-analytics',
      name: 'Pulso Analytics',
      description:
        'Suite de escritorio para análisis de métricas locales, exportación de reportes en CSV/JSON y tableros sin conexión. Incluye instalador multiplataforma y actualizaciones verificadas mediante SHA-256.',
      type: 'DOWNLOAD' as const,
      price: '29.00',
      currency: 'USD',
      maxActivations: 5,
      coverImage: '/src/assets/images/app_studio_analytics_1798036904291.jpg',
      versionId: 'ver-pulso-2-4-0',
      version: '2.4.0',
      changelog:
        'Motor de agregación un 40% más rápido, soporte mejorado para zonas horarias y exportación en lote con integridad verificada.',
      fileName: 'pulso-analytics-2.4.0.txt',
      content:
        'Pulso Analytics v2.4.0\nPaquete de distribución oficial de Vitrina.\nEjecuta el instalador en macOS, Windows o Linux e introduce tu clave de licencia.\n',
    },
    {
      id: 'app-boveda-cipher',
      name: 'Cipher Vault CLI',
      description:
        'Utilidad gratuita de línea de comandos para cifrar respaldos locales con AES-256-GCM y verificar sumas de comprobación antes de archivar. Ideal para flujos de trabajo de desarrollo.',
      type: 'DOWNLOAD' as const,
      price: '0.00',
      currency: 'USD',
      maxActivations: 1,
      coverImage: '/src/assets/images/app_cipher_vault_1798036904012.jpg',
      versionId: 'ver-cipher-1-8-2',
      version: '1.8.2',
      changelog:
        'Verificación en stream para archivos mayores a 10 GB y mensajes de diagnóstico en español.',
      fileName: 'cipher-vault-cli-1.8.2.txt',
      content:
        'Cipher Vault CLI v1.8.2\nHerramienta de cifrado local AES-256-GCM.\nActiva tu licencia personal (1 dispositivo) usando el validador de Vitrina.\n',
    },
    {
      id: 'app-vector-forge',
      name: 'Vector Forge Studio',
      description:
        'Editor vectorial ligero orientado a diagramas técnicos, planos de interfaz y documentación de arquitectura. Pago único con licencia para hasta tres estaciones de trabajo.',
      type: 'DOWNLOAD' as const,
      price: '49.00',
      currency: 'USD',
      maxActivations: 3,
      coverImage: '/src/assets/images/app_vector_forge_1798036904063.jpg',
      versionId: 'ver-vector-3-1-0',
      version: '3.1.0',
      changelog:
        'Guías inteligentes de alineación, exportación SVG optimizada y soporte de fuentes variables.',
      fileName: 'vector-forge-studio-3.1.0.txt',
      content:
        'Vector Forge Studio v3.1.0\nEditor vectorial técnico con exportación SVG limpia.\nLicencia comercial válida hasta en 3 equipos simultáneos.\n',
    },
    {
      id: 'app-cloud-bridge',
      name: 'Puente Web Console',
      description:
        'Aplicación web para monitoreo y coordinación de entregas remotas desde el navegador. Acceso inmediato por redirección directa sin necesidad de clave de licencia local.',
      type: 'WEB' as const,
      price: '0.00',
      currency: 'USD',
      maxActivations: 1,
      coverImage: '/src/assets/images/app_cloud_bridge_1798036904808.jpg',
      versionId: 'ver-bridge-1-2-0',
      version: '1.2.0',
      changelog: 'Nueva vista consolidada de rutas y latencia reducida en paneles web.',
      externalUrl: 'https://developer.mozilla.org/es/',
    },
  ];

  for (const item of catalog) {
    await db
      .insert(apps)
      .values({
        id: item.id,
        ownerId,
        name: item.name,
        description: item.description,
        type: item.type,
        price: item.price,
        currency: item.currency,
        maxActivations: item.maxActivations,
        coverImage: item.coverImage,
        published: true,
      })
      .onConflictDoNothing();

    if (item.type === 'DOWNLOAD' && item.content && item.fileName) {
      const buf = Buffer.from(item.content, 'utf8');
      const fileKey = `apps/${item.id}/${item.version}-${item.fileName}`;
      await putObject(fileKey, buf, 'application/octet-stream');
      const checksum = sha256Hex(buf);

      await db
        .insert(appVersions)
        .values({
          id: item.versionId,
          appId: item.id,
          version: item.version,
          changelog: item.changelog,
          isLatest: true,
          fileKey,
          fileName: item.fileName,
          fileSize: buf.byteLength,
          checksum,
          checksumVerifiedAt: new Date(),
          externalUrl: null,
        })
        .onConflictDoNothing();
    } else if (item.type === 'WEB' && item.externalUrl) {
      await db
        .insert(appVersions)
        .values({
          id: item.versionId,
          appId: item.id,
          version: item.version,
          changelog: item.changelog,
          isLatest: true,
          fileKey: null,
          fileName: null,
          fileSize: null,
          checksum: null,
          checksumVerifiedAt: null,
          externalUrl: item.externalUrl,
        })
        .onConflictDoNothing();
    }
  }

  console.log('Seed completado correctamente (4 aplicaciones publicadas).');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
