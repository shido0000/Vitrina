import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Copy, ExternalLink, KeyRound } from 'lucide-react';
import { CoverMedia } from '../components/CoverMedia.tsx';
import { ChecksumStatusText } from '../components/StatusText.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api, formatBytes, formatMoney, getAppPrices } from '../lib/api.ts';
import type {
  AppItem,
  PaymentMethod,
  RequestCreationResponse,
} from '../lib/types.ts';

interface AppDetailPageProps {
  appId: string;
  navigate: (to: string) => void;
}

export function AppDetailPage({ appId, navigate }: AppDetailPageProps) {
  const { user, signIn } = useAuth();
  const [app, setApp] = useState<AppItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PAYPAL');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('USD');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<RequestCreationResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setResult(null);
    api
      .getApp(appId)
      .then((res) => {
        if (active) {
          setApp(res.app);
          const prices = getAppPrices(res.app);
          setSelectedCurrency(prices[0]?.currency ?? res.app.currency);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'No se encontró la aplicación.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [appId]);

  const handleRequest = async () => {
    if (!app) return;
    setError(null);
    if (!user) {
      try {
        await signIn();
      } catch {
        setError('Inicia sesión para solicitar acceso a esta aplicación.');
        return;
      }
    }

    const prices = getAppPrices(app);
    const activePrice = prices.find((p) => p.currency === selectedCurrency) ?? prices[0];

    setSubmitting(true);
    try {
      const res = await api.requestApp(
        app.id,
        activePrice.amount > 0 ? paymentMethod : undefined,
        activePrice.currency,
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando solicitud.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="h-5 w-32 rounded bg-[#E2E5EC] dark:bg-[#1C2434] animate-pulse" />
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 aspect-[4/3] rounded-2xl bg-[#E2E5EC] dark:bg-[#1C2434] animate-pulse" />
          <div className="lg:col-span-5 h-80 rounded-2xl bg-[#E2E5EC] dark:bg-[#1C2434] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-20 text-center">
        <p className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
          {error ?? 'Aplicación no encontrada'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-6 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white dark:bg-[#3B82F6] dark:text-[#0B0E14] cursor-pointer"
        >
          Volver al catálogo
        </button>
      </div>
    );
  }

  const latest = app.latestVersion;
  const availablePrices = getAppPrices(app);
  const activePrice =
    availablePrices.find((p) => p.currency === selectedCurrency) ?? availablePrices[0];
  const isPaid = activePrice.amount > 0;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 pb-24">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver al catálogo</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left column: Visual gallery & release info */}
        <div className="lg:col-span-7 space-y-10">
          <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-[#E2E5EC] bg-[#E8EBF2] shadow-md shadow-[#0F141C]/5 dark:border-[#1E2636] dark:bg-[#121722] dark:shadow-black/30">
            <CoverMedia src={app.coverImage} alt={app.name} type={app.type} />
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
              Descripción
            </h2>
            <p className="text-[15px] leading-relaxed text-[#3D4655] dark:text-[#B4BED0] whitespace-pre-line max-w-[68ch]">
              {app.description}
            </p>
          </div>

          {latest && (
            <div className="border-t border-[#E2E5EC] dark:border-[#1E2636] pt-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                  Versión actual{' '}
                  <span className="font-mono text-base font-medium tabular-nums text-[#525B6B] dark:text-[#94A0B5]">
                    v{latest.version}
                  </span>
                </h2>
                {app.type === 'DOWNLOAD' && (
                  <ChecksumStatusText verified={Boolean(latest.checksumVerifiedAt)} />
                )}
              </div>

              {latest.changelog && (
                <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#9AA6BA] whitespace-pre-line">
                  {latest.changelog}
                </p>
              )}

              {app.type === 'DOWNLOAD' && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 rounded-xl border border-[#E2E5EC] bg-white p-5 text-xs dark:border-[#1E2636] dark:bg-[#121722]">
                  <div>
                    <dt className="text-[#525B6B] dark:text-[#94A0B5]">Archivo</dt>
                    <dd className="mt-1 font-mono font-medium text-[#0F141C] dark:text-[#F3F5F9]">
                      {latest.fileName ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#525B6B] dark:text-[#94A0B5]">Tamaño</dt>
                    <dd className="mt-1 font-mono font-medium tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
                      {formatBytes(latest.fileSize)}
                    </dd>
                  </div>
                  {latest.checksum && (
                    <div className="sm:col-span-2 border-t border-[#E8EBF2] dark:border-[#1E2636] pt-4">
                      <dt className="text-[#525B6B] dark:text-[#94A0B5]">SHA-256</dt>
                      <dd className="mt-1 break-all font-mono text-[#0F141C] dark:text-[#DCE3F0]">
                        {latest.checksum}
                      </dd>
                    </div>
                  )}
                </dl>
              )}
            </div>
          )}
        </div>

        {/* Right column: Contiguous purchase module */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-2xl border border-[#E2E5EC] bg-white p-7 shadow-lg shadow-[#0F141C]/5 dark:border-[#1E2636] dark:bg-[#121722] dark:shadow-black/35 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
              {app.type === 'DOWNLOAD' ? 'Aplicación descargable' : 'Aplicación web'}
              {latest ? ` · v${latest.version}` : ''}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
              {app.name}
            </h1>
            <p className="mt-4 font-mono text-3xl font-semibold tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
              {formatMoney(activePrice.amount, activePrice.currency)}
            </p>
            {availablePrices.length > 1 && !result && (
              <div className="mt-4 space-y-1.5">
                <p className="text-[11px] font-medium text-[#525B6B] dark:text-[#94A0B5]">
                  Moneda de pago
                </p>
                <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#E8EBF2] p-1 dark:bg-[#1A2232]">
                  {availablePrices.map((p) => (
                    <button
                      key={p.currency}
                      type="button"
                      onClick={() => setSelectedCurrency(p.currency)}
                      className={`rounded-lg px-3 py-1.5 font-mono text-xs font-medium cursor-pointer transition-all ${
                        activePrice.currency === p.currency
                          ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#273247] dark:text-[#F3F5F9]'
                          : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
                      }`}
                    >
                      {p.currency}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <dl className="space-y-3 border-y border-[#E8EBF2] dark:border-[#1E2636] py-5 text-xs">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#525B6B] dark:text-[#94A0B5]">Entrega</dt>
              <dd className="font-medium text-[#0F141C] dark:text-[#F3F5F9] text-right">
                {app.type === 'DOWNLOAD'
                  ? 'Descarga en stream con watermark'
                  : 'Redirección directa (302)'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#525B6B] dark:text-[#94A0B5]">Licencia</dt>
              <dd className="font-medium text-[#0F141C] dark:text-[#F3F5F9] tabular-nums">
                {app.type === 'WEB'
                  ? 'No requiere clave'
                  : `${isPaid ? app.maxActivations : 1} ${
                      (isPaid ? app.maxActivations : 1) === 1
                        ? 'activación'
                        : 'activaciones'
                    }`}
              </dd>
            </div>
            {isPaid && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#525B6B] dark:text-[#94A0B5]">Política</dt>
                <dd className="font-medium text-[#0F141C] dark:text-[#F3F5F9]">
                  Sin reembolsos
                </dd>
              </div>
            )}
          </dl>

          {isPaid && !result && (
            <div className="space-y-3">
              <p className="text-xs font-medium text-[#0F141C] dark:text-[#F3F5F9]">
                Método de pago
              </p>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#E8EBF2] p-1 dark:bg-[#1A2232]">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('PAYPAL')}
                  className={`rounded-lg py-2 text-xs font-medium cursor-pointer transition-all ${
                    paymentMethod === 'PAYPAL'
                      ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#273247] dark:text-[#F3F5F9]'
                      : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
                  }`}
                >
                  PayPal
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('MANUAL')}
                  className={`rounded-lg py-2 text-xs font-medium cursor-pointer transition-all ${
                    paymentMethod === 'MANUAL'
                      ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#273247] dark:text-[#F3F5F9]'
                      : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
                  }`}
                >
                  Pago manual
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
                {paymentMethod === 'PAYPAL'
                  ? 'Pago internacional con confirmación automática.'
                  : 'Transferencia Zelle o USDT con verificación manual y subida de comprobante.'}
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          )}

          {!result ? (
            <button
              type="button"
              disabled={submitting || !latest}
              onClick={handleRequest}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-3.5 px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-md shadow-[#2563EB]/20"
            >
              <span>
                {!latest
                  ? 'Sin versión publicada'
                  : submitting
                    ? 'Procesando...'
                    : isPaid
                      ? paymentMethod === 'PAYPAL'
                        ? 'Comprar con PayPal'
                        : 'Solicitar pago manual'
                      : 'Obtener gratis'}
              </span>
              {latest && !submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          ) : (
            <div className="space-y-4 rounded-xl border border-[#D8DCE6] bg-[#F4F5F8] p-4 text-sm dark:border-[#242E42] dark:bg-[#182030]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D] dark:text-emerald-400" />
                <div className="space-y-1">
                  <p className="font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                    {result.existing
                      ? 'Ya tienes una solicitud activa'
                      : 'Solicitud registrada'}
                  </p>
                  <p className="font-mono text-xs text-[#525B6B] dark:text-[#94A0B5]">
                    ID: {result.requestId}
                  </p>
                </div>
              </div>

              {result.licenseKey && (
                <div className="rounded-lg border border-[#E2E5EC] bg-white p-3.5 dark:border-[#242E42] dark:bg-[#121722]">
                  <p className="flex items-center gap-1.5 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Tu clave de licencia</span>
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <code className="font-mono text-sm font-semibold tracking-wider text-[#0F141C] dark:text-[#F3F5F9]">
                      {result.licenseKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(result.licenseKey!);
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copiedKey ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>
              )}

              {result.next === 'manual' && result.instructions && (
                <div className="rounded-lg border border-[#E2E5EC] bg-white p-3.5 text-xs leading-relaxed text-[#3D4655] whitespace-pre-line dark:border-[#242E42] dark:bg-[#121722] dark:text-[#CBD5E1]">
                  {result.instructions}
                </div>
              )}

              {result.next === 'paypal' && result.approvalUrl && (
                <a
                  href={result.approvalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14]"
                >
                  <span>Completar pago en PayPal</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {result.next === 'paypal' && !result.approvalUrl && result.message && (
                <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">{result.message}</p>
              )}

              <button
                type="button"
                onClick={() => navigate('/me')}
                className="w-full rounded-lg bg-[#0F141C] py-2.5 text-xs font-semibold text-white hover:bg-[#232B3A] dark:bg-[#F3F5F9] dark:text-[#0B0E14] dark:hover:bg-white cursor-pointer"
              >
                {result.next === 'manual'
                  ? 'Ir a Mis apps para subir comprobante'
                  : 'Ir a Mis apps'}
              </button>
            </div>
          )}

          {!user && !result && (
            <p className="text-center text-xs text-[#525B6B] dark:text-[#94A0B5]">
              Necesitarás iniciar sesión para confirmar tu solicitud.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
