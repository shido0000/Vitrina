import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface NavProps {
  path: string;
  navigate: (to: string) => void;
}

export function Nav({ path, navigate }: NavProps) {
  const { user, unreadNotifications, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (target: string) => {
    if (target === '/') return path === '/' || path.startsWith('/apps/');
    return path === target || path.startsWith(target + '/');
  };

  const links = [
    { href: '/', label: 'Catálogo' },
    { href: '/licencias', label: 'Licencias' },
    ...(user ? [{ href: '/me', label: unreadNotifications > 0 ? `Mis apps (${unreadNotifications})` : 'Mis apps' }] : []),
    ...(user ? [{ href: '/admin', label: 'Admin' }] : []),
  ];

  const handleNav = (href: string) => {
    setMobileOpen(false);
    navigate(href);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E5E7] bg-[#F7F7F5]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-6">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="font-display text-xl font-bold tracking-tight text-[#111315] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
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
                  ? 'border-[#111315] text-[#111315]'
                  : 'border-transparent text-[#596069] hover:text-[#111315]'
              }`}
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="hidden md:flex items-center shrink-0">
          {user ? (
            <button
              type="button"
              onClick={async () => {
                await signOut();
                navigate('/');
              }}
              className="inline-flex items-center gap-2 rounded-md border border-[#D4D7DC] bg-white px-4 py-2 text-xs font-medium text-[#111315] hover:bg-[#F0F1F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Salir</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('/login')}
              className="rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Iniciar sesión
            </button>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Abrir menú"
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-md border border-[#E4E5E7] bg-white text-[#111315]"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E4E5E7] bg-white px-6 py-4 space-y-2">
          {links.map((link) => (
            <button
              key={link.href}
              type="button"
              onClick={() => handleNav(link.href)}
              className={`block w-full text-left py-2.5 text-sm font-medium ${
                isActive(link.href) ? 'text-[#1D4ED8]' : 'text-[#111315]'
              }`}
            >
              {link.label}
            </button>
          ))}
          <div className="pt-2 border-t border-[#E4E5E7]">
            {user ? (
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  handleNav('/');
                }}
                className="w-full rounded-md border border-[#D4D7DC] py-2.5 text-sm font-medium text-[#111315]"
              >
                Salir ({user.email})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('/login')}
                className="w-full rounded-md bg-[#1D4ED8] py-2.5 text-sm font-semibold text-white"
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
