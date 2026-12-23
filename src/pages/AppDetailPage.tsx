import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, KeyRound } from 'lucide-react';
import { CoverMedia } from '../components/CoverMedia.tsx';
import { ChecksumStatusText } from '../components/StatusText.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api, formatBytes, formatMoney } from '../lib/api.ts';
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

    setSubmitting(true);
    try {
      const res = await api.requestApp(
        app.id,
        app.price > 0 ? paymentMethod : undefined,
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
        <div className="h-5 w-32 rounded bg-[#E4E5E7] animate-pulse" />
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 aspect-[4/3] rounded-lg bg-[#E4E5E7] animate-pulse" />
          <div className="lg:col-span-5 h-72 rounded-lg bg-[#E4E5E7] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!app) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-center">
        <p className="font-display text-xl font-semibold text-[#111315]">
          {error ?? 'Aplicación no encontrada'}
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="mt-6 rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
        >
          Volver al catálogo
        </button>
      </div>
    );
  }

  const latest = app.latestVersion;
  const isPaid = app.price > 0;

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 pb-20">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="mb-8 inline-flex items-center gap-2 text-sm font-medium text-[#596069] hover:text-[#111315] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>Volver al catálogo</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left column: Visual gallery & release info */}
        <div className="lg:col-span-7 space-y-8">
          <div className="aspect-[4/3] overflow-hidden rounded-lg border border-[#E4E5E7] bg-[#ECEEF1]">
            <CoverMedia src={app.coverImage} alt={app.name} type={app.type} />
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#111315]">
              Descripción
            </h2>
            <p className="text-[15px] leading-relaxed text-[#3F454E] whitespace-pre-line">
              {app.description}
            </p>
          </div>

          {latest && (
            <div className="border-t border-[#E4E5E7] pt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-xl font-semibold text-[#111315]">
                  Versión actual{' '}
                  <span className="font-mono text-base font-medium tabular-nums text-[#596069]">
                    v{latest.version}
                  </span>
                </h2>
                {app.type === 'DOWNLOAD' && (
                  <ChecksumStatusText verified={Boolean(latest.checksumVerifiedAt)} />
                )}
              </div>

              {latest.changelog && (
                <p className="text-sm leading-relaxed text-[#596069] whitespace-pre-line">
                  {latest.changelog}
                </p>
              )}

              {app.type === 'DOWNLOAD' && (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#ECEEF1] pt-4 text-xs">
                  <div>
                    <dt className="text-[#596069]">Archivo</dt>
                    <dd className="mt-1 font-mono text-[#111315]">
                      {latest.fileName ?? '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#596069]">Tamaño</dt>
                    <dd className="mt-1 font-mono tabular-nums text-[#111315]">
                      {formatBytes(latest.fileSize)}
                    </dd>
                  </div>
                  {latest.checksum && (
                    <div className="sm:col-span-2">
                      <dt className="text-[#596069]">SHA-256</dt>
                      <dd className="mt-1 break-all font-mono text-[#111315]">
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
        <aside className="lg:col-span-5 lg:sticky lg:top-24 rounded-lg border border-[#E4E5E7] bg-white p-6 space-y-6">
          <div>
            <p className="text-xs text-[#596069]">
              {app.type === 'DOWNLOAD' ? 'Aplicación descargable' : 'Aplicación web'}
              {latest ? ` · v${latest.version}` : ''}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-[#111315]">
              {app.name}
            </h1>
            <p className="mt-4 font-mono text-2xl font-semibold tabular-nums text-[#111315]">
              {formatMoney(app.price, app.currency)}
            </p>
          </div>

          <dl className="space-y-2.5 border-y border-[#ECEEF1] py-4 text-xs">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#596069]">Entrega</dt>
              <dd className="font-medium text-[#111315]">
                {app.type === 'DOWNLOAD'
                  ? 'Descarga en stream con watermark'
                  : 'Redirección directa (302)'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#596069]">Licencia</dt>
              <dd className="font-medium text-[#111315] tabular-nums">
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
                <dt className="text-[#596069]">Política</dt>
                <dd className="font-medium text-[#111315]">Sin reembolsos</dd>
              </div>
            )}
          </dl>

          {isPaid && !result && (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-[#111315]">Método de pago</p>
              <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#EAECEF] p-1">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('PAYPAL')}
                  className={`rounded-md py-2 text-xs font-medium cursor-pointer transition-colors ${
                    paymentMethod === 'PAYPAL'
                      ? 'bg-white text-[#111315] shadow-sm'
                      : 'text-[#596069] hover:text-[#111315]'
                  }`}
                >
                  PayPal
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('MANUAL')}
                  className={`rounded-md py-2 text-xs font-medium cursor-pointer transition-colors ${
                    paymentMethod === 'MANUAL'
                      ? 'bg-white text-[#111315] shadow-sm'
                      : 'text-[#596069] hover:text-[#111315]'
                  }`}
                >
                  Pago manual
                </button>
              </div>
              <p className="text-xs text-[#596069]">
                {paymentMethod === 'PAYPAL'
                  ? 'Pago internacional con confirmación automática.'
                  : 'Transferencia Zelle o USDT con verificación manual y subida de comprobante.'}
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-md border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          {!result ? (
            <button
              type="button"
              disabled={submitting || !latest}
              onClick={handleRequest}
              className="w-full rounded-md bg-[#1D4ED8] py-3 px-4 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {!latest
                ? 'Sin versión publicada'
                : submitting
                  ? 'Procesando...'
                  : isPaid
                    ? paymentMethod === 'PAYPAL'
                      ? 'Comprar con PayPal'
                      : 'Solicitar pago manual'
                    : 'Obtener gratis'}
            </button>
          ) : (
            <div className="space-y-4 rounded-md border border-[#D4D7DC] bg-[#F7F7F5] p-4 text-sm">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" />
                <div className="space-y-1">
                  <p className="font-semibold text-[#111315]">
                    {result.existing
                      ? 'Ya tienes una solicitud activa'
                      : 'Solicitud registrada'}
                  </p>
                  <p className="font-mono text-xs text-[#596069]">
                    ID: {result.requestId}
                  </p>
                </div>
              </div>

              {result.licenseKey && (
                <div className="rounded-md border border-[#E4E5E7] bg-white p-3">
                  <p className="flex items-center gap-1.5 text-xs text-[#596069]">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Tu clave de licencia</span>
                  </p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <code className="font-mono text-sm font-semibold tracking-wider text-[#111315]">
                      {result.licenseKey}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(result.licenseKey!);
                        setCopiedKey(true);
                        setTimeout(() => setCopiedKey(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>{copiedKey ? 'Copiado' : 'Copiar'}</span>
                    </button>
                  </div>
                </div>
              )}

              {result.next === 'manual' && result.instructions && (
                <div className="rounded-md border border-[#E4E5E7] bg-white p-3 text-xs leading-relaxed text-[#3F454E] whitespace-pre-line">
                  {result.instructions}
                </div>
              )}

              {result.next === 'paypal' && result.approvalUrl && (
                <a
                  href={result.approvalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#1D4ED8] py-2.5 text-xs font-semibold text-white hover:bg-[#1E40AF]"
                >
                  <span>Completar pago en PayPal</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {result.next === 'paypal' && !result.approvalUrl && result.message && (
                <p className="text-xs text-[#596069]">{result.message}</p>
              )}

              <button
                type="button"
                onClick={() => navigate('/me')}
                className="w-full rounded-md bg-[#111315] py-2.5 text-xs font-semibold text-white hover:bg-[#272B30] cursor-pointer"
              >
                {result.next === 'manual'
                  ? 'Ir a Mis apps para subir comprobante'
                  : 'Ir a Mis apps'}
              </button>
            </div>
          )}

          {!user && !result && (
            <p className="text-center text-xs text-[#596069]">
              Necesitarás iniciar sesión con Google para confirmar tu solicitud.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
