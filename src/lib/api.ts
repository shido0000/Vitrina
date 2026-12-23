import { authFetch, getIdTokenOrNull } from './firebase.ts';
import type {
  AdminStats,
  AppItem,
  CurrentUser,
  InboxItem,
  LicenseItem,
  NotificationItem,
  PaymentMethod,
  PublicConfig,
  RequestCreationResponse,
  RequestItem,
} from './types.ts';

async function parseResponse<T>(res: Response): Promise<T> {
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : null;
  if (!res.ok) {
    const baseMsg =
      (data && typeof data === 'object' && 'error' in data && String(data.error)) ||
      `Error HTTP ${res.status}`;
    const details =
      data &&
      typeof data === 'object' &&
      'details' in data &&
      Array.isArray(data.details)
        ? data.details
            .map((d: { path?: string; message?: string }) =>
              d.path ? `${d.path}: ${d.message ?? ''}` : d.message ?? '',
            )
            .filter(Boolean)
            .join(' · ')
        : '';
    throw new Error(details ? `${baseMsg} (${details})` : baseMsg);
  }
  return data as T;
}

async function publicGet<T>(url: string): Promise<T> {
  const token = await getIdTokenOrNull().catch(() => null);
  const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(url, { headers });
  return parseResponse<T>(res);
}

