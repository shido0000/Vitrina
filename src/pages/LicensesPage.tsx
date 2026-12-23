import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AppItem } from '../lib/types.ts';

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
    <div className="mx-auto max-w-2xl px-6 py-12 pb-20">
      <div className="space-y-2 mb-8">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#111315]">
          Validador de licencias
        </h1>
        <p className="text-sm leading-relaxed text-[#596069]">
          Comprueba una clave de licencia contra el servidor público{' '}
          <code className="font-mono text-xs text-[#111315]">POST /api/licenses/validate</code>.
          Si el identificador de equipo aún no está registrado y hay cupo disponible, se activa automáticamente.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-[#E4E5E7] bg-white p-6 space-y-5"
      >
        <div>
          <label className="block text-xs font-medium text-[#111315] mb-1.5">
            Aplicación descargable
          </label>
          <select
            value={appId}
            onChange={(e) => setAppId(e.target.value)}
            required
            className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2.5 text-sm text-[#111315] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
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
          <label className="block text-xs font-medium text-[#111315] mb-1.5">
            Clave de licencia
          </label>
          <input
            type="text"
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase())}
            placeholder="XXXXX-XXXXX-XXXXX-XXXXX"
            required
            className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2.5 font-mono text-sm tracking-wider text-[#111315] placeholder:text-[#7A818B] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#111315] mb-1.5">
            Identificador del equipo (machineId)
          </label>
          <input
            type="text"
            value={machineId}
            onChange={(e) => setMachineId(e.target.value)}
            required
            className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2.5 font-mono text-sm text-[#111315] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
          />
        </div>

        {error && (
          <div className="rounded-md border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !appId}
          className="w-full rounded-md bg-[#1D4ED8] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'Validando...' : 'Validar licencia'}
        </button>
      </form>

      {result && (
        <div
          className={`mt-6 rounded-lg border p-5 ${
            result.valid
              ? 'border-[#BBF7D0] bg-[#F0FDF4]'
              : 'border-[#F5C2C7] bg-[#FDF2F2]'
          }`}
        >
          <div className="flex items-start gap-3">
            {result.valid ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" />
            )}
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-[#111315]">
                {result.valid ? 'Licencia válida' : 'Licencia rechazada'}
              </p>
              <p className="text-xs text-[#3F454E]">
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
