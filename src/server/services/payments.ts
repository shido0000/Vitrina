import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { apps, requests } from '../../db/schema.ts';
import { issueLicense } from './license.ts';
import { notifyUser } from './notify.ts';

export async function confirmPaymentAndIssue(params: {
  requestId: string;
  confirmedById: string;
}): Promise<{
  ok: boolean;
  reason?: string;
  requestId: string;
  licenseKey?: string;
}> {
  const [reqRow] = await db
    .select()
    .from(requests)
    .where(eq(requests.id, params.requestId));

  if (!reqRow) {
    return { ok: false, reason: 'Solicitud no encontrada', requestId: params.requestId };
  }
  if (reqRow.paymentStatus === 'PAID') {
    return { ok: false, reason: 'El pago ya está confirmado', requestId: params.requestId };
  }
  if (reqRow.paymentStatus === 'NOT_REQUIRED') {
    return { ok: false, reason: 'La app es gratuita', requestId: params.requestId };
  }

  const [appRow] = await db
    .select()
    .from(apps)
    .where(eq(apps.id, reqRow.appId));

  if (!appRow) {
    return { ok: false, reason: 'Aplicación no encontrada', requestId: params.requestId };
  }

  await db
    .update(requests)
    .set({
      paymentStatus: 'PAID',
      confirmedById: params.confirmedById,
      confirmedAt: new Date(),
      rejectReason: null,
    })
    .where(eq(requests.id, reqRow.id));

  let licenseKey: string | undefined;
  if (appRow.type === 'DOWNLOAD' && !reqRow.licenseId) {
    const isFree = Number(appRow.price) <= 0;
    const maxActivations = isFree ? 1 : Math.max(1, appRow.maxActivations);
    const lic = await issueLicense({
      appId: appRow.id,
      userId: reqRow.userId,
      requestId: reqRow.id,
      maxActivations,
    });
    licenseKey = lic.key;
  }

  await notifyUser(reqRow.userId, 'PAYMENT_CONFIRMED', {
    requestId: reqRow.id,
    appName: appRow.name,
    licenseKey,
  });

  if (licenseKey) {
    await notifyUser(reqRow.userId, 'LICENSE_ISSUED', {
      requestId: reqRow.id,
      appName: appRow.name,
      licenseKey,
    });
  }

  return { ok: true, requestId: reqRow.id, licenseKey };
}

export async function rejectManualPayment(params: {
  requestId: string;
  confirmedById: string;
  reason?: string;
}): Promise<{ ok: boolean; reason?: string; requestId: string }> {
  const [reqRow] = await db
    .select()
    .from(requests)
    .where(eq(requests.id, params.requestId));

  if (!reqRow) {
    return { ok: false, reason: 'Solicitud no encontrada', requestId: params.requestId };
  }
  if (reqRow.paymentStatus === 'PAID') {
    return {
      ok: false,
      reason: 'No se puede rechazar un pago ya confirmado (sin reembolsos)',
      requestId: params.requestId,
    };
  }
  if (reqRow.paymentMethod !== 'MANUAL') {
    return {
      ok: false,
      reason: 'Solo se rechazan comprobantes manuales',
      requestId: params.requestId,
    };
  }

  const [appRow] = await db
    .select()
    .from(apps)
    .where(eq(apps.id, reqRow.appId));

  await db
    .update(requests)
    .set({
      paymentStatus: 'REJECTED',
      confirmedById: params.confirmedById,
      confirmedAt: new Date(),
      rejectReason: params.reason?.trim() || null,
    })
    .where(eq(requests.id, reqRow.id));

  await notifyUser(reqRow.userId, 'PAYMENT_REJECTED', {
    requestId: reqRow.id,
    appName: appRow?.name ?? 'Aplicación',
    reason: params.reason?.trim() || undefined,
  });

  return { ok: true, requestId: reqRow.id };
}
