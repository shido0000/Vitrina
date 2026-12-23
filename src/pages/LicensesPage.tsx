import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AppItem } from '../lib/types.ts';

const inputClass =
  'w-full rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2.5 text-sm text-[#0F141C] placeholder:text-[#737E92] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25';

export function LicensesPage() {
  const [apps, setApps] = useState<AppItem[]>([]);
  const [appId, setAppId] = useState('');
  const [key, setKey] = useState('');
  const [machineId, setMachineId] = useState('equipo-dev-01');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    valid: boolean;
    reason?: string;
    activationsUsed?: number;
    maxActivations?: number;
    revalidateAfterSeconds?: number;
  } | null>(null);

  useEffect(() => {
    api
      .listApps()
      .then((res) => {
        const downloadApps = res.apps.filter((a) => a.type === 'DOWNLOAD');
        setApps(downloadApps);
        if (downloadApps[0]) setAppId(downloadApps[0].id);
      })
      .catch(() => {});
  }, []);

  const reasonText = (reason?: string) => {
    switch (reason) {
      case 'not_found':
        return 'La clave no existe o no pertenece a esta aplicación.';
      case 'revoked':
        return 'Esta licencia fue revocada por el administrador.';
      case 'expired':
        return 'Esta licencia ha expirado.';
      case 'max_activations':
        return 'Se alcanzó el límite máximo de activaciones permitidas.';
      default:
        return 'No fue posible validar la licencia.';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const data = await api.validateLicense({
        appId,
        key: key.trim().toUpperCase(),
        machineId: machineId.trim(),
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error validando licencia.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-6 py-14 pb-24">
      <div className="space-y-2.5 mb-8">
        <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
          Verificación pública
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
          Validador de licencias
        </h1>
        <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
          Comprueba una clave de licencia contra el servidor público{' '}
          <code className="font-mono text-xs text-[#0F141C] dark:text-[#DCE3F0]">
            POST /api/licenses/validate
          </code>
          . Si el identificador de equipo aún no está registrado y hay cupo disponible, se activa automáticamente.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#E2E5EC] bg-white p-7 shadow-lg shadow-[#0F141C]/5 dark:border-[#1E2636] dark:bg-[#121722] dark:shadow-black/35 space-y-5"
      >
        <div>
          <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
            Aplicación descargable
          </label>
          <select
            value={appId}
            onChange={(e) => setAppId(e.target.value)}
            required
            className={inputClass}
          >
            {apps.length === 0 && <option value="">Sin apps descargables</option>}
            {apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
            Clave de licencia
          </label>
          <input
            type="text"
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase())}
            placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
            required
            className={`${inputClass} font-mono tracking-wider`}
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
            Identificador del equipo (machineId)
          </label>
          <input
            type="text"
            value={machineId}
            onChange={(e) => setMachineId(e.target.value)}
            required
            className={`${inputClass} font-mono`}
          />
        </div>

        {error && (
          <div className="rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !appId}
          className="w-full rounded-lg bg-[#2563EB] py-3 px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] disabled:opacity-50 cursor-pointer shadow-md shadow-[#2563EB]/20 transition-colors"
        >
          {busy ? 'Validando...' : 'Validar licencia'}
        </button>
      </form>

      {result && (
        <div
          className={`mt-6 rounded-2xl border p-5 ${
            result.valid
              ? 'border-[#BBF7D0] bg-[#F0FDF4] dark:border-emerald-500/30 dark:bg-emerald-500/10'
              : 'border-[#F5C2C7] bg-[#FDF2F2] dark:border-rose-500/30 dark:bg-rose-500/10'
          }`}
        >
          <div className="flex items-start gap-3">
            {result.valid ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D] dark:text-emerald-400" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C] dark:text-rose-400" />
            )}
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                {result.valid ? 'Licencia válida' : 'Licencia rechazada'}
              </p>
              <p className="text-xs text-[#3D4655] dark:text-[#CBD5E1]">
                {result.valid
                  ? `Activaciones en uso: ${result.activationsUsed ?? 1} / ${result.maxActivations ?? 1}. Próxima revalidación en ${Math.round((result.revalidateAfterSeconds ?? 86400) / 3600)} horas.`
                  : reasonText(result.reason)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
