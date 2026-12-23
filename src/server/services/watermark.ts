import type { Response } from 'express';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { getObjectStream, sanitizeFileName } from '../storage.ts';

export interface WatermarkInfo {
  buyerEmail: string;
  requestId: string;
  appName: string;
  version: string;
  timestamp?: string;
}

export function buildTrailer(info: WatermarkInfo): string {
  const ts = info.timestamp ?? new Date().toISOString();
  return `\n---MARKETPLACE-WATERMARK---\nbuyer=${info.buyerEmail}\nrequest=${info.requestId}\napp=${info.appName}\nversion=${info.version}\nts=${ts}\n---END-WATERMARK---\n`;
}

export async function streamWithWatermark(
  res: Response,
  fileKey: string,
  downloadFilename: string,
  info: WatermarkInfo,
): Promise<void> {
  const { stream, contentLength } = await getObjectStream(fileKey);
  const trailer = Buffer.from(buildTrailer(info), 'utf8');
  const safeName = sanitizeFileName(downloadFilename);

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  if (contentLength > 0) {
    res.setHeader('Content-Length', String(contentLength + trailer.byteLength));
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Watermarked', 'true');

  const watermarkTransform = new Transform({
    transform(chunk, _encoding, callback) {
      this.push(chunk);
      callback();
    },
    flush(callback) {
      this.push(trailer);
      callback();
    },
  });

  await pipeline(stream, watermarkTransform, res);
}
