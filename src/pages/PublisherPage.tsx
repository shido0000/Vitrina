import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { CoverMedia } from '../components/CoverMedia.tsx';
import {
  MultiCurrencyEditor,
  buildPricesPayload,
  toPriceDraftRows,
  type PriceDraftRow,
} from '../components/MultiCurrencyEditor.tsx';
import { ChecksumStatusText } from '../components/StatusText.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api, formatBytes, formatMoney, getAppPrices } from '../lib/api.ts';
import type { AppItem, AppType, LicenseItem } from '../lib/types.ts';

interface PublisherPageProps {
  navigate: (to: string) => void;
}

type PubSection = 'apps' | 'new' | 'edit';

const COVER_PRESETS = [
  { label: 'Óptica azul', src: '/src/assets/images/app_studio_analytics_1798036904291.jpg' },
  { label: 'Bóveda titanio', src: '/src/assets/images/app_cipher_vault_1798036904012.jpg' },
  { label: 'Estudio vectorial', src: '/src/assets/images/app_vector_forge_1798036904063.jpg' },
  { label: 'Red modular', src: '/src/assets/images/app_cloud_bridge_1798036904808.jpg' },
];

const inputClass =
  'w-full rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2 text-sm text-[#0F141C] placeholder:text-[#737E92] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25';

const labelClass = 'block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5';

function listingFeeLabel(app: AppItem): { text: string; tone: string } {
  switch (app.listingFeeStatus) {
    case 'PENDING':
      return {
        text: `Pago pendiente (${formatMoney(app.listingFeeAmount ?? 0, app.listingFeeCurrency ?? 'USD')})`,
        tone: 'text-[#B45309] dark:text-amber-400',
      };
    case 'REVIEW':
      return {
        text: 'Comprobante en revisión',
        tone: 'text-[#B45309] dark:text-amber-400',
      };
    case 'REJECTED':
      return {
        text: 'Comprobante rechazado',
        tone: 'text-[#B91C1C] dark:text-rose-400',
      };
    case 'PAID':
      return {
        text: 'Tarifa confirmada',
        tone: 'text-[#15803D] dark:text-emerald-400',
      };
    default:
      return {
        text: 'Publicación gratuita',
        tone: 'text-[#15803D] dark:text-emerald-400',
      };
  }
}

