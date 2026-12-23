import { useState } from 'react';
import { LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';

interface NavProps {
  path: string;
  navigate: (to: string) => void;
}

export function Nav({ path, navigate }: NavProps) {
  const { user, unreadNotifications, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (target: string) => {
    if (target === '/') return path === '/' || path.startsWith('/apps/');
    return path === target || path.startsWith(target + '/');
  };

  const links = [
    { href: '/', label: 'Catálogo' },
    { href: '/licencias', label: 'Licencias' },
    ...(user ? [{ href: '/me', label: unreadNotifications > 0 ? `Mis apps (${unreadNotifications})` : 'Mis apps' }] : []),
    ...(user && user.role !== 'ADMIN' && user.canPublish ? [{ href: '/publicar', label: 'Publicar' }] : []),
    ...(user?.role === 'ADMIN' ? [{ href: '/admin', label: 'Admin' }] : []),
  ];

  const handleNav = (href: string) => {
    setMobileOpen(false);
    navigate(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E5EC]/80 bg-[#F4F5F8]/85 backdrop-blur-md dark:border-[#1E2636]/90 dark:bg-[#0B0E14]/85 transition-colors duration-200">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="font-display text-xl font-bold tracking-tight text-[#0F141C] dark:text-[#F3F5F9] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2563EB]"
        >
          Vitrina
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          {links.map((link) => (
            <button
              key={link.href}
              type="button"
              onClick={() => handleNav(link.href)}
              className={`whitespace-nowrap shrink-0 cursor-pointer py-1 transition-colors border-b ${
                isActive(link.href)
                  ? 'border-[#2563EB] text-[#0F141C] dark:border-[#60A5FA] dark:text-[#F3F5F9]'
                  : 'border-transparent text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
              }`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Theme switch + 1 primary action */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#D8DCE6] bg-white text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#121722] dark:text-[#E2E8F0] dark:hover:bg-[#1C2434] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <button
              type="button"
              onClick={async () => {
                await signOut();
                navigate('/');
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-[#D8DCE6] bg-white px-4 py-2 text-xs font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#121722] dark:text-[#F3F5F9] dark:hover:bg-[#1C2434] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Salir</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/login')}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-[#2563EB]/20"
            >
              Iniciar sesión
            </button>
          )}
        </div>

        {/* Mobile controls */}
        <div className="flex md:hidden items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8DCE6] bg-white text-[#0F141C] dark:border-[#242E42] dark:bg-[#121722] dark:text-[#F3F5F9]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Abrir menú"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D8DCE6] bg-white text-[#0F141C] dark:border-[#242E42] dark:bg-[#121722] dark:text-[#F3F5F9]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E2E5EC] bg-white px-6 py-4 space-y-1 dark:border-[#1E2636] dark:bg-[#121722]">
          {links.map((link) => (
            <button
              key={link.href}
              type="button"
              onClick={() => handleNav(link.href)}
              className={`block w-full text-left py-2.5 text-sm font-medium ${
                isActive(link.href)
                  ? 'text-[#2563EB] dark:text-[#60A5FA]'
                  : 'text-[#0F141C] dark:text-[#E2E8F0]'
              }`}
            >
              {link.label}
            </button>
          ))}
          <div className="pt-3 mt-2 border-t border-[#E2E5EC] dark:border-[#1E2636]">
            {user ? (
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  handleNav('/');
                }}
                className="w-full rounded-lg border border-[#D8DCE6] bg-white py-2.5 text-sm font-medium text-[#0F141C] dark:border-[#242E42] dark:bg-[#1C2434] dark:text-[#F3F5F9]"
              >
                Salir ({user.email})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('/login')}
                className="w-full rounded-lg bg-[#2563EB] py-2.5 text-sm font-semibold text-white dark:bg-[#3B82F6] dark:text-[#0B0E14]"
              >
                Iniciar sesión
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