export const api = {
  getPublicConfig: () => publicGet<PublicConfig>('/api/config/public'),

  getMe: async () =>
    parseResponse<{ user: CurrentUser; unreadNotifications: number }>(
      await authFetch('/api/auth/me'),
    ),

  bootstrapAdmin: async () =>
    parseResponse<{ ok: boolean; user: CurrentUser }>(
      await authFetch('/api/auth/bootstrap-admin', { method: 'POST' }),
    ),

  setupAdmin: async (payload: {
    username: string;
    password: string;
    email?: string;
  }) => {
    const res = await fetch('/api/auth/setup-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{ token: string; user: CurrentUser }>(res);
  },

  loginWithPassword: async (payload: {
    identifier: string;
    password: string;
  }) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{ token: string; user: CurrentUser }>(res);
  },

  registerWithPassword: async (payload: {
    username: string;
    email: string;
    password: string;
  }) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{ token: string; user: CurrentUser }>(res);
  },

  changePassword: async (payload: {
    currentPassword?: string;
    newPassword?: string;
    newUsername?: string;
  }) =>
    parseResponse<{ ok: boolean; user: CurrentUser }>(
      await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),

  linkTelegram: async (chatId: string) =>
    parseResponse<{ ok: boolean; telegramChatId: string }>(
      await authFetch('/api/auth/telegram/link', {
        method: 'POST',
        body: JSON.stringify({ chatId }),
      }),
    ),

  updatePreferences: async (payload: {
    emailOptIn?: boolean;
    displayName?: string;
  }) =>
    parseResponse<{ ok: boolean; user: CurrentUser }>(
      await authFetch('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    ),

  subscribePush: async (subscription: PushSubscriptionJSON) =>
    parseResponse<{ ok: boolean }>(
      await authFetch('/api/auth/push-subscribe', {
        method: 'POST',
        body: JSON.stringify({ subscription }),
      }),
    ),

  getNotifications: async () =>
    parseResponse<{ notifications: NotificationItem[] }>(
      await authFetch('/api/auth/notifications'),
    ),

  markNotificationRead: async (id: string) =>
    parseResponse<{ ok: boolean }>(
      await authFetch(`/api/auth/notifications/${id}/read`, { method: 'POST' }),
    ),

  markAllNotificationsRead: async () =>
    parseResponse<{ ok: boolean }>(
      await authFetch('/api/auth/notifications/read-all', { method: 'POST' }),
    ),

  listApps: () => publicGet<{ apps: AppItem[] }>('/api/apps'),

  getApp: (id: string) => publicGet<{ app: AppItem }>(`/api/apps/${id}`),

  listAdminApps: async () =>
    parseResponse<{ apps: AppItem[] }>(await authFetch('/api/apps/admin/all')),

  createApp: async (payload: {
    name: string;
    description: string;
    type: 'DOWNLOAD' | 'WEB';
    price: number;
    currency: string;
    maxActivations: number;
    coverImage?: string | null;
  }) =>
    parseResponse<{ app: AppItem }>(
      await authFetch('/api/apps', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),

  uploadCover: async (file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    return parseResponse<{ coverImage: string }>(
      await authFetch('/api/apps/cover', {
        method: 'POST',
        body: fd,
      }),
    );
  },

  updateApp: async (
    id: string,
    payload: Partial<{
      name: string;
      description: string;
      type: 'DOWNLOAD' | 'WEB';
      price: number;
      currency: string;
      maxActivations: number;
      coverImage: string | null;
    }>,
  ) =>
    parseResponse<{ app: AppItem }>(
      await authFetch(`/api/apps/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    ),

  publishApp: async (id: string, published: boolean) =>
    parseResponse<{ app: AppItem }>(
      await authFetch(`/api/apps/${id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ published }),
      }),
    ),

  deleteApp: async (id: string) =>
    parseResponse<{ ok: boolean }>(
      await authFetch(`/api/apps/${id}`, { method: 'DELETE' }),
    ),

  uploadVersion: async (appId: string, formData: FormData) =>
    parseResponse<{ version: AppItem['latestVersion'] }>(
      await authFetch(`/api/apps/${appId}/versions`, {
        method: 'POST',
        body: formData,
      }),
    ),

  verifyVersion: async (appId: string, versionId: string) =>
    parseResponse<{
      verified: boolean;
      expected: string | null;
      actual: string | null;
      verifiedAt: string | null;
    }>(
      await authFetch(`/api/apps/${appId}/versions/${versionId}/verify`, {
        method: 'POST',
      }),
    ),

  getAppLicenses: async (appId: string) =>
    parseResponse<{ licenses: LicenseItem[] }>(
      await authFetch(`/api/apps/${appId}/licenses`),
    ),

  requestApp: async (appId: string, paymentMethod?: PaymentMethod) =>
    parseResponse<RequestCreationResponse>(
      await authFetch(`/api/apps/${appId}/request`, {
        method: 'POST',
        body: JSON.stringify(paymentMethod ? { paymentMethod } : {}),
      }),
    ),

  myRequests: async () =>
    parseResponse<{ requests: RequestItem[] }>(
      await authFetch('/api/requests/mine'),
    ),

  myLicenses: async () =>
    parseResponse<{ licenses: LicenseItem[] }>(
      await authFetch('/api/licenses/mine'),
    ),

  inbox: async () =>
    parseResponse<{ inbox: InboxItem[] }>(
      await authFetch('/api/requests/inbox'),
    ),

  uploadProof: async (requestId: string, file: File) => {
    const fd = new FormData();
    fd.append('proof', file);
    return parseResponse<{
      ok: boolean;
      paymentStatus: string;
      proofName: string;
    }>(
      await authFetch(`/api/requests/${requestId}/proof`, {
        method: 'POST',
        body: fd,
      }),
    );
  },

  fetchProofBlob: async (requestId: string) => {
    const res = await authFetch(`/api/requests/${requestId}/proof`);
    if (!res.ok) {
      throw new Error('No se pudo cargar el comprobante.');
    }
    return {
      blob: await res.blob(),
      contentType: res.headers.get('content-type') ?? 'application/octet-stream',
    };
  },

  confirmRequest: async (requestId: string) =>
    parseResponse<{ ok: boolean; requestId: string; licenseKey?: string }>(
      await authFetch(`/api/requests/${requestId}/confirm`, { method: 'POST' }),
    ),

  rejectRequest: async (requestId: string, reason?: string) =>
    parseResponse<{ ok: boolean; requestId: string }>(
      await authFetch(`/api/requests/${requestId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason || undefined }),
      }),
    ),

  getDownloadToken: async (requestId: string) =>
    parseResponse<{
      downloadUrl: string;
      licenseKey: string | null;
      fileName: string;
      expiresAt: string;
    }>(await authFetch(`/api/requests/${requestId}/download`)),

  getOpenUrl: async (requestId: string) =>
    parseResponse<{ url: string }>(
      await authFetch(`/api/requests/${requestId}/open?format=json`),
    ),

  validateLicense: async (payload: {
    appId: string;
    key: string;
    machineId: string;
  }) => {
    const res = await fetch('/api/licenses/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<{
      valid: boolean;
      reason?: string;
      activationsUsed?: number;
      maxActivations?: number;
      expiresAt?: string | null;
      revalidateAfterSeconds?: number;
    }>(res);
  },

  revokeLicense: async (key: string) =>
    parseResponse<{ ok: boolean; revokedAt: string }>(
      await authFetch(`/api/licenses/${encodeURIComponent(key)}/revoke`, {
        method: 'POST',
      }),
    ),

  adminStats: async () =>
    parseResponse<AdminStats>(await authFetch('/api/admin/stats')),
};

export function formatMoney(amount: number, currency = 'USD'): string {
  if (amount <= 0) return 'Gratis';
  try {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: currency.toUpperCase(),
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