export function PublisherPage({ navigate }: PublisherPageProps) {
  const { user, config, loading: authLoading } = useAuth();
  const [section, setSection] = useState<PubSection>('apps');
  const [apps, setApps] = useState<AppItem[]>([]);
  const [selectedApp, setSelectedApp] = useState<AppItem | null>(null);
  const [appLicenses, setAppLicenses] = useState<LicenseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // New app form
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<AppType>('DOWNLOAD');
  const [newPrices, setNewPrices] = useState<PriceDraftRow[]>([{ currency: 'USD', amount: '0' }]);
  const [newMaxAct, setNewMaxAct] = useState('5');
  const [newCover, setNewCover] = useState(COVER_PRESETS[0].src);

  // Edit app form
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editType, setEditType] = useState<AppType>('DOWNLOAD');
  const [editPrices, setEditPrices] = useState<PriceDraftRow[]>([{ currency: 'USD', amount: '0' }]);
  const [editMaxAct, setEditMaxAct] = useState('5');
  const [editCover, setEditCover] = useState(COVER_PRESETS[0].src);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingFee, setUploadingFee] = useState(false);

  // Upload version form
  const [verLabel, setVerLabel] = useState('');
  const [verChangelog, setVerChangelog] = useState('');
  const [verExternalUrl, setVerExternalUrl] = useState('');
  const [verChecksum, setVerChecksum] = useState('');
  const [verFile, setVerFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const canPublish = user?.role === 'ADMIN' || Boolean(user?.canPublish);

  const loadMine = useCallback(async () => {
    if (!user || !canPublish) return;
    setLoading(true);
    try {
      const res = await api.listMyPublishedApps();
      setApps(res.apps);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error cargando tus aplicaciones.',
      });
    } finally {
      setLoading(false);
    }
  }, [user, canPublish]);

  useEffect(() => {
    loadMine();
  }, [loadMine]);

  const openEditApp = async (appId: string, preserveBanner = false) => {
    if (!preserveBanner) setBanner(null);
    try {
      const [{ app }, { licenses }] = await Promise.all([
        api.getApp(appId),
        api.getAppLicenses(appId),
      ]);
      setSelectedApp(app);
      setEditName(app.name);
      setEditDesc(app.description);
      setEditType(app.type);
      setEditPrices(toPriceDraftRows(app.prices, app.price, app.currency));
      setEditMaxAct(String(app.maxActivations));
      setEditCover(app.coverImage ?? COVER_PRESETS[0].src);
      setAppLicenses(licenses);
      setSection('edit');
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error cargando la aplicación.',
      });
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-sm text-[#525B6B] dark:text-[#94A0B5]">
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
          Publica tus aplicaciones
        </h1>
        <p className="text-sm text-[#525B6B] dark:text-[#94A0B5]">
          Inicia sesión para gestionar las aplicaciones que tienes autorizadas subir.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white dark:bg-[#3B82F6] dark:text-[#0B0E14] cursor-pointer"
        >
          Iniciar sesión
        </button>
      </div>
    );
  }

  if (!canPublish) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
          Permiso de publicación no activo
        </h1>
        <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
          Tu cuenta todavía no tiene permiso para subir aplicaciones al marketplace. Solicita al administrador que habilite tu acceso como publicador.
        </p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="rounded-lg border border-[#D8DCE6] bg-white px-5 py-2.5 text-sm font-medium text-[#0F141C] dark:border-[#242E42] dark:bg-[#121722] dark:text-[#F3F5F9] cursor-pointer"
        >
          Volver al catálogo
        </button>
      </div>
    );
  }

  const handleUploadCover = async (
    e: ChangeEvent<HTMLInputElement>,
    onUploaded: (url: string) => void,
    appIdToSave?: string,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBanner(null);
    setUploadingCover(true);
    try {
      const { coverImage } = await api.uploadCover(file);
      onUploaded(coverImage);
      if (appIdToSave) {
        await api.updateApp(appIdToSave, { coverImage });
        setSelectedApp((prev) => (prev && prev.id === appIdToSave ? { ...prev, coverImage } : prev));
        await loadMine();
        setBanner({
          kind: 'ok',
          text: `Imagen "${file.name}" subida y guardada en la aplicación.`,
        });
      } else {
        setBanner({
          kind: 'ok',
          text: `Imagen "${file.name}" lista. Se guardará al crear la aplicación.`,
        });
      }
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error subiendo imagen.',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSelectPresetCover = async (
    url: string,
    onChange: (url: string) => void,
    appIdToSave?: string,
  ) => {
    onChange(url);
    if (!appIdToSave) return;
    setBanner(null);
    try {
      await api.updateApp(appIdToSave, { coverImage: url });
      setSelectedApp((prev) => (prev && prev.id === appIdToSave ? { ...prev, coverImage: url } : prev));
      await loadMine();
      setBanner({ kind: 'ok', text: 'Portada actualizada y guardada.' });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error guardando la portada.',
      });
    }
  };

  const renderCoverPicker = (
    value: string,
    onChange: (url: string) => void,
    appType: AppType,
    appIdToSave?: string,
  ) => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0]">Portada (máx. 15 MB)</p>
        <label className="inline-flex items-center gap-2 rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] dark:hover:bg-[#222B3D] cursor-pointer whitespace-nowrap">
          <Upload className="h-3.5 w-3.5" />
          <span>{uploadingCover ? 'Subiendo...' : 'Subir foto propia'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp"
            className="hidden"
            disabled={uploadingCover}
            onChange={(e) => handleUploadCover(e, onChange, appIdToSave)}
          />
        </label>
      </div>
      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <div className="w-40 aspect-[4/3] shrink-0 overflow-hidden rounded-xl border border-[#D8DCE6] bg-[#E8EBF2] dark:border-[#242E42] dark:bg-[#182030]">
          <CoverMedia src={value} alt="Vista previa" type={appType} />
        </div>
        <div className="grid flex-1 w-full grid-cols-2 sm:grid-cols-4 gap-2.5">
          {COVER_PRESETS.map((preset) => (
            <button
              key={preset.src}
              type="button"
              onClick={() => handleSelectPresetCover(preset.src, onChange, appIdToSave)}
              className={`overflow-hidden rounded-lg border text-left cursor-pointer ${
                value === preset.src
                  ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25 dark:border-[#60A5FA]'
                  : 'border-[#E2E5EC] dark:border-[#242E42]'
              }`}
            >
              <img src={preset.src} alt={preset.label} className="aspect-[4/3] w-full object-cover" />
              <span className="block px-2 py-1 text-[11px] text-[#525B6B] dark:text-[#94A0B5] truncate">
                {preset.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const handleCreateApp = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const pricePayload = buildPricesPayload(newPrices);
      const { app } = await api.createApp({
        name: newName,
        description: newDesc,
        type: newType,
        ...pricePayload,
        maxActivations: pricePayload.price <= 0 ? 1 : Number(newMaxAct),
        coverImage: newCover,
      });
      setNewName('');
      setNewDesc('');
      setNewPrices([{ currency: 'USD', amount: '0' }]);
      setNewCover(COVER_PRESETS[0].src);
      setBanner({
        kind: 'ok',
        text:
          app.listingFeeStatus === 'PENDING'
            ? `Aplicación "${app.name}" creada. Sube tu primera versión y el comprobante de publicación para poder publicarla.`
            : `Aplicación "${app.name}" creada. Sube su primera versión para publicarla.`,
      });
      await loadMine();
      await openEditApp(app.id, true);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error creando aplicación.',
      });
    }
  };

  const handleUpdateApp = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setBanner(null);
    setSavingEdit(true);
    try {
      const pricePayload = buildPricesPayload(editPrices);
      await api.updateApp(selectedApp.id, {
        name: editName,
        description: editDesc,
        type: editType,
        ...pricePayload,
        maxActivations: pricePayload.price <= 0 ? 1 : Number(editMaxAct),
        coverImage: editCover || null,
      });
      setBanner({ kind: 'ok', text: 'Cambios guardados.' });
      await loadMine();
      await openEditApp(selectedApp.id, true);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error guardando cambios.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUploadFeeProof = async (appId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBanner(null);
    setUploadingFee(true);
    try {
      await api.uploadListingProof(appId, file);
      setBanner({
        kind: 'ok',
        text: `Comprobante "${file.name}" enviado. El administrador lo revisará pronto.`,
      });
      await loadMine();
      if (selectedApp?.id === appId) await openEditApp(appId);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error subiendo comprobante.',
      });
    } finally {
      setUploadingFee(false);
    }
  };

  const handleUploadVersion = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setBanner(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('version', verLabel.trim());
      if (verChangelog.trim()) fd.append('changelog', verChangelog.trim());
      if (selectedApp.type === 'DOWNLOAD') {
        if (!verFile) throw new Error('Selecciona el archivo binario para subir.');
        fd.append('file', verFile);
        if (verChecksum.trim()) fd.append('checksum', verChecksum.trim());
      } else {
        fd.append('externalUrl', verExternalUrl.trim());
      }
      await api.uploadVersion(selectedApp.id, fd);
      setVerLabel('');
      setVerChangelog('');
      setVerExternalUrl('');
      setVerChecksum('');
      setVerFile(null);
      setBanner({ kind: 'ok', text: 'Versión subida y verificada correctamente.' });
      await openEditApp(selectedApp.id);
      await loadMine();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error subiendo versión.',
      });
    } finally {
      setUploading(false);
    }
  };

  const isPaidPublisher =
    user.role !== 'ADMIN' &&
    user.publishFeeMode === 'PAID' &&
    (user.publishFeeAmount ?? 0) > 0;

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 pb-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-8">
        <div>
          <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
            Estudio de publicador
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
            Mis publicaciones
          </h1>
          <p className="mt-1 text-sm text-[#525B6B] dark:text-[#94A0B5]">
            {isPaidPublisher
              ? `Modalidad: con costo por app (${formatMoney(user.publishFeeAmount ?? 0, user.publishFeeCurrency ?? 'USD')})`
              : 'Modalidad: publicación gratuita habilitada'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-[#E8EBF2] p-1 dark:bg-[#141A26]">
          <button
            type="button"
            onClick={() => setSection('apps')}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
              section === 'apps' || section === 'edit'
                ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#222B3D] dark:text-[#F3F5F9]'
                : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
            }`}
          >
            Mis apps ({apps.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('new')}
            className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer ${
              section === 'new'
                ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#222B3D] dark:text-[#F3F5F9]'
                : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva app</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`mb-6 rounded-xl border px-4 py-3 text-sm ${
            banner.kind === 'ok'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534] dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'border-[#F5C2C7] bg-[#FDF2F2] text-[#991B1B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
          }`}
        >
          {banner.text}
        </div>
      )}

      {section === 'apps' && (
        <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-x-auto dark:border-[#1E2636] dark:bg-[#121722]">
          {loading ? (
            <div className="p-8 text-sm text-[#525B6B] dark:text-[#94A0B5]">Cargando tus apps...</div>
          ) : apps.length === 0 ? (
            <div className="px-6 py-20 text-center space-y-3">
              <p className="font-display text-xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Todavía no has subido aplicaciones
              </p>
              <p className="text-sm text-[#525B6B] dark:text-[#94A0B5]">
                Crea tu primera app con precios en una o varias monedas.
              </p>
              <button
                type="button"
                onClick={() => setSection('new')}
                className="mt-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-xs font-semibold text-white dark:bg-[#3B82F6] dark:text-[#0B0E14] cursor-pointer"
              >
                Crear primera app
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E5EC] bg-[#F4F5F8] text-xs font-medium text-[#525B6B] dark:border-[#1E2636] dark:bg-[#0D1119] dark:text-[#94A0B5]">
                <tr>
                  <th className="px-6 py-3.5">Aplicación</th>
                  <th className="px-6 py-3.5">Precios</th>
                  <th className="px-6 py-3.5">Tarifa publicación</th>
                  <th className="px-6 py-3.5">Estado</th>
                  <th className="px-6 py-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {apps.map((a) => {
                  const fee = listingFeeLabel(a);
                  const pricesList = getAppPrices(a);
                  return (
                    <tr key={a.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#161C29]">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-[#E2E5EC] bg-[#E8EBF2] dark:border-[#242E42] dark:bg-[#182030]">
                            <CoverMedia src={a.coverImage} alt={a.name} type={a.type} />
                          </div>
                          <div>
                            <p className="font-medium text-[#0F141C] dark:text-[#F3F5F9]">{a.name}</p>
                            <p className="text-xs text-[#737E92] dark:text-[#6E7A90] font-mono tabular-nums">
                              {a.type === 'DOWNLOAD' ? 'Descargable' : 'Web'} · {a.versions?.length ?? 0} v.
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs tabular-nums text-[#0F141C] dark:text-[#DCE3F0]">
                        {pricesList.map((p) => formatMoney(p.amount, p.currency)).join(' · ')}
                      </td>
                      <td className={`px-6 py-4 text-xs font-medium ${fee.tone}`}>{fee.text}</td>
                      <td className="px-6 py-4 text-xs">
                        {a.published ? (
                          <span className="font-medium text-[#15803D] dark:text-emerald-400">Publicada</span>
                        ) : (
                          <span className="font-medium text-[#525B6B] dark:text-[#94A0B5]">Borrador</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => openEditApp(a.id)}
                          className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          aria-label={`Eliminar ${a.name}`}
                          onClick={async () => {
                            await api.deleteApp(a.id);
                            setBanner({ kind: 'ok', text: `"${a.name}" eliminada.` });
                            await loadMine();
                          }}
                          className="inline-flex items-center text-xs text-[#B91C1C] dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {section === 'new' && (
        <form
          onSubmit={handleCreateApp}
          className="max-w-2xl rounded-2xl border border-[#E2E5EC] bg-white p-7 space-y-5 dark:border-[#1E2636] dark:bg-[#121722]"
        >
          <h2 className="font-display text-xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
            Nueva aplicación
          </h2>
          {isPaidPublisher && (
            <p className="rounded-lg border border-[#E2E5EC] bg-[#F4F5F8] px-4 py-3 text-xs text-[#525B6B] dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#94A0B5]">
              Esta aplicación tendrá una tarifa de publicación de{' '}
              <strong className="font-mono text-[#0F141C] dark:text-[#F3F5F9]">
                {formatMoney(user.publishFeeAmount ?? 0, user.publishFeeCurrency ?? 'USD')}
              </strong>
              . Después de crearla podrás subir el comprobante para que el administrador habilite su publicación.
            </p>
          )}
          <div>
            <label className={labelClass}>Nombre</label>
            <input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Descripción</label>
            <textarea required rows={4} value={newDesc} onChange={(e) => setNewDesc(e.target.value)} className={inputClass} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Tipo</label>
              <select value={newType} onChange={(e) => setNewType(e.target.value as AppType)} className={inputClass}>
                <option value="DOWNLOAD">Descargable</option>
                <option value="WEB">Aplicación web</option>
              </select>
            </div>
            {newType === 'DOWNLOAD' && Number(newPrices[0]?.amount || 0) > 0 && (
              <div>
                <label className={labelClass}>Activaciones por licencia</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  value={newMaxAct}
                  onChange={(e) => setNewMaxAct(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
            )}
          </div>
          <MultiCurrencyEditor rows={newPrices} onChange={setNewPrices} />
          {renderCoverPicker(newCover, setNewCover, newType)}
          <button
            type="submit"
            className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] cursor-pointer"
          >
            Crear aplicación
          </button>
        </form>
      )}

      {section === 'edit' && selectedApp && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                {selectedApp.name}
              </h2>
              <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                {selectedApp.published ? 'Publicada' : 'Borrador'} ·{' '}
                <span className={listingFeeLabel(selectedApp).tone}>
                  {listingFeeLabel(selectedApp).text}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setBanner(null);
                try {
                  await api.publishApp(selectedApp.id, !selectedApp.published);
                  await loadMine();
                  await openEditApp(selectedApp.id);
                } catch (err) {
                  setBanner({
                    kind: 'err',
                    text: err instanceof Error ? err.message : 'No se pudo cambiar el estado.',
                  });
                }
              }}
              className="rounded-lg bg-[#0F141C] px-4 py-2 text-xs font-semibold text-white dark:bg-[#F3F5F9] dark:text-[#0B0E14] cursor-pointer"
            >
              {selectedApp.published ? 'Pasar a borrador' : 'Publicar app'}
            </button>
          </div>

          {selectedApp.listingFeeStatus &&
            selectedApp.listingFeeStatus !== 'NOT_REQUIRED' &&
            selectedApp.listingFeeStatus !== 'PAID' && (
              <div className="rounded-2xl border border-[#E2E5EC] bg-white p-6 space-y-4 dark:border-[#1E2636] dark:bg-[#121722]">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                    Comprobante de tarifa de publicación
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
                    Para publicar esta app debes abonar{' '}
                    <strong className="font-mono text-[#0F141C] dark:text-[#F3F5F9]">
                      {formatMoney(selectedApp.listingFeeAmount ?? 0, selectedApp.listingFeeCurrency ?? 'USD')}
                    </strong>{' '}
                    y adjuntar el comprobante.
                  </p>
                  {selectedApp.listingFeeRejectReason && (
                    <p className="mt-2 text-xs text-[#B91C1C] dark:text-rose-400">
                      Motivo de rechazo: {selectedApp.listingFeeRejectReason}
                    </p>
                  )}
                  {config?.manualInstructions && (
                    <p className="mt-3 rounded-lg bg-[#F4F5F8] p-3 text-xs whitespace-pre-line text-[#525B6B] dark:bg-[#0D1119] dark:text-[#94A0B5]">
                      {config.manualInstructions}
                    </p>
                  )}
                </div>
                <label className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {uploadingFee
                      ? 'Subiendo...'
                      : selectedApp.hasListingProof
                        ? 'Reemplazar comprobante'
                        : 'Subir comprobante de pago'}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    disabled={uploadingFee}
                    onChange={(e) => handleUploadFeeProof(selectedApp.id, e)}
                  />
                </label>
              </div>
            )}

          <form
            onSubmit={handleUpdateApp}
            className="rounded-2xl border border-[#E2E5EC] bg-white p-7 space-y-5 dark:border-[#1E2636] dark:bg-[#121722]"
          >
            <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
              Datos de la aplicación
            </h3>
            <div>
              <label className={labelClass}>Nombre</label>
              <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Descripción</label>
              <textarea required rows={4} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className={inputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Tipo</label>
                <select value={editType} onChange={(e) => setEditType(e.target.value as AppType)} className={inputClass}>
                  <option value="DOWNLOAD">Descargable</option>
                  <option value="WEB">Aplicación web</option>
                </select>
              </div>
              {editType === 'DOWNLOAD' && Number(editPrices[0]?.amount || 0) > 0 && (
                <div>
                  <label className={labelClass}>Activaciones por licencia</label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={editMaxAct}
                    onChange={(e) => setEditMaxAct(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              )}
            </div>
            <MultiCurrencyEditor rows={editPrices} onChange={setEditPrices} />
            {renderCoverPicker(editCover, setEditCover, editType, selectedApp.id)}
            <button
              type="submit"
              disabled={savingEdit || uploadingCover}
              className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] disabled:opacity-50 cursor-pointer"
            >
              {savingEdit ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </form>

          <form
            onSubmit={handleUploadVersion}
            className="rounded-2xl border border-[#E2E5EC] bg-white p-7 space-y-4 dark:border-[#1E2636] dark:bg-[#121722]"
          >
            <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
              Subir nueva versión
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Versión</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: 1.0.0"
                  value={verLabel}
                  onChange={(e) => setVerLabel(e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </div>
              {selectedApp.type === 'DOWNLOAD' ? (
                <div>
                  <label className={labelClass}>SHA-256 esperado (opcional)</label>
                  <input
                    type="text"
                    placeholder="64 caracteres hex"
                    value={verChecksum}
                    onChange={(e) => setVerChecksum(e.target.value)}
                    className={`${inputClass} font-mono text-xs`}
                  />
                </div>
              ) : (
                <div>
                  <label className={labelClass}>URL externa (https://)</label>
                  <input
                    type="url"
                    required
                    placeholder="https://app.tudominio.com"
                    value={verExternalUrl}
                    onChange={(e) => setVerExternalUrl(e.target.value)}
                    className={inputClass}
                  />
                </div>
              )}
            </div>
            <div>
              <label className={labelClass}>Notas de versión</label>
              <textarea rows={2} value={verChangelog} onChange={(e) => setVerChangelog(e.target.value)} className={inputClass} />
            </div>
            {selectedApp.type === 'DOWNLOAD' && (
              <div>
                <label className={labelClass}>Archivo binario (máx. 500 MB)</label>
                <input
                  type="file"
                  required
                  onChange={(e) => setVerFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[#525B6B] dark:text-[#94A0B5]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white dark:bg-[#3B82F6] dark:text-[#0B0E14] disabled:opacity-50 cursor-pointer"
            >
              {uploading ? 'Subiendo...' : 'Subir versión'}
            </button>
          </form>

          <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-x-auto dark:border-[#1E2636] dark:bg-[#121722]">
            <div className="border-b border-[#E8EBF2] px-6 py-4 dark:border-[#1E2636]">
              <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Versiones ({selectedApp.versions?.length ?? 0})
              </h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E5EC] bg-[#F4F5F8] text-xs font-medium text-[#525B6B] dark:border-[#1E2636] dark:bg-[#0D1119] dark:text-[#94A0B5]">
                <tr>
                  <th className="px-6 py-3">Versión</th>
                  <th className="px-6 py-3">Detalle</th>
                  <th className="px-6 py-3">Integridad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {(selectedApp.versions ?? []).map((v) => (
                  <tr key={v.id}>
                    <td className="px-6 py-4 font-mono text-xs text-[#0F141C] dark:text-[#F3F5F9]">v{v.version}</td>
                    <td className="px-6 py-4 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                      {selectedApp.type === 'DOWNLOAD'
                        ? `${v.fileName ?? '—'} (${formatBytes(v.fileSize)})`
                        : 'URL externa'}
                    </td>
                    <td className="px-6 py-4">
                      {selectedApp.type === 'DOWNLOAD' ? (
                        <ChecksumStatusText verified={Boolean(v.checksumVerifiedAt)} />
                      ) : (
                        <span className="text-xs text-[#525B6B] dark:text-[#94A0B5]">No aplica</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {selectedApp.type === 'DOWNLOAD' && appLicenses.length > 0 && (
            <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-x-auto dark:border-[#1E2636] dark:bg-[#121722]">
              <div className="border-b border-[#E8EBF2] px-6 py-4 dark:border-[#1E2636]">
                <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                  Licencias emitidas ({appLicenses.length})
                </h3>
              </div>
              <table className="w-full text-left text-sm">
                <tbody className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                  {appLicenses.map((lic) => (
                    <tr key={lic.id}>
                      <td className="px-6 py-3 text-xs text-[#0F141C] dark:text-[#DCE3F0]">{lic.userEmail}</td>
                      <td className="px-6 py-3 font-mono text-xs text-[#0F141C] dark:text-[#F3F5F9]">{lic.key}</td>
                      <td className="px-6 py-3 text-right font-mono text-xs tabular-nums text-[#525B6B] dark:text-[#94A0B5]">
                        {lic.activationCount} / {lic.maxActivations}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
