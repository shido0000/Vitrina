import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface LoginPageProps {
  navigate: (to: string) => void;
}

export function LoginPage({ navigate }: LoginPageProps) {
  const { user, signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (user) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center space-y-4">
        <ShieldCheck className="mx-auto h-10 w-10 text-[#15803D] stroke-[1.5]" />
        <h1 className="font-display text-2xl font-semibold text-[#111315]">
          Sesión iniciada
        </h1>
        <p className="text-sm text-[#596069]">{user.email}</p>
        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/me')}
            className="rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            Ir a Mis apps
          </button>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="rounded-md border border-[#D4D7DC] bg-white px-4 py-2 text-sm font-medium text-[#111315] cursor-pointer"
          >
            Ver catálogo
          </button>
        </div>
      </div>
    );
  }

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      await signIn();
      navigate('/me');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar el inicio de sesión.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-6 py-20">
      <div className="rounded-lg border border-[#E4E5E7] bg-white p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#111315]">
            Accede a Vitrina
          </h1>
          <p className="text-sm leading-relaxed text-[#596069]">
            Inicia sesión para solicitar aplicaciones, subir comprobantes de pago,
            descargar binarios con marca de agua y consultar tus licencias.
          </p>
        </div>

        {error && (
          <div className="rounded-md border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleSignIn}
          className="flex w-full items-center justify-center gap-3 rounded-md bg-[#1D4ED8] py-3 px-4 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <span>{busy ? 'Conectando...' : 'Continuar con Google'}</span>
        </button>

        <p className="text-xs leading-relaxed text-[#7A818B]">
          La identidad se verifica en el servidor en cada operación protegida
          mediante tokens temporales de corta duración.
        </p>
      </div>
    </div>
  );
}
