import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CreditCard,
  Fingerprint,
  KeyRound,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { CoverMedia } from '../components/CoverMedia.tsx';
import { api, formatMoney, getAppPrices } from '../lib/api.ts';
import type { AppItem } from '../lib/types.ts';

interface CatalogPageProps {
  navigate: (to: string) => void;
}

type FilterMode = 'ALL' | 'DOWNLOAD' | 'WEB' | 'FREE' | 'PAID';

const HERO_IMAGE = '/src/assets/images/hero_software_atelier_1798036902603.jpg';

const CAPABILITIES = [
  {
    icon: CreditCard,
    title: 'PayPal y pago manual',
    description:
      'Checkout internacional automático o comprobante manual con confirmación del administrador.',
  },
  {
    icon: ShieldCheck,
    title: 'Integridad SHA-256',
    description:
      'Cada versión se verifica antes de servirse; los archivos sin firma válida quedan bloqueados.',
  },
  {
    icon: Fingerprint,
    title: 'Watermark al vuelo',
    description:
      'La descarga en stream adjunta un registro único del comprador sin modificar el binario original.',
  },
  {
    icon: KeyRound,
    title: 'Licencias por equipo',
    description:
      'Límite configurable de activaciones, revocación inmediata y validación pública.',
  },
];

const WORKFLOW_STEPS = [
  {
    num: '01.',
    title: 'Elige tu aplicación y método de pago',
    description:
      'Explora herramientas descargables o web. Obtén apps gratuitas al instante o paga con PayPal o comprobante manual.',
  },
  {
    num: '02.',
    title: 'Recibe tu licencia y enlace protegido',
    description:
      'Al confirmarse la solicitud se emite tu clave personal y un token temporal de descarga de un solo uso.',
  },
  {
    num: '03.',
    title: 'Verifica integridad y activa tu equipo',
    description:
      'Comprueba el hash SHA-256 del archivo descargado y valida la clave desde tu app o el verificador público.',
  },
];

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

  const showSpotlight = filter === 'ALL' && query.trim() === '' && filtered.length >= 2;
  const spotlightApp = showSpotlight ? filtered[0] : null;
  const gridApps = showSpotlight ? filtered.slice(1) : filtered;

  const filterTabs: Array<{ id: FilterMode; label: string }> = [
    { id: 'ALL', label: 'Todas' },
    { id: 'DOWNLOAD', label: 'Descargables' },
    { id: 'WEB', label: 'Aplicaciones web' },
    { id: 'FREE', label: 'Gratis' },
    { id: 'PAID', label: 'De pago' },
  ];

  return (
    <div className="pb-24">
      {/* Full-bleed atmospheric editorial hero */}
      <section className="relative overflow-hidden border-b border-[#E2E5EC] dark:border-[#1E2636] vitrina-hero-grid">
        <div className="pointer-events-none absolute inset-0 vitrina-hero-glow" aria-hidden="true" />
        <div className="relative mx-auto max-w-6xl px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-1">
              <div className="space-y-6">
                <p className="text-xs font-medium tracking-wide text-[#2563EB] dark:text-[#60A5FA]">
                  Distribución controlada · Licencias verificables
                </p>
                <h1 className="font-display text-[clamp(2.5rem,4.7vw,3.85rem)] font-semibold leading-[1.04] tracking-[-0.03em] text-[#0F141C] dark:text-[#F3F5F9]">
                  Software verificado con entrega trazable
                </h1>
                <p className="max-w-lg text-[16px] leading-relaxed text-[#525B6B] dark:text-[#9AA6BA]">
                  Adquiere y gestiona aplicaciones descargables o web en un solo lugar.
                  Cada binario se verifica con SHA-256, incluye marca de agua única por
                  comprador y emite licencias listas para validar.
                </p>
              </div>

              <div className="mt-10 space-y-6">
                <div className="flex flex-wrap items-center gap-3.5">
                  <a
                    href="#catalogo"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] transition-colors shadow-lg shadow-[#2563EB]/20 whitespace-nowrap"
                  >
                    <span>Explorar catálogo</span>
                    <ArrowRight className="h-4 w-4" />
                  </a>
                  <button
                    type="button"
                    onClick={() => navigate('/licencias')}
                    className="rounded-lg border border-[#D8DCE6] bg-white px-6 py-3 text-sm font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#121722] dark:text-[#F3F5F9] dark:hover:bg-[#1C2434] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Validar licencia
                  </button>
                </div>

                {!loading && apps.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-[#E2E5EC] dark:border-[#1E2636] pt-5 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                    <span>
                      <strong className="font-mono text-sm font-semibold tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
                        {apps.length}
                      </strong>{' '}
                      {apps.length === 1 ? 'app publicada' : 'apps publicadas'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>PayPal y pago manual</span>
                    <span aria-hidden="true">·</span>
                    <span>SHA-256 activo</span>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full overflow-hidden rounded-2xl border border-[#DCE1EC] bg-[#E8ECF4] shadow-xl shadow-[#0F141C]/8 dark:border-[#242E42] dark:bg-[#121722] dark:shadow-black/40 aspect-[16/10] lg:aspect-auto lg:min-h-[380px]">
                <CoverMedia
                  src={HERO_IMAGE}
                  alt="Estación de trabajo minimalista con hardware de seguridad"
                  className="lg:h-full"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0E14]/85 via-[#0B0E14]/25 to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                  <p className="font-mono text-[11px] tracking-wide text-white/75">
                    Integridad · Watermark · Control de activaciones
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold leading-snug text-white">
                    Cada descarga protegida de extremo a extremo
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capability strip */}
      <section className="border-b border-[#E2E5EC] bg-white dark:border-[#1E2636] dark:bg-[#0D1119]">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {CAPABILITIES.map(({ icon: Icon, title, description }) => (
              <div key={title} className="space-y-2.5">
                <Icon className="h-5 w-5 text-[#2563EB] dark:text-[#60A5FA] stroke-[1.75]" />
                <p className="font-display text-sm font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                  {title}
                </p>
                <p className="text-xs leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Catalog Section */}
      <section id="catalogo" className="mx-auto max-w-6xl px-6 pt-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8">
          <div className="space-y-1.5">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
              Catálogo publicado
            </h2>
            <p className="text-sm text-[#525B6B] dark:text-[#94A0B5]">
              Selecciona una aplicación para revisar sus notas de versión, integridad y opciones de pago.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737E92] dark:text-[#6E7A90]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar aplicación..."
              className="w-full rounded-lg border border-[#D8DCE6] bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#0F141C] placeholder:text-[#737E92] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#242E42] dark:bg-[#121722] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25"
            />
          </div>
        </div>

        {/* Interactive segmented filter bar + result count */}
        <div className="mb-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="overflow-x-auto pb-1">
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#E8EBF2] p-1 dark:bg-[#141A26]">
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    filter === tab.id
                      ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#222B3D] dark:text-[#F3F5F9]'
                      : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {!loading && (
            <p className="font-mono text-xs tabular-nums text-[#525B6B] dark:text-[#94A0B5] whitespace-nowrap">
              {filtered.length} {filtered.length === 1 ? 'resultado' : 'resultados'}
            </p>
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-[#F5C2C7] bg-[#FDF2F2] p-4 text-sm text-[#991B1B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white dark:border-[#1E2636] dark:bg-[#121722] animate-pulse"
              >
                <div className="aspect-[4/3] bg-[#E8EBF2] dark:bg-[#1C2434]" />
                <div className="p-6 space-y-3">
                  <div className="h-3 w-28 rounded bg-[#E8EBF2] dark:bg-[#1C2434]" />
                  <div className="h-5 w-44 rounded bg-[#E8EBF2] dark:bg-[#1C2434]" />
                  <div className="h-4 w-full rounded bg-[#E8EBF2] dark:bg-[#1C2434]" />
                  <div className="h-4 w-2/3 rounded bg-[#E8EBF2] dark:bg-[#1C2434]" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-[#E2E5EC] bg-white px-6 py-20 text-center dark:border-[#1E2636] dark:bg-[#121722]">
            <p className="font-display text-xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
              No hay aplicaciones que coincidan
            </p>
            <p className="mt-2 text-sm text-[#525B6B] dark:text-[#94A0B5]">
              Prueba otra búsqueda o cambia el filtro seleccionado.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFilter('ALL');
              }}
              className="mt-6 rounded-lg border border-[#D8DCE6] bg-white px-4 py-2 text-xs font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#1C2434] dark:text-[#F3F5F9] dark:hover:bg-[#242E42] cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Editorial spotlight card for visual rhythm */}
            {spotlightApp && (
              <button
                type="button"
                onClick={() => navigate(`/apps/${spotlightApp.id}`)}
                className="group grid w-full grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white text-left transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#C7D0E0] hover:shadow-xl hover:shadow-[#0F141C]/8 dark:border-[#1E2636] dark:bg-[#121722] dark:hover:border-[#303D57] dark:hover:shadow-black/40 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
              >
                <div className="lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[340px] overflow-hidden bg-[#E8EBF2] dark:bg-[#182030]">
                  <CoverMedia
                    src={spotlightApp.coverImage}
                    alt={spotlightApp.name}
                    type={spotlightApp.type}
                    className="transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="lg:col-span-5 flex flex-col justify-between p-7 lg:p-9">
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                      <span className="font-medium text-[#2563EB] dark:text-[#60A5FA]">
                        Destacada
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{spotlightApp.type === 'DOWNLOAD' ? 'Descargable' : 'Aplicación web'}</span>
                      {spotlightApp.latestVersion && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            v{spotlightApp.latestVersion.version}
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-2xl lg:text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
                      {spotlightApp.name}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#9AA6BA] line-clamp-4">
                      {spotlightApp.description}
                    </p>
                  </div>

                  <div className="mt-8 flex items-end justify-between border-t border-[#E8EBF2] dark:border-[#1E2636] pt-5">
                    <div>
                      <p className="text-[11px] text-[#737E92] dark:text-[#7E8BA3]">Licencia</p>
                      <p className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
                        {formatMoney(spotlightApp.price, spotlightApp.currency)}
                      </p>
                      {getAppPrices(spotlightApp).length > 1 && (
                        <p className="mt-0.5 font-mono text-[11px] text-[#525B6B] dark:text-[#94A0B5]">
                          {getAppPrices(spotlightApp)
                            .map((p) => p.currency)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] dark:text-[#60A5FA] group-hover:translate-x-0.5 transition-transform">
                      <span>Ver detalles</span>
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </button>
            )}

            {/* Balanced 3-column grid */}
            {gridApps.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {gridApps.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(`/apps/${item.id}`)}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white text-left transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-[#C7D0E0] hover:shadow-lg hover:shadow-[#0F141C]/8 dark:border-[#1E2636] dark:bg-[#121722] dark:hover:border-[#303D57] dark:hover:shadow-black/35 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#E8EBF2] dark:bg-[#182030]">
                      <CoverMedia
                        src={item.coverImage}
                        alt={item.name}
                        type={item.type}
                        className="transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center gap-2 text-xs text-[#525B6B] dark:text-[#94A0B5]">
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
                      <h3 className="mt-2.5 font-display text-xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
                        {item.name}
                      </h3>
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#525B6B] dark:text-[#9AA6BA]">
                        {item.description}
                      </p>
                      <div className="mt-auto flex items-center justify-between border-t border-[#E8EBF2] dark:border-[#1E2636] pt-4 mt-6">
                        <div>
                          <span className="font-mono text-base font-semibold tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
                            {formatMoney(item.price, item.currency)}
                          </span>
                          {getAppPrices(item).length > 1 && (
                            <p className="font-mono text-[10px] text-[#737E92] dark:text-[#7E8BA3]">
                              {getAppPrices(item)
                                .map((p) => p.currency)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] group-hover:translate-x-0.5 transition-transform">
                          <span>Ver detalles</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Editorial 3-step workflow band */}
      <section className="mx-auto max-w-6xl px-6 pt-24">
        <div className="border-t border-[#E2E5EC] dark:border-[#1E2636] pt-14">
          <div className="max-w-xl space-y-2 mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
              Entrega clara de principio a fin
            </h2>
            <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
              Sin procesos opacos ni aprobaciones innecesarias. Todo queda registrado en tu cuenta.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {WORKFLOW_STEPS.map((step) => (
              <div key={step.num} className="space-y-2.5">
                <p className="font-mono text-sm font-semibold tabular-nums text-[#2563EB] dark:text-[#60A5FA]">
                  {step.num}
                </p>
                <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
