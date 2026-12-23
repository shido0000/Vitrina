import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { CoverMedia } from '../components/CoverMedia.tsx';
import { api, formatMoney } from '../lib/api.ts';
import type { AppItem } from '../lib/types.ts';

interface CatalogPageProps {
  navigate: (to: string) => void;
}

type FilterMode = 'ALL' | 'DOWNLOAD' | 'WEB' | 'FREE' | 'PAID';

const HERO_IMAGE = '/src/assets/images/hero_software_atelier_1798036902603.jpg';

export function CatalogPage({ navigate }: CatalogPageProps) {
  const [apps, setApps] = useState<AppItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listApps()
      .then((res) => {
        if (active) {
          setApps(res.apps);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Error cargando el catálogo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.filter((a) => {
      if (filter === 'DOWNLOAD' && a.type !== 'DOWNLOAD') return false;
      if (filter === 'WEB' && a.type !== 'WEB') return false;
      if (filter === 'FREE' && a.price > 0) return false;
      if (filter === 'PAID' && a.price <= 0) return false;
      if (q && !`${a.name} ${a.description}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [apps, filter, query]);

  const filterTabs: Array<{ id: FilterMode; label: string }> = [
    { id: 'ALL', label: 'Todas' },
    { id: 'DOWNLOAD', label: 'Descargables' },
    { id: 'WEB', label: 'Aplicaciones web' },
    { id: 'FREE', label: 'Gratis' },
    { id: 'PAID', label: 'De pago' },
  ];

  return (
    <div className="mx-auto max-w-6xl px-6 pb-20">
      {/* Editorial split hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 pt-10 pb-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-between py-2">
          <div className="space-y-5">
            <p className="text-xs font-medium tracking-wide text-[#596069]">
              Distribución controlada · Licencias por activación
            </p>
            <h1 className="font-display text-[clamp(2.25rem,4.2vw,3.5rem)] font-semibold leading-[1.06] tracking-[-0.025em] text-[#111315]">
              Software verificado con entrega trazable
            </h1>
            <p className="max-w-lg text-[16px] leading-relaxed text-[#596069]">
              Publica y adquiere aplicaciones descargables o web. Cada binario se
              verifica con SHA-256, se entrega con marca de agua por comprador y
              emite licencias listas para validar.
            </p>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <a
              href="#catalogo"
              className="inline-flex items-center gap-2 rounded-md bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
            >
              <span>Explorar catálogo</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={() => navigate('/licencias')}
              className="rounded-md border border-[#D4D7DC] bg-white px-5 py-2.5 text-sm font-medium text-[#111315] hover:bg-[#F0F1F2] transition-colors whitespace-nowrap cursor-pointer"
            >
              Validar licencia
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="aspect-[16/10] lg:aspect-auto lg:h-full overflow-hidden rounded-lg border border-[#E4E5E7] bg-[#ECEEF1]">
            <CoverMedia
              src={HERO_IMAGE}
              alt="Estación de trabajo minimalista con hardware de seguridad"
              className="lg:h-full"
            />
          </div>
        </div>
      </section>

      {/* Hairline capability row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-6 border-y border-[#E4E5E7] py-6">
        <div>
          <p className="text-sm font-semibold text-[#111315]">PayPal y pago manual</p>
          <p className="mt-1 text-xs leading-relaxed text-[#596069]">
            Checkout automático internacional o comprobante manual con confirmación.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#111315]">Integridad SHA-256</p>
          <p className="mt-1 text-xs leading-relaxed text-[#596069]">
            Ningún archivo se sirve si su suma de comprobación no está verificada.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#111315]">Watermark al vuelo</p>
          <p className="mt-1 text-xs leading-relaxed text-[#596069]">
            Cada descarga en stream añade un registro del comprador sin alterar el original.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold text-[#111315]">Claves por equipo</p>
          <p className="mt-1 text-xs leading-relaxed text-[#596069]">
            Límite configurable de activaciones, revocación instantánea y validación pública.
          </p>
        </div>
      </section>

      {/* Catalog Section */}
      <section id="catalogo" className="pt-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#111315]">
              Catálogo publicado
            </h2>
            <p className="mt-1 text-sm text-[#596069]">
              Selecciona una aplicación para revisar sus notas de versión y opciones de pago.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A818B]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar aplicación..."
              className="w-full rounded-md border border-[#D4D7DC] bg-white py-2 pl-9 pr-3 text-sm text-[#111315] placeholder:text-[#7A818B] focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/15"
            />
          </div>
        </div>

        {/* Interactive segmented filter bar */}
        <div className="mb-8 flex items-center gap-1 overflow-x-auto pb-1">
          <div className="inline-flex items-center gap-1 rounded-lg bg-[#EAECEF] p-1">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'bg-white text-[#111315] shadow-sm'
                    : 'text-[#596069] hover:text-[#111315]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] p-4 text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="overflow-hidden rounded-lg border border-[#E4E5E7] bg-white animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#ECEEF1]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-28 rounded bg-[#ECEEF1]" />
                  <div className="h-5 w-44 rounded bg-[#ECEEF1]" />
                  <div className="h-4 w-full rounded bg-[#ECEEF1]" />
                  <div className="h-4 w-2/3 rounded bg-[#ECEEF1]" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-[#E4E5E7] bg-white px-6 py-16 text-center">
            <p className="font-display text-lg font-semibold text-[#111315]">
              No hay aplicaciones que coincidan
            </p>
            <p className="mt-1 text-sm text-[#596069]">
              Prueba otra búsqueda o cambia el filtro seleccionado.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('ALL');
              }}
              className="mt-5 rounded-md border border-[#D4D7DC] bg-white px-4 py-2 text-xs font-medium text-[#111315] hover:bg-[#F0F1F2] cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/apps/${item.id}`)}
                className="group flex h-full flex-col overflow-hidden rounded-lg border border-[#E4E5E7] bg-white text-left transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#ECEEF1]">
                  <CoverMedia
                    src={item.coverImage}
                    alt={item.name}
                    type={item.type}
                    className="transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-center gap-2 text-xs text-[#596069]">
                    <span>{item.type === 'DOWNLOAD' ? 'Descargable' : 'Aplicación web'}</span>
                    {item.latestVersion && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          v{item.latestVersion.version}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="mt-2 font-display text-lg font-semibold tracking-tight text-[#111315]">
                    {item.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[#596069]">
                    {item.description}
                  </p>
                  <div className="mt-auto flex items-baseline justify-between border-t border-[#ECEEF1] pt-4 mt-5">
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#111315]">
                      {formatMoney(item.price, item.currency)}
                    </span>
                    <span className="text-xs font-medium text-[#1D4ED8] group-hover:underline">
                      Ver detalles
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
