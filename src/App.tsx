import { useCallback, useEffect, useState } from 'react';
import { Nav } from './components/Nav.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { ThemeProvider, useTheme } from './context/ThemeContext.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { AppDetailPage } from './pages/AppDetailPage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { LicensesPage } from './pages/LicensesPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { MePage } from './pages/MePage.tsx';
import { PublisherPage } from './pages/PublisherPage.tsx';

function RouterShell() {
  const [path, setPath] = useState(() => window.location.pathname || '/');
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setPath(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const renderPage = () => {
    if (path === '/login' || path === '/register') {
      return <LoginPage navigate={navigate} />;
    }
    if (path === '/me') {
      return <MePage navigate={navigate} />;
    }
    if (path === '/publicar') {
      return <PublisherPage navigate={navigate} />;
    }
    if (path === '/licencias') {
      return <LicensesPage />;
    }
    if (path.startsWith('/admin')) {
      return <AdminPage navigate={navigate} />;
    }
    const appMatch = path.match(/^\/apps\/([^/]+)$/);
    if (appMatch) {
      return <AppDetailPage appId={decodeURIComponent(appMatch[1])} navigate={navigate} />;
    }
    return <CatalogPage navigate={navigate} />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F8] text-[#0F141C] dark:bg-[#0B0E14] dark:text-[#F3F5F9] transition-colors duration-200">
      <Nav path={path} navigate={navigate} />
      <main className="flex-1">{renderPage()}</main>
      <footer className="border-t border-[#E2E5EC] bg-white/70 dark:border-[#1E2636] dark:bg-[#0D1119]/80">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-6 py-10 text-xs text-[#525B6B] dark:text-[#94A0B5]">
          <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3">
            <span className="font-display text-sm font-bold text-[#0F141C] dark:text-[#F3F5F9]">
              Vitrina
            </span>
            <span aria-hidden="true" className="hidden sm:inline text-[#CBD2DE] dark:text-[#2E394E]">
              ·
            </span>
            <p>Marketplace de aplicaciones y licencias</p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hover:text-[#0F141C] dark:hover:text-[#F3F5F9] transition-colors cursor-pointer whitespace-nowrap"
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => navigate('/licencias')}
              className="hover:text-[#0F141C] dark:hover:text-[#F3F5F9] transition-colors cursor-pointer whitespace-nowrap"
            >
              Validar licencia
            </button>
            <button
              type="button"
              onClick={() => navigate('/me')}
              className="hover:text-[#0F141C] dark:hover:text-[#F3F5F9] transition-colors cursor-pointer whitespace-nowrap"
            >
              Mis apps
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="hover:text-[#0F141C] dark:hover:text-[#F3F5F9] transition-colors cursor-pointer whitespace-nowrap"
            >
              {theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RouterShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
