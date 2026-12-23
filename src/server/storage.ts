import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import fs from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { env, isS3Configured } from './env.ts';

const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), '.storage');

const s3Client = isS3Configured
  ? new S3Client({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY,
        secretAccessKey: env.S3_SECRET_KEY,
      },
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
    })
  : null;

function resolveSafeLocalPath(key: string): string {
  const cleaned = key.replace(/^\/+/, '');
  const resolved = path.resolve(LOCAL_STORAGE_ROOT, cleaned);
  if (!resolved.startsWith(LOCAL_STORAGE_ROOT + path.sep)) {
    throw new Error('Ruta de archivo inválida.');
  }
  return resolved;
}

export function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'file.bin';
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType = 'application/octet-stream',
): Promise<void> {
  if (s3Client) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
    return;
  }

  const target = resolveSafeLocalPath(key);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body);
}

export async function getObjectStream(key: string): Promise<{
  stream: Readable;
  contentLength: number;
  contentType: string;
}> {
  if (s3Client) {
    const out = await s3Client.send(
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
      }),
    );
    if (!out.Body) {
      throw new Error('Archivo no encontrado en almacenamiento.');
    }
    return {
      stream: out.Body as Readable,
      contentLength: Number(out.ContentLength ?? 0),
      contentType: out.ContentType ?? 'application/octet-stream',
    };
  }

  const target = resolveSafeLocalPath(key);
  if (!fs.existsSync(target)) {
    throw new Error('Archivo no encontrado en almacenamiento.');
  }
  const stat = fs.statSync(target);
  return {
    stream: fs.createReadStream(target),
    contentLength: stat.size,
    contentType: 'application/octet-stream',
  };
}

export async function deleteObject(key: string): Promise<void> {
  if (s3Client) {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
      }),
    );
    return;
  }

  const target = resolveSafeLocalPath(key);
  if (fs.existsSync(target)) {
    fs.unlinkSync(target);
  }
}

export async function objectExists(key: string): Promise<boolean> {
  if (s3Client) {
    try {
      await s3Client.send(
        new HeadObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: key,
        }),
      );
      return true;
    } catch {
      return false;
    }
  }
  const target = resolveSafeLocalPath(key);
  return fs.existsSync(target);
}
