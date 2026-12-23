import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface LoginPageProps {
  navigate: (to: string) => void;
}

type AuthMode = 'login' | 'register' | 'setup-admin';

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
      <div className="mx-auto max-w-md px-6 py-20 text-center space-y-4">
        <ShieldCheck className="mx-auto h-10 w-10 text-[#15803D] stroke-[1.5]" />
        <h1 className="font-display text-2xl font-semibold text-[#111315]">
          Sesión iniciada
        </h1>
        <p className="text-sm text-[#596069]">
          {user.username ? `@${user.username} · ` : ''}
          {user.email} ({user.role})
        </p>
        <div className="pt-2 flex items-center justify-center gap-3">
          {user.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="rounded-md bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Ir a Admin
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/me')}
            className="rounded-md border border-[#D4D7DC] bg-white px-4 py-2 text-sm font-medium text-[#111315] cursor-pointer"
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
    <div className="mx-auto max-w-md px-6 py-16">
      <div className="rounded-lg border border-[#E4E5E7] bg-white p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#111315]">
            {mode === 'setup-admin'
              ? 'Configurar administrador'
              : mode === 'register'
                ? 'Crear cuenta'
                : 'Accede a Vitrina'}
          </h1>
          <p className="text-sm leading-relaxed text-[#596069]">
            {mode === 'setup-admin'
              ? 'Define el usuario y la contraseña del administrador inicial. Este formulario se bloquea automáticamente una vez creado y podrás cambiar tus credenciales desde Mis apps → Ajustes.'
              : 'Inicia sesión con tu usuario y contraseña o con tu cuenta de Google.'}
          </p>
        </div>

        {/* Mode selector */}
        <div className="flex items-center gap-1 rounded-lg bg-[#EAECEF] p-1">
          {needsAdminSetup && (
            <button
              type="button"
              onClick={() => {
                setMode('setup-admin');
                setError(null);
              }}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                mode === 'setup-admin'
                  ? 'bg-white text-[#111315] shadow-sm'
                  : 'text-[#596069] hover:text-[#111315]'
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
            className={`flex-1 rounded-md py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-[#111315] shadow-sm'
                : 'text-[#596069] hover:text-[#111315]'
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
            className={`flex-1 rounded-md py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-[#111315] shadow-sm'
                : 'text-[#596069] hover:text-[#111315]'
            }`}
          >
            Registro
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'login' ? (
            <div>
              <label className="block text-xs font-medium text-[#111315] mb-1">
                Usuario o correo
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="usuario o correo@ejemplo.com"
                className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2.5 text-sm text-[#111315] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-[#111315] mb-1">
                  Usuario
                </label>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ej: mi_usuario"
                  className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2.5 text-sm text-[#111315] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#111315] mb-1">
                  Correo electrónico {mode === 'setup-admin' ? '(opcional)' : ''}
                </label>
                <input
                  type="email"
                  required={mode === 'register'}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2.5 text-sm text-[#111315] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#111315] mb-1">
              Contraseña
            </label>
            <input
              type="password"
              required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
              className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2.5 text-sm text-[#111315] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
          </div>

          {error && (
            <div className="rounded-md border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-md bg-[#1D4ED8] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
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
          <div className="flex-grow border-t border-[#ECEEF1]" />
          <span className="mx-3 shrink text-xs text-[#7A818B]">o</span>
          <div className="flex-grow border-t border-[#ECEEF1]" />
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={handleGoogleSignIn}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-[#D4D7DC] bg-white py-2.5 px-4 text-sm font-medium text-[#111315] hover:bg-[#F0F1F2] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <span>Continuar con Google</span>
        </button>

        <p className="text-xs leading-relaxed text-[#7A818B]">
          Las contraseñas se almacenan cifradas con scrypt en PostgreSQL y la
          sesión usa un token temporal en memoria.
        </p>
      </div>
    </div>
  );
}
