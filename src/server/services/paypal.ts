import { env, isPayPalConfigured } from '../env.ts';

const PAYPAL_BASE =
  env.PAYPAL_ENV === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (!isPayPalConfigured) {
    throw new Error('PayPal no está configurado en el servidor.');
  }
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }

  const basic = Buffer.from(
    `${env.PAYPAL_CLIENT_ID}:${env.PAYPAL_SECRET}`,
  ).toString('base64');

  const res = await fetch(`${PAYPAL_BASE}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  if (!res.ok) {
    throw new Error(`Error autenticando con PayPal (${res.status}).`);
  }

  const data = (await res.json()) as { access_token: string; expires_in?: number };
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + 55 * 60 * 1000,
  };
  return cachedToken.value;
}

export async function createPayPalOrder(params: {
  amount: number;
  currency: string;
  referenceId: string;
  appName: string;
}): Promise<{ id: string; approveUrl: string | null }> {
  const token = await getAccessToken();
  const res = await fetch(`${PAYPAL_BASE}/v2/checkout/orders`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: params.referenceId,
          description: params.appName.slice(0, 120),
          amount: {
            currency_code: params.currency.toUpperCase(),
            value: params.amount.toFixed(2),
          },
        },
      ],
      application_context: {
        return_url: `${env.BASE_URL}/me?paypal=success`,
        cancel_url: `${env.BASE_URL}/me?paypal=cancel`,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Error creando orden en PayPal (${res.status}).`);
  }

  const data = (await res.json()) as {
    id: string;
    links?: Array<{ rel: string; href: string }>;
  };

  const approveLink = data.links?.find((l) => l.rel === 'approve')?.href ?? null;
  return { id: data.id, approveUrl: approveLink };
}

export async function verifyPayPalWebhook(
  headers: Record<string, string | string[] | undefined>,
  rawBody: Buffer,
): Promise<boolean> {
  if (!isPayPalConfigured || !env.PAYPAL_WEBHOOK_ID) {
    return false;
  }

  const headerVal = (name: string): string => {
    const val = headers[name.toLowerCase()];
    return Array.isArray(val) ? val[0] ?? '' : val ?? '';
  };

  let webhookEvent: unknown;
  try {
    webhookEvent = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return false;
  }

  const token = await getAccessToken();
  const res = await fetch(
    `${PAYPAL_BASE}/v1/notifications/verify-webhook-signature`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        auth_algo: headerVal('paypal-auth-algo'),
        cert_url: headerVal('paypal-cert-url'),
        transmission_id: headerVal('paypal-transmission-id'),
        transmission_sig: headerVal('paypal-transmission-sig'),
        transmission_time: headerVal('paypal-transmission-time'),
        webhook_id: env.PAYPAL_WEBHOOK_ID,
        webhook_event: webhookEvent,
      }),
    },
  );

  if (!res.ok) {
    return false;
  }
  const result = (await res.json()) as { verification_status?: string };
  return result.verification_status === 'SUCCESS';
}
