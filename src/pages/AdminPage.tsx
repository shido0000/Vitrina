import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ChecksumStatusText } from '../components/StatusText.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import { api, formatBytes, formatMoney } from '../lib/api.ts';
import type {
  AdminStats,
  AppItem,
  AppType,
  InboxItem,
  LicenseItem,
} from '../lib/types.ts';

interface AdminPageProps {
  navigate: (to: string) => void;
}

type AdminSection = 'inbox' | 'apps' | 'new' | 'edit';

const COVER_PRESETS = [
  {
    label: 'Óptica azul',
    src: '/src/assets/images/app_studio_analytics_1798036904291.jpg',
  },
  {
    label: 'Bóveda titanio',
    src: '/src/assets/images/app_cipher_vault_1798036904012.jpg',
  },
  {
    label: 'Estudio vectorial',
    src: '/src/assets/images/app_vector_forge_1798036904063.jpg',
  },
  {
    label: 'Red modular',
    src: '/src/assets/images/app_cloud_bridge_1798036904808.jpg',
  },
];

export function AdminPage({ navigate }: AdminPageProps) {
  const { user, config, loading: authLoading, bootstrapAdmin } = useAuth();
  const [section, setSection] = useState<AdminSection>('inbox');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [selectedApp, setSelectedApp] = useState<AppItem | null>(null);
  const [appLicenses, setAppLicenses] = useState<LicenseItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Proof modal preview
  const [proofPreview, setProofPreview] = useState<{
    url: string;
    name: string;
    isImage: boolean;
  } | null>(null);

  // Reject reason inline map
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});

  // New app form
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<AppType>('DOWNLOAD');
  const [newPrice, setNewPrice] = useState('0');
  const [newCurrency, setNewCurrency] = useState('USD');
  const [newMaxAct, setNewMaxAct] = useState('5');
  const [newCover, setNewCover] = useState(COVER_PRESETS[0].src);

  // Edit app form
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editType, setEditType] = useState<AppType>('DOWNLOAD');
  const [editPrice, setEditPrice] = useState('0');
  const [editCurrency, setEditCurrency] = useState('USD');
  const [editMaxAct, setEditMaxAct] = useState('5');
  const [editCover, setEditCover] = useState(COVER_PRESETS[0].src);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  // Upload version form
  const [verLabel, setVerLabel] = useState('');
  const [verChangelog, setVerChangelog] = useState('');
  const [verExternalUrl, setVerExternalUrl] = useState('');
  const [verChecksum, setVerChecksum] = useState('');
  const [verFile, setVerFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const isAdmin = user?.role === 'ADMIN';

  const loadAll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [s, inb, appRes] = await Promise.all([
        api.adminStats(),
        api.inbox(),
        api.listAdminApps(),
      ]);
      setStats(s);
      setInbox(inb.inbox);
      setApps(appRes.apps);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error cargando panel admin.',
      });
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      loadAll();
    }
  }, [isAdmin, loadAll]);

  const openEditApp = async (appId: string) => {
    setBanner(null);
    try {
      const [{ app }, { licenses }] = await Promise.all([
        api.getApp(appId),
        api.getAppLicenses(appId),
      ]);
      setSelectedApp(app);
      setEditName(app.name);
      setEditDesc(app.description);
      setEditType(app.type);
      setEditPrice(String(app.price));
      setEditCurrency(app.currency);
      setEditMaxAct(String(app.maxActivations));
      setEditCover(app.coverImage ?? COVER_PRESETS[0].src);
      setAppLicenses(licenses);
      setSection('edit');
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error cargando app.',
      });
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-16 text-sm text-[#596069]">
        Verificando sesión...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#111315]">
          Panel de administración
        </h1>
        <p className="text-sm text-[#596069]">
          Inicia sesión con una cuenta de administrador para gestionar el marketplace.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="rounded-md bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer"
        >
          Iniciar sesión
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-6 py-20">
        <div className="rounded-lg border border-[#E4E5E7] bg-white p-8 space-y-5">
          <ShieldCheck className="h-9 w-9 text-[#1D4ED8] stroke-[1.5]" />
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-[#111315]">
              {config?.hasAdmin
                ? 'Acceso restringido'
                : 'Configuración inicial de administrador'}
            </h1>
            <p className="text-sm leading-relaxed text-[#596069]">
              {config?.hasAdmin
                ? 'Tu cuenta actual tiene rol USER y no puede crear apps ni confirmar pagos manuales. Un administrador existente debe promover tu cuenta mediante SQL.'
                : 'Aún no existe ningún administrador en la base de datos. Puedes activar tu cuenta actual como administrador inicial; esta opción se bloquea permanentemente tras completarse.'}
            </p>
          </div>
          {banner && (
            <div className="rounded-md border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B]">
              {banner.text}
            </div>
          )}
          {!config?.hasAdmin ? (
            <button
              type="button"
              onClick={async () => {
                setBanner(null);
                try {
                  await bootstrapAdmin();
                } catch (err) {
                  setBanner({
                    kind: 'err',
                    text: err instanceof Error ? err.message : 'Error activando admin.',
                  });
                }
              }}
              className="rounded-md bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] cursor-pointer"
            >
              Activar mi cuenta ({user.email}) como ADMIN
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-md border border-[#D4D7DC] px-4 py-2 text-xs font-medium text-[#111315] cursor-pointer"
            >
              Volver al catálogo
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleConfirmPayment = async (item: InboxItem) => {
    setBanner(null);
    try {
      const res = await api.confirmRequest(item.id);
      setBanner({
        kind: 'ok',
        text: res.licenseKey
          ? `Pago confirmado para ${item.app.name}. Licencia emitida: ${res.licenseKey}`
          : `Pago confirmado para ${item.app.name}.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error confirmando pago.',
      });
    }
  };

  const handleRejectPayment = async (item: InboxItem) => {
    setBanner(null);
    try {
      await api.rejectRequest(item.id, rejectReasons[item.id]);
      setBanner({
        kind: 'ok',
        text: `Comprobante rechazado para ${item.app.name}. El usuario puede volver a subir otro.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error rechazando comprobante.',
      });
    }
  };

  const handleViewProof = async (item: InboxItem) => {
    try {
      const { blob, contentType } = await api.fetchProofBlob(item.id);
      const url = URL.createObjectURL(blob);
      setProofPreview({
        url,
        name: item.paymentProofName ?? 'comprobante',
        isImage: contentType.startsWith('image/'),
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo abrir el comprobante.',
      });
    }
  };

  const handleCreateApp = async (e: FormEvent) => {
    e.preventDefault();
    setBanner(null);
    try {
      const { app } = await api.createApp({
        name: newName,
        description: newDesc,
        type: newType,
        price: Number(newPrice),
        currency: newCurrency,
        maxActivations: Number(newPrice) <= 0 ? 1 : Number(newMaxAct),
        coverImage: newCover,
      });
      setNewName('');
      setNewDesc('');
      setNewPrice('0');
      setBanner({
        kind: 'ok',
        text: `Aplicación "${app.name}" creada. Sube su primera versión antes de publicarla.`,
      });
      await loadAll();
      await openEditApp(app.id);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error creando aplicación.',
      });
    }
  };

  const handleUploadCover = async (
    e: ChangeEvent<HTMLInputElement>,
    onUploaded: (url: string) => void,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBanner(null);
    setUploadingCover(true);
    try {
      const { coverImage } = await api.uploadCover(file);
      onUploaded(coverImage);
      setBanner({ kind: 'ok', text: `Imagen "${file.name}" subida correctamente.` });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error subiendo la imagen.',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleUpdateApp = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    setBanner(null);
    setSavingEdit(true);
    try {
      await api.updateApp(selectedApp.id, {
        name: editName,
        description: editDesc,
        type: editType,
        price: Number(editPrice),
        currency: editCurrency,
        maxActivations: Number(editPrice) <= 0 ? 1 : Number(editMaxAct),
        coverImage: editCover || null,
      });
      setBanner({ kind: 'ok', text: 'Cambios de la aplicación guardados.' });
      await loadAll();
      await openEditApp(selectedApp.id);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error guardando los cambios.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const renderCoverPicker = (value: string, onChange: (url: string) => void) => (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-medium text-[#111315]">Portada de la aplicación</p>
        <label className="inline-flex items-center gap-2 rounded-md border border-[#D4D7DC] bg-white px-3 py-1.5 text-xs font-medium text-[#111315] hover:bg-[#F0F1F2] cursor-pointer whitespace-nowrap">
          <Upload className="h-3.5 w-3.5" />
          <span>{uploadingCover ? 'Subiendo...' : 'Subir foto propia'}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            disabled={uploadingCover}
            onChange={(e) => handleUploadCover(e, onChange)}
          />
        </label>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <div className="w-40 shrink-0 overflow-hidden rounded-md border border-[#D4D7DC] bg-[#ECEEF1]">
          <img
            src={value}
            alt="Vista previa de portada"
            className="aspect-[4/3] w-full object-cover"
          />
        </div>
        <div className="flex-1 w-full">
          <p className="mb-2 text-[11px] text-[#596069]">
            O elige una de las portadas sugeridas (JPG, PNG, WebP o GIF, máx. 5 MB):
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {COVER_PRESETS.map((preset) => (
              <button
                key={preset.src}
                type="button"
                onClick={() => onChange(preset.src)}
                className={`overflow-hidden rounded-md border text-left cursor-pointer ${
                  value === preset.src
                    ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/20'
                    : 'border-[#E4E5E7]'
                }`}
              >
                <img
                  src={preset.src}
                  alt={preset.label}
                  className="aspect-[4/3] w-full object-cover"
                />
                <span className="block px-2 py-1 text-[11px] text-[#596069] truncate">
                  {preset.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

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
        if (!verFile) {
          throw new Error('Selecciona el archivo binario para subir.');
        }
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
      await loadAll();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error subiendo versión.',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 pb-20">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#111315]">
            Administración
          </h1>
          <p className="mt-1 text-sm text-[#596069]">
            Gestiona pagos manuales, aplicaciones, versiones SHA-256 y licencias emitidas.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-[#EAECEF] p-1">
          <button
            type="button"
            onClick={() => setSection('inbox')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              section === 'inbox'
                ? 'bg-white text-[#111315] shadow-sm'
                : 'text-[#596069] hover:text-[#111315]'
            }`}
          >
            Inbox ({inbox.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('apps')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              section === 'apps' || section === 'edit'
                ? 'bg-white text-[#111315] shadow-sm'
                : 'text-[#596069] hover:text-[#111315]'
            }`}
          >
            Apps ({apps.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('new')}
            className={`inline-flex items-center gap-1 rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
              section === 'new'
                ? 'bg-white text-[#111315] shadow-sm'
                : 'text-[#596069] hover:text-[#111315]'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Nueva app</span>
          </button>
        </div>
      </div>

      {/* KPI row */}
      {stats && (
        <div className="mb-8 grid grid-cols-2 lg:grid-cols-4 border border-[#E4E5E7] rounded-lg bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#ECEEF1]">
          <div className="p-5">
            <p className="text-xs text-[#596069]">Usuarios</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#111315]">
              {stats.totalUsers}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#596069]">Solicitudes</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#111315]">
              {stats.totalRequests}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#596069]">Pagadas</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#15803D]">
              {stats.paidRequests}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-[#596069]">En revisión</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B45309]">
              {stats.reviewRequests}
            </p>
          </div>
        </div>
      )}

      {banner && (
        <div
          className={`mb-6 rounded-md border px-4 py-3 text-sm ${
            banner.kind === 'ok'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#F5C2C7] bg-[#FDF2F2] text-[#991B1B]'
          }`}
        >
          {banner.text}
        </div>
      )}

      {section === 'inbox' && (
        <div className="rounded-lg border border-[#E4E5E7] bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#ECEEF1] px-6 py-4">
            <h2 className="font-display text-lg font-semibold text-[#111315]">
              Pagos manuales en revisión
            </h2>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#596069] hover:text-[#111315] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>
          {inbox.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-[#596069]">
              No hay pagos manuales pendientes de revisión en este momento.
            </div>
          ) : (
            <div className="divide-y divide-[#ECEEF1]">
              {inbox.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6"
                >
                  <div className="space-y-1">
                    <p className="font-display text-base font-semibold text-[#111315]">
                      {item.app.name}
                    </p>
                    <p className="text-xs text-[#596069]">
                      {item.userEmail} ·{' '}
                      <span className="font-mono tabular-nums">
                        {formatMoney(item.paymentAmount, item.paymentCurrency ?? 'USD')}
                      </span>
                    </p>
                    <p className="font-mono text-xs text-[#7A818B]">
                      ID: {item.id}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.hasProof && (
                      <button
                        type="button"
                        onClick={() => handleViewProof(item)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D7DC] bg-white px-3 py-2 text-xs font-medium text-[#111315] hover:bg-[#F0F1F2] cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Ver comprobante</span>
                      </button>
                    )}
                    <input
                      type="text"
                      value={rejectReasons[item.id] ?? ''}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder="Motivo si rechaza"
                      className="w-40 rounded-md border border-[#D4D7DC] px-2.5 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleRejectPayment(item)}
                      className="rounded-md border border-[#F5C2C7] bg-white px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FDF2F2] cursor-pointer"
                    >
                      Rechazar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmPayment(item)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Confirmar pago</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'apps' && (
        <div className="rounded-lg border border-[#E4E5E7] bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E4E5E7] bg-[#F7F7F5] text-xs font-medium text-[#596069]">
              <tr>
                <th className="px-6 py-3">Aplicación</th>
                <th className="px-6 py-3">Tipo</th>
                <th className="px-6 py-3 text-right">Precio</th>
                <th className="px-6 py-3">Estado</th>
                <th className="px-6 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEEF1]">
              {apps.map((a) => (
                <tr key={a.id} className="hover:bg-[#FAFAFA]">
                  <td className="px-6 py-4">
                    <p className="font-medium text-[#111315]">{a.name}</p>
                    <p className="text-xs text-[#7A818B] font-mono">
                      {a.versions?.length ?? 0} versiones
                    </p>
                  </td>
                  <td className="px-6 py-4 text-xs text-[#596069]">
                    {a.type === 'DOWNLOAD' ? 'Descargable' : 'Web'}
                  </td>
                  <td className="px-6 py-4 text-right font-mono text-xs tabular-nums text-[#111315]">
                    {formatMoney(a.price, a.currency)}
                  </td>
                  <td className="px-6 py-4 text-xs">
                    {a.published ? (
                      <span className="font-medium text-[#15803D]">Publicada</span>
                    ) : (
                      <span className="font-medium text-[#596069]">Borrador</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right whitespace-nowrap space-x-3">
                    <button
                      type="button"
                      onClick={() => openEditApp(a.id)}
                      className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.publishApp(a.id, !a.published);
                        await loadAll();
                      }}
                      className="text-xs font-medium text-[#111315] hover:underline cursor-pointer"
                    >
                      {a.published ? 'Despublicar' : 'Publicar'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteApp(a.id);
                        setBanner({ kind: 'ok', text: `"${a.name}" eliminada.` });
                        await loadAll();
                      }}
                      className="inline-flex items-center text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {section === 'new' && (
        <form
          onSubmit={handleCreateApp}
          className="max-w-2xl rounded-lg border border-[#E4E5E7] bg-white p-6 space-y-5"
        >
          <h2 className="font-display text-xl font-semibold text-[#111315]">
            Nueva aplicación
          </h2>

          <div>
            <label className="block text-xs font-medium text-[#111315] mb-1">
              Nombre
            </label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#111315] mb-1">
              Descripción
            </label>
            <textarea
              required
              rows={4}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#111315] mb-1">
                Tipo
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as AppType)}
                className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2 text-sm"
              >
                <option value="DOWNLOAD">Descargable</option>
                <option value="WEB">Aplicación web</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111315] mb-1">
                Precio
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111315] mb-1">
                Moneda
              </label>
              <input
                type="text"
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value.toUpperCase())}
                className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          {newType === 'DOWNLOAD' && Number(newPrice) > 0 && (
            <div className="max-w-xs">
              <label className="block text-xs font-medium text-[#111315] mb-1">
                Máximo de activaciones por licencia
              </label>
              <input
                type="number"
                min="1"
                max="500"
                value={newMaxAct}
                onChange={(e) => setNewMaxAct(e.target.value)}
                className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-sm"
              />
            </div>
          )}

          {renderCoverPicker(newCover, setNewCover)}

          <button
            type="submit"
            className="rounded-md bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] cursor-pointer"
          >
            Crear aplicación
          </button>
        </form>
      )}

      {section === 'edit' && selectedApp && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#111315]">
                {selectedApp.name}
              </h2>
              <p className="text-xs text-[#596069]">
                {selectedApp.type === 'DOWNLOAD' ? 'Descargable' : 'Aplicación web'} ·{' '}
                {formatMoney(selectedApp.price, selectedApp.currency)} ·{' '}
                {selectedApp.published ? 'Publicada' : 'Borrador'}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await api.publishApp(selectedApp.id, !selectedApp.published);
                await loadAll();
                await openEditApp(selectedApp.id);
              }}
              className="rounded-md bg-[#111315] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {selectedApp.published ? 'Pasar a borrador' : 'Publicar app'}
            </button>
          </div>

          <form
            onSubmit={handleUpdateApp}
            className="rounded-lg border border-[#E4E5E7] bg-white p-6 space-y-5"
          >
            <h3 className="font-display text-lg font-semibold text-[#111315]">
              Datos de la aplicación
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#111315] mb-1">
                  Nombre
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#111315] mb-1">
                  Descripción
                </label>
                <textarea
                  required
                  rows={4}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:col-span-2">
                <div>
                  <label className="block text-xs font-medium text-[#111315] mb-1">
                    Tipo
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as AppType)}
                    className="w-full rounded-md border border-[#D4D7DC] bg-white px-3 py-2 text-sm"
                  >
                    <option value="DOWNLOAD">Descargable</option>
                    <option value="WEB">Aplicación web</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#111315] mb-1">
                    Precio
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#111315] mb-1">
                    Moneda
                  </label>
                  <input
                    type="text"
                    value={editCurrency}
                    onChange={(e) => setEditCurrency(e.target.value.toUpperCase())}
                    className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              {editType === 'DOWNLOAD' && Number(editPrice) > 0 && (
                <div className="max-w-xs">
                  <label className="block text-xs font-medium text-[#111315] mb-1">
                    Máximo de activaciones por licencia
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={editMaxAct}
                    onChange={(e) => setEditMaxAct(e.target.value)}
                    className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-sm"
                  />
                </div>
              )}
            </div>

            {renderCoverPicker(editCover, setEditCover)}

            <div className="pt-1">
              <button
                type="submit"
                disabled={savingEdit || uploadingCover}
                className="rounded-md bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </form>

          <form
            onSubmit={handleUploadVersion}
            className="rounded-lg border border-[#E4E5E7] bg-white p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-[#111315]">
              Subir nueva versión
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#111315] mb-1">
                  Versión
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: 1.0.0"
                  value={verLabel}
                  onChange={(e) => setVerLabel(e.target.value)}
                  className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-sm"
                />
              </div>
              {selectedApp.type === 'DOWNLOAD' ? (
                <div>
                  <label className="block text-xs font-medium text-[#111315] mb-1">
                    SHA-256 esperado (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="64 caracteres hex"
                    value={verChecksum}
                    onChange={(e) => setVerChecksum(e.target.value)}
                    className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 font-mono text-xs"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#111315] mb-1">
                    URL externa (https://)
                  </label>
                  <input
                    type="url"
                    required
                    placeholder="https://app.tudominio.com"
                    value={verExternalUrl}
                    onChange={(e) => setVerExternalUrl(e.target.value)}
                    className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 text-sm"
                  />
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-[#111315] mb-1">
                Notas de versión (changelog)
              </label>
              <textarea
                rows={2}
                value={verChangelog}
                onChange={(e) => setVerChangelog(e.target.value)}
                className="w-full rounded-md border border-[#D4D7DC] px-3 py-2 text-sm"
              />
            </div>
            {selectedApp.type === 'DOWNLOAD' && (
              <div>
                <label className="block text-xs font-medium text-[#111315] mb-1">
                  Archivo binario (máx. 500 MB)
                </label>
                <input
                  type="file"
                  required
                  onChange={(e) => setVerFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[#596069]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={uploading}
              className="rounded-md bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-50 cursor-pointer"
            >
              {uploading ? 'Subiendo y calculando SHA-256...' : 'Subir versión'}
            </button>
          </form>

          {/* Versions list */}
          <div className="rounded-lg border border-[#E4E5E7] bg-white overflow-x-auto">
            <div className="border-b border-[#ECEEF1] px-6 py-4">
              <h3 className="font-display text-lg font-semibold text-[#111315]">
                Historial de versiones
              </h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E4E5E7] bg-[#F7F7F5] text-xs font-medium text-[#596069]">
                <tr>
                  <th className="px-6 py-3">Versión</th>
                  <th className="px-6 py-3">Archivo / Tamaño</th>
                  <th className="px-6 py-3">Integridad</th>
                  <th className="px-6 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF1]">
                {(selectedApp.versions ?? []).map((v) => (
                  <tr key={v.id}>
                    <td className="px-6 py-4 font-mono text-xs text-[#111315]">
                      v{v.version}
                      {v.isLatest && (
                        <span className="ml-2 font-sans text-[#1D4ED8] font-medium">
                          Actual
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-[#596069]">
                      {selectedApp.type === 'DOWNLOAD'
                        ? `${v.fileName ?? '—'} (${formatBytes(v.fileSize)})`
                        : 'URL externa configurada'}
                    </td>
                    <td className="px-6 py-4">
                      {selectedApp.type === 'DOWNLOAD' ? (
                        <ChecksumStatusText verified={Boolean(v.checksumVerifiedAt)} />
                      ) : (
                        <span className="text-xs text-[#596069]">No aplica</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {selectedApp.type === 'DOWNLOAD' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const r = await api.verifyVersion(selectedApp.id, v.id);
                            setBanner({
                              kind: r.verified ? 'ok' : 'err',
                              text: r.verified
                                ? `SHA-256 verificado para v${v.version}.`
                                : `Checksum inválido para v${v.version}. Descarga bloqueada.`,
                            });
                            await openEditApp(selectedApp.id);
                          }}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
                        >
                          Re-verificar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Licenses list */}
          {selectedApp.type === 'DOWNLOAD' && (
            <div className="rounded-lg border border-[#E4E5E7] bg-white overflow-x-auto">
              <div className="border-b border-[#ECEEF1] px-6 py-4">
                <h3 className="font-display text-lg font-semibold text-[#111315]">
                  Licencias emitidas ({appLicenses.length})
                </h3>
              </div>
              {appLicenses.length === 0 ? (
                <div className="px-6 py-10 text-sm text-[#596069]">
                  Aún no se han emitido licencias para esta aplicación.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E4E5E7] bg-[#F7F7F5] text-xs font-medium text-[#596069]">
                    <tr>
                      <th className="px-6 py-3">Usuario</th>
                      <th className="px-6 py-3">Clave</th>
                      <th className="px-6 py-3 text-right">Activaciones</th>
                      <th className="px-6 py-3">Estado</th>
                      <th className="px-6 py-3 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEEF1]">
                    {appLicenses.map((lic) => (
                      <tr key={lic.id}>
                        <td className="px-6 py-4 text-xs text-[#111315]">
                          {lic.userEmail}
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-[#111315]">
                          {lic.key}
                        </td>
                        <td className="px-6 py-4 text-right font-mono text-xs tabular-nums">
                          {lic.activationCount} / {lic.maxActivations}
                        </td>
                        <td className="px-6 py-4 text-xs">
                          {lic.revokedAt ? (
                            <span className="text-[#B91C1C] font-medium">Revocada</span>
                          ) : (
                            <span className="text-[#15803D] font-medium">Activa</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          {!lic.revokedAt && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.revokeLicense(lic.key);
                                await openEditApp(selectedApp.id);
                              }}
                              className="text-xs font-medium text-[#B91C1C] hover:underline cursor-pointer"
                            >
                              Revocar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {/* Proof preview modal */}
      {proofPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-6">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-lg bg-white shadow-xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E4E5E7] px-5 py-3.5">
              <p className="font-mono text-xs text-[#111315] truncate">
                {proofPreview.name}
              </p>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(proofPreview.url);
                  setProofPreview(null);
                }}
                className="p-1 text-[#596069] hover:text-[#111315] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-auto p-6 text-center">
              {proofPreview.isImage ? (
                <img
                  src={proofPreview.url}
                  alt={proofPreview.name}
                  className="mx-auto max-h-[65vh] rounded border border-[#E4E5E7]"
                />
              ) : (
                <a
                  href={proofPreview.url}
                  download={proofPreview.name}
                  className="inline-flex items-center gap-2 rounded-md bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Descargar comprobante ({proofPreview.name})
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
