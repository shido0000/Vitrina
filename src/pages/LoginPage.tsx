import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface LoginPageProps {
  navigate: (to: string) => void;
}

type AuthMode = 'login' | 'register' | 'setup-admin';

const inputClass =
  'w-full rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2.5 text-sm text-[#0F141C] placeholder:text-[#737E92] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25';

export function LoginPage({ navigate }: LoginPageProps) {
  const {
    user,
    config,
    signIn,
    loginWithPassword,
    registerWithPassword,
    setupAdminAccount,
  } = useAuth();

  const needsAdminSetup = config !== null && !config.hasAdmin;
  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (needsAdminSetup) {
      setMode('setup-admin');
    }
  }, [needsAdminSetup]);

  if (user) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center space-y-4">
        <ShieldCheck className="mx-auto h-11 w-11 text-[#15803D] dark:text-emerald-400 stroke-[1.5]" />
        <h1 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
          Sesión iniciada
        </h1>
        <p className="text-sm text-[#525B6B] dark:text-[#94A0B5]">
          {user.username ? `@${user.username} · ` : ''}
          {user.email} ({user.role})
        </p>
        <div className="pt-2 flex items-center justify-center gap-3">
          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
            >
              Ir a Admin
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/me')}
            className="rounded-lg border border-[#D8DCE6] bg-white px-4 py-2 text-sm font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#121722] dark:text-[#F3F5F9] dark:hover:bg-[#1C2434] cursor-pointer"
          >
            Mis apps
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'setup-admin') {
        await setupAdminAccount(
          username.trim(),
          password,
          email.trim() || undefined,
        );
        navigate('/admin');
      } else if (mode === 'login') {
        await loginWithPassword(identifier.trim(), password);
        navigate('/');
      } else {
        await registerWithPassword(username.trim(), email.trim(), password);
        navigate('/me');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo completar la operación.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setBusy(true);
    try {
      await signIn();
      navigate('/me');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google.';
      setError(
        msg.includes('auth/internal-error')
          ? 'Google Sign-In devolvió auth/internal-error en este navegador o dominio. Puedes entrar usando usuario y contraseña arriba.'
          : msg,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative overflow-hidden py-16 lg:py-24 px-6 vitrina-hero-grid">
      <div className="pointer-events-none absolute inset-0 vitrina-hero-glow" aria-hidden="true" />
      <div className="relative mx-auto max-w-md rounded-2xl border border-[#E2E5EC] bg-white p-8 shadow-xl shadow-[#0F141C]/6 dark:border-[#1E2636] dark:bg-[#121722] dark:shadow-black/40 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">Vitrina</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
            {mode === 'setup-admin'
              ? 'Configurar administrador'
              : mode === 'register'
                ? 'Crear cuenta'
                : 'Accede a tu cuenta'}
          </h1>
          <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
            {mode === 'setup-admin'
              ? 'Define el usuario y la contraseña del administrador inicial. Este formulario se bloquea automáticamente una vez creado y podrás cambiar tus credenciales desde Mis apps → Ajustes.'
              : 'Inicia sesión con tu usuario y contraseña o con tu cuenta de Google.'}
          </p>
        </div>

        {/* Mode selector */}
        <div className="flex items-center gap-1 rounded-xl bg-[#E8EBF2] p-1 dark:bg-[#1A2232]">
          {needsAdminSetup && (
            <button
              type="button"
              onClick={() => {
                setMode('setup-admin');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
                mode === 'setup-admin'
                  ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#273247] dark:text-[#F3F5F9]'
                  : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
              }`}
            >
              Crear admin
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
              mode === 'login'
                ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#273247] dark:text-[#F3F5F9]'
                : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
              mode === 'register'
                ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#273247] dark:text-[#F3F5F9]'
                : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
            }`}
          >
            Registro
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
                Usuario o correo
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="usuario o correo@ejemplo.com"
                className={inputClass}
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
                  Usuario
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ej: mi_usuario"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
                  Correo electrónico {mode === 'setup-admin' ? '(opcional)' : ''}
                </label>
                <input
                  type="email"
                  required={mode === 'register'}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className={inputClass}
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5">
              Contraseña
            </label>
            <input
              type="password"
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
              className={inputClass}
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-[#2563EB] py-3 px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] disabled:opacity-60 transition-colors cursor-pointer shadow-md shadow-[#2563EB]/20"
          >
            {busy
              ? 'Procesando...'
              : mode === 'setup-admin'
                ? 'Crear administrador y entrar'
                : mode === 'register'
                  ? 'Crear cuenta'
                  : 'Iniciar sesión'}
          </button>
        </form>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#E8EBF2] dark:border-[#1E2636]" />
          <span className="mx-3 shrink text-xs text-[#737E92] dark:text-[#6E7A90]">o</span>
          <div className="flex-grow border-t border-[#E8EBF2] dark:border-[#1E2636]" />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleSignIn}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#D8DCE6] bg-white py-2.5 px-4 text-sm font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] dark:hover:bg-[#222B3D] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <span>Continuar con Google</span>
        </button>

        <p className="text-xs leading-relaxed text-[#737E92] dark:text-[#7E8BA3]">
          Las contraseñas se almacenan cifradas con scrypt en PostgreSQL y la
          sesión usa un token temporal en memoria.
        </p>
      </div>
    </div>
  );
}
