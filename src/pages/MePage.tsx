import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bell,
  Check,
  Copy,
  Download,
  ExternalLink,
  Upload,
} from 'lucide-react';
import { PaymentStatusText } from '../components/StatusText.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api, formatMoney } from '../lib/api.ts';
import type {
  LicenseItem,
  NotificationItem,
  RequestItem,
} from '../lib/types.ts';

interface MePageProps {
  navigate: (to: string) => void;
}

type Tab = 'requests' | 'licenses' | 'notifications' | 'settings';

const inputClass =
  'w-full rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2.5 text-sm text-[#0F141C] placeholder:text-[#737E92] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25';

export function MePage({ navigate }: MePageProps) {
  const { user, config, loading: authLoading, refreshMe } = useAuth();
  const [tab, setTab] = useState<Tab>('requests');
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [licenses, setLicenses] = useState<LicenseItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [telegramChatId, setTelegramChatId] = useState('');
  const [emailOptIn, setEmailOptIn] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [newUsername, setNewUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [reqRes, licRes, notRes] = await Promise.all([
        api.myRequests(),
        api.myLicenses(),
        api.getNotifications(),
      ]);
      setRequests(reqRes.requests);
      setLicenses(licRes.licenses);
      setNotifications(notRes.notifications);
    } catch (err) {
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error cargando tu cuenta.',
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      setTelegramChatId(user.telegramChatId ?? '');
      setEmailOptIn(user.emailOptIn);
      setNewUsername(user.username ?? '');
      loadData();
    }
  }, [user, loadData]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-sm text-[#525B6B] dark:text-[#94A0B5]">
        Cargando sesión...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
          Inicia sesión para ver tus apps
        </h1>
        <p className="text-sm text-[#525B6B] dark:text-[#94A0B5]">
          Consulta tus solicitudes, claves de licencia y descargas protegidas.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
        >
          Iniciar sesión
        </button>
      </div>
    );
  }

  const handleDownload = async (reqItem: RequestItem) => {
    setMessage(null);
    setBusyId(reqItem.id);
    try {
      const { downloadUrl, licenseKey, fileName } = await api.getDownloadToken(
        reqItem.id,
      );
      const res = await fetch(downloadUrl);
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error ?? 'Error descargando archivo.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setMessage({
        kind: 'ok',
        text: licenseKey
          ? `Descarga iniciada (${fileName}) con marca de agua aplicada. Licencia: ${licenseKey}`
          : `Descarga iniciada (${fileName}) con marca de agua aplicada.`,
      });
      await loadData();
    } catch (err) {
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo descargar.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenWeb = async (reqItem: RequestItem) => {
    setMessage(null);
    setBusyId(reqItem.id);
    try {
      const { url } = await api.getOpenUrl(reqItem.id);
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      await loadData();
    } catch (err) {
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo abrir la aplicación.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadProof = async (
    reqItem: RequestItem,
    e: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMessage(null);
    setBusyId(reqItem.id);
    try {
      await api.uploadProof(reqItem.id, file);
      setMessage({
        kind: 'ok',
        text: `Comprobante "${file.name}" subido correctamente. Tu solicitud está en revisión.`,
      });
      await loadData();
    } catch (err) {
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error subiendo comprobante.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleLinkTelegram = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await api.linkTelegram(telegramChatId.trim());
      await refreshMe();
      setMessage({ kind: 'ok', text: 'Chat ID de Telegram vinculado correctamente.' });
    } catch (err) {
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error vinculando Telegram.',
      });
    }
  };

  const handleChangeCredentials = async (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await api.changePassword({
        currentPassword: currentPassword || undefined,
        newPassword: newPassword || undefined,
        newUsername:
          newUsername.trim() && newUsername.trim().toLowerCase() !== (user?.username ?? '')
            ? newUsername.trim()
            : undefined,
      });
      setCurrentPassword('');
      setNewPassword('');
      await refreshMe();
      setMessage({
        kind: 'ok',
        text: 'Credenciales actualizadas correctamente.',
      });
    } catch (err) {
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error actualizando credenciales.',
      });
    }
  };

  const handleToggleEmail = async () => {
    setMessage(null);
    const next = !emailOptIn;
    setEmailOptIn(next);
    try {
      await api.updatePreferences({ emailOptIn: next });
      await refreshMe();
      setMessage({
        kind: 'ok',
        text: next
          ? 'Notificaciones por correo activadas.'
          : 'Notificaciones por correo desactivadas.',
      });
    } catch (err) {
      setEmailOptIn(!next);
      setMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error guardando preferencias.',
      });
    }
  };

  const handleReadAll = async () => {
    await api.markAllNotificationsRead();
    await loadData();
    await refreshMe();
  };

  const copyKey = (value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(value);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 pb-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-8">
        <div>
          <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
            Panel personal
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
            Mis aplicaciones
          </h1>
          <p className="mt-1 text-sm text-[#525B6B] dark:text-[#94A0B5]">
            {user.username ? `@${user.username} · ` : ''}
            {user.email}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-[#E8EBF2] p-1 overflow-x-auto dark:bg-[#141A26]">
          {(
            [
              { id: 'requests', label: `Solicitudes (${requests.length})` },
              { id: 'licenses', label: `Licencias (${licenses.length})` },
              {
                id: 'notifications',
                label: unreadCount > 0 ? `Notificaciones (${unreadCount})` : 'Notificaciones',
              },
              { id: 'settings', label: 'Ajustes' },
            ] as Array<{ id: Tab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                tab === t.id
                  ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#222B3D] dark:text-[#F3F5F9]'
                  : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {message && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            message.kind === 'ok'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'border-[#F5C2C7] bg-[#FDF2F2] text-[#991B1B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
          }`}
        >
          {message.text}
        </div>
      )}

      {tab === 'requests' && (
        <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-hidden dark:border-[#1E2636] dark:bg-[#121722]">
          {loading ? (
            <div className="p-8 text-sm text-[#525B6B] dark:text-[#94A0B5]">
              Cargando solicitudes...
            </div>
          ) : requests.length === 0 ? (
            <div className="px-6 py-20 text-center space-y-3">
              <p className="font-display text-xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Aún no tienes solicitudes
              </p>
              <p className="text-sm text-[#525B6B] dark:text-[#94A0B5]">
                Explora el catálogo para obtener aplicaciones gratuitas o de pago.
              </p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="mt-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
              >
                Ir al catálogo
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
              {requests.map((r) => {
                const canAccess =
                  r.paymentStatus === 'NOT_REQUIRED' || r.paymentStatus === 'PAID';
                const canUploadProof =
                  r.paymentMethod === 'MANUAL' &&
                  (r.paymentStatus === 'PENDING' ||
                    r.paymentStatus === 'REVIEW' ||
                    r.paymentStatus === 'REJECTED');

                return (
                  <div
                    key={r.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 p-6 hover:bg-[#F8F9FC] dark:hover:bg-[#161C29] transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                        <span>
                          {r.app.type === 'DOWNLOAD' ? 'Descargable' : 'Aplicación web'}
                        </span>
                        {r.version?.version && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              v{r.version.version}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatMoney(r.paymentAmount, r.paymentCurrency)}
                        </span>
                        {r.paymentMethod && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{r.paymentMethod === 'MANUAL' ? 'Pago manual' : 'PayPal'}</span>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <button
                          type="button"
                          onClick={() => navigate(`/apps/${r.app.id}`)}
                          className="font-display text-lg font-semibold text-[#0F141C] hover:text-[#2563EB] dark:text-[#F3F5F9] dark:hover:text-[#60A5FA] cursor-pointer"
                        >
                          {r.app.name}
                        </button>
                        <PaymentStatusText status={r.paymentStatus} />
                      </div>

                      <p className="font-mono text-xs text-[#737E92] dark:text-[#6E7A90] tabular-nums">
                        Solicitud {r.id.slice(0, 12)}… ·{' '}
                        {new Date(r.createdAt).toLocaleDateString('es-ES')}
                      </p>

                      {r.rejectReason && (
                        <p className="text-xs text-[#B91C1C] dark:text-rose-400">
                          Motivo de rechazo: {r.rejectReason}
                        </p>
                      )}

                      {r.paymentProofName && (
                        <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                          Comprobante enviado:{' '}
                          <span className="font-mono">{r.paymentProofName}</span>
                        </p>
                      )}

                      {r.license && (
                        <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="text-[#525B6B] dark:text-[#94A0B5]">Licencia:</span>
                          <code className="font-mono font-semibold tracking-wider text-[#0F141C] dark:text-[#F3F5F9]">
                            {r.license.key}
                          </code>
                          <button
                            type="button"
                            onClick={() => copyKey(r.license!.key)}
                            className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{copiedKey === r.license.key ? 'Copiada' : 'Copiar'}</span>
                          </button>
                          {r.license.revokedAt && (
                            <span className="text-[#B91C1C] dark:text-rose-400 font-medium">
                              (Revocada)
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {canUploadProof && (
                        <label className="inline-flex items-center gap-2 rounded-lg border border-[#D8DCE6] bg-white px-4 py-2 text-xs font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] dark:hover:bg-[#222B3D] cursor-pointer whitespace-nowrap">
                          <Upload className="h-3.5 w-3.5" />
                          <span>
                            {busyId === r.id
                              ? 'Subiendo...'
                              : r.paymentStatus === 'REJECTED'
                                ? 'Re-subir comprobante'
                                : r.hasProof
                                  ? 'Reemplazar comprobante'
                                  : 'Subir comprobante'}
                          </span>
                          <input
                            type="file"
                            className="hidden"
                            disabled={busyId === r.id}
                            onChange={(e) => handleUploadProof(r, e)}
                          />
                        </label>
                      )}

                      {canAccess && r.app.type === 'DOWNLOAD' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleDownload(r)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{busyId === r.id ? 'Preparando...' : 'Descargar'}</span>
                        </button>
                      )}

                      {canAccess && r.app.type === 'WEB' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => handleOpenWeb(r)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Abrir app</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'licenses' && (
        <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-x-auto dark:border-[#1E2636] dark:bg-[#121722]">
          {licenses.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-[#525B6B] dark:text-[#94A0B5]">
              No tienes licencias emitidas todavía.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E5EC] bg-[#F4F5F8] text-xs font-medium text-[#525B6B] dark:border-[#1E2636] dark:bg-[#0D1119] dark:text-[#94A0B5]">
                <tr>
                  <th className="px-6 py-3.5">Aplicación</th>
                  <th className="px-6 py-3.5">Clave</th>
                  <th className="px-6 py-3.5 text-right">Activaciones</th>
                  <th className="px-6 py-3.5">Estado</th>
                  <th className="px-6 py-3.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {licenses.map((lic) => (
                  <tr
                    key={lic.id}
                    className="hover:bg-[#F8F9FC] dark:hover:bg-[#161C29] transition-colors"
                  >
                    <td className="px-6 py-4 font-medium text-[#0F141C] dark:text-[#F3F5F9]">
                      {lic.appName}
                    </td>
                    <td className="px-6 py-4 font-mono text-xs tracking-wider text-[#0F141C] dark:text-[#DCE3F0]">
                      {lic.key}
                    </td>
                    <td className="px-6 py-4 text-right font-mono text-xs tabular-nums text-[#3D4655] dark:text-[#B4BED0]">
                      {lic.activationCount} / {lic.maxActivations}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {lic.revokedAt ? (
                        <span className="text-[#B91C1C] dark:text-rose-400 font-medium">
                          Revocada
                        </span>
                      ) : (
                        <span className="text-[#15803D] dark:text-emerald-400 font-medium">
                          Activa
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => copyKey(lic.key)}
                        className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        {copiedKey === lic.key ? 'Copiada' : 'Copiar clave'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'notifications' && (
        <div className="space-y-4">
          {unreadCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleReadAll}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Marcar todas como leídas</span>
              </button>
            </div>
          )}
          <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-hidden dark:border-[#1E2636] dark:bg-[#121722]">
            {notifications.length === 0 ? (
              <div className="px-6 py-16 text-center text-sm text-[#525B6B] dark:text-[#94A0B5]">
                No tienes notificaciones por el momento.
              </div>
            ) : (
              <div className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`flex items-start justify-between gap-4 px-6 py-4 ${
                      n.readAt
                        ? 'bg-white dark:bg-[#121722]'
                        : 'bg-[#EFF6FF] dark:bg-[#2563EB]/10'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                        <Bell className="h-3.5 w-3.5" />
                        <span className="font-mono">{n.type}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {new Date(n.createdAt).toLocaleString('es-ES')}
                        </span>
                      </div>
                      <p className="text-sm text-[#0F141C] dark:text-[#F3F5F9]">
                        {String(n.payload.appName ?? 'Aplicación')}{' '}
                        {n.payload.licenseKey
                          ? `— Licencia: ${String(n.payload.licenseKey)}`
                          : n.payload.reason
                            ? `— ${String(n.payload.reason)}`
                            : ''}
                      </p>
                    </div>
                    {!n.readAt && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.markNotificationRead(n.id);
                          await loadData();
                          await refreshMe();
                        }}
                        className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] whitespace-nowrap cursor-pointer"
                      >
                        Marcar leída
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <form
            onSubmit={handleLinkTelegram}
            className="rounded-2xl border border-[#E2E5EC] bg-white p-6 space-y-4 dark:border-[#1E2636] dark:bg-[#121722]"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Vincular Telegram
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
                Envía <code>/start</code> al bot para obtener tu Chat ID y recibir
                confirmaciones de pago y licencias directamente en Telegram.
              </p>
            </div>
            <input
              type="text"
              value={telegramChatId}
              onChange={(e) => setTelegramChatId(e.target.value)}
              placeholder="Ej: 123456789"
              required
              className={`${inputClass} font-mono`}
            />
            <button
              type="submit"
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
            >
              Guardar Chat ID
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2E5EC] bg-white p-6 space-y-5 dark:border-[#1E2636] dark:bg-[#121722]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Canales de aviso
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
                Las notificaciones dentro de la app siempre quedan registradas.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[#E8EBF2] dark:border-[#1E2636] pt-4">
              <div>
                <p className="text-sm font-medium text-[#0F141C] dark:text-[#F3F5F9]">
                  Correo electrónico
                </p>
                <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                  Avisos de confirmación y emisión vía Resend.
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleEmail}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                  emailOptIn
                    ? 'border-[#2563EB] bg-[#2563EB] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6] dark:text-[#0B0E14]'
                    : 'border-[#D8DCE6] bg-white text-[#525B6B] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#94A0B5]'
                }`}
              >
                {emailOptIn ? 'Activo' : 'Desactivado'}
              </button>
            </div>

            <div className="border-t border-[#E8EBF2] dark:border-[#1E2636] pt-4 space-y-1">
              <p className="text-sm font-medium text-[#0F141C] dark:text-[#F3F5F9]">
                Instrucciones de pago manual
              </p>
              <p className="text-xs leading-relaxed text-[#525B6B] dark:text-[#94A0B5] whitespace-pre-line">
                {config?.manualInstructions ?? 'Cargando...'}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleChangeCredentials}
            className="md:col-span-2 rounded-2xl border border-[#E2E5EC] bg-white p-6 space-y-4 dark:border-[#1E2636] dark:bg-[#121722]"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Usuario y contraseña
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
                Actualiza tu nombre de usuario o establece una nueva contraseña para entrar sin depender de Google.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
                  Usuario
                </label>
                <input
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="mi_usuario"
                  className={inputClass}
                />
              </div>
              {user.hasPassword && (
                <div>
                  <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
                    Contraseña actual
                  </label>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••"
                    className={inputClass}
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
                  Nueva contraseña
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className={inputClass}
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
            >
              Guardar credenciales
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
