import { useCallback, useEffect, useState } from 'react';
import { Nav } from './components/Nav.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { AppDetailPage } from './pages/AppDetailPage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { LicensesPage } from './pages/LicensesPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { MePage } from './pages/MePage.tsx';

function RouterShell() {
  const [path, setPath] = useState(() => window.location.pathname || '/');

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
    <div className="min-h-screen flex flex-col bg-[#F7F7F5] text-[#111315]">
      <Nav path={path} navigate={navigate} />
      <main className="flex-1">{renderPage()}</main>
      <footer className="border-t border-[#E4E5E7] bg-[#F7F7F5]">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 px-6 py-8 text-xs text-[#596069]">
          <p>Vitrina — Marketplace de aplicaciones y licencias</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="hover:text-[#111315] cursor-pointer"
            >
              Catálogo
            </button>
            <button
              type="button"
              onClick={() => navigate('/licencias')}
              className="hover:text-[#111315] cursor-pointer"
            >
              Validar licencia
            </button>
            <button
              type="button"
              onClick={() => navigate('/me')}
              className="hover:text-[#111315] cursor-pointer"
            >
              Mis apps
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <RouterShell />
    </AuthProvider>
  );
}
