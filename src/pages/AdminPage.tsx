import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  CheckCircle2,
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
import type {
  AdminStats,
  AdminUserItem,
  AppItem,
  AppType,
  InboxItem,
  LicenseItem,
  ListingFeeInboxItem,
  PublishFeeMode,
} from '../lib/types.ts';

interface AdminPageProps {
  navigate: (to: string) => void;
}

type AdminSection = 'inbox' | 'apps' | 'users' | 'new' | 'edit';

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

const inputClass =
  'w-full rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-2 text-sm text-[#0F141C] placeholder:text-[#737E92] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90] dark:focus:border-[#3B82F6] dark:focus:ring-[#3B82F6]/25';

const labelClass = 'block text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] mb-1.5';

interface UserDraft {
  canPublish: boolean;
  publishFeeMode: PublishFeeMode;
  publishFeeAmount: string;
  publishFeeCurrency: string;
}

export function AdminPage({ navigate }: AdminPageProps) {
  const { user, config, loading: authLoading, bootstrapAdmin } = useAuth();
  const [section, setSection] = useState<AdminSection>('inbox');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [listingFees, setListingFees] = useState<ListingFeeInboxItem[]>([]);
  const [apps, setApps] = useState<AppItem[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserItem[]>([]);
  const [userDrafts, setUserDrafts] = useState<Record<string, UserDraft>>({});
  const [userQuery, setUserQuery] = useState('');
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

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

  // Reject reason inline maps
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [feeRejectReasons, setFeeRejectReasons] = useState<Record<string, string>>({});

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
      const [s, inb, feeRes, appRes, userRes] = await Promise.all([
        api.adminStats(),
        api.inbox(),
        api.listListingFees(),
        api.listAdminApps(),
        api.listAdminUsers(),
      ]);
      setStats(s);
      setInbox(inb.inbox);
      setListingFees(feeRes.listingFees);
      setApps(appRes.apps);
      setAdminUsers(userRes.users);
      const nextDrafts: Record<string, UserDraft> = {};
      for (const u of userRes.users) {
        nextDrafts[u.id] = {
          canPublish: Boolean(u.canPublish),
          publishFeeMode: u.publishFeeMode === 'PAID' ? 'PAID' : 'FREE',
          publishFeeAmount: String(u.publishFeeAmount ?? 0),
          publishFeeCurrency: u.publishFeeCurrency || 'USD',
        };
      }
      setUserDrafts(nextDrafts);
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
        text: err instanceof Error ? err.message : 'Error cargando app.',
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
          Panel de administración
        </h1>
        <p className="text-sm text-[#525B6B] dark:text-[#94A0B5]">
          Inicia sesión con una cuenta de administrador para gestionar el marketplace.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
        >
          Iniciar sesión
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg px-6 py-20">
        <div className="rounded-2xl border border-[#E2E5EC] bg-white p-8 space-y-5 dark:border-[#1E2636] dark:bg-[#121722]">
          <ShieldCheck className="h-9 w-9 text-[#2563EB] dark:text-[#60A5FA] stroke-[1.5]" />
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
              {config?.hasAdmin
                ? 'Acceso restringido'
                : 'Configuración inicial de administrador'}
            </h1>
            <p className="text-sm leading-relaxed text-[#525B6B] dark:text-[#94A0B5]">
              {config?.hasAdmin
                ? 'Tu cuenta actual no tiene permisos de administrador.'
                : 'Aún no existe ningún administrador en la base de datos. Puedes activar tu cuenta actual como administrador inicial; esta opción se bloquea permanentemente tras completarse.'}
            </p>
          </div>
          {banner && (
            <div className="rounded-lg border border-[#F5C2C7] bg-[#FDF2F2] p-3 text-xs text-[#991B1B] dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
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
              className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
            >
              Activar mi cuenta ({user.email}) como ADMIN
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-lg border border-[#D8DCE6] bg-white px-4 py-2 text-xs font-medium text-[#0F141C] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] cursor-pointer"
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

  const handleViewListingProof = async (fee: ListingFeeInboxItem) => {
    try {
      const { blob, contentType } = await api.fetchListingProofBlob(fee.id);
      const url = URL.createObjectURL(blob);
      setProofPreview({
        url,
        name: fee.proofName ?? 'comprobante-publicacion',
        isImage: contentType.startsWith('image/'),
      });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo abrir el comprobante.',
      });
    }
  };

  const handleSaveUserAccess = async (target: AdminUserItem) => {
    const draft = userDrafts[target.id];
    if (!draft) return;
    setBanner(null);
    setSavingUserId(target.id);
    try {
      await api.updateUserPublishAccess(target.id, {
        canPublish: draft.canPublish,
        publishFeeMode: draft.publishFeeMode,
        publishFeeAmount: Number(draft.publishFeeAmount || 0),
        publishFeeCurrency: (draft.publishFeeCurrency || 'USD').trim().toUpperCase(),
      });
      setBanner({
        kind: 'ok',
        text: draft.canPublish
          ? `Permiso de publicación actualizado para ${target.email} (${
              draft.publishFeeMode === 'PAID' && Number(draft.publishFeeAmount || 0) > 0
                ? formatMoney(Number(draft.publishFeeAmount || 0), draft.publishFeeCurrency || 'USD')
                : 'Gratis'
            }).`
          : `Permiso de publicación retirado para ${target.email}.`,
      });
      await loadAll();
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error guardando permisos.',
      });
    } finally {
      setSavingUserId(null);
    }
  };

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
        text: `Aplicación "${app.name}" creada. Sube su primera versión antes de publicarla.`,
      });
      await loadAll();
      await openEditApp(app.id, true);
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
        await loadAll();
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
        text: err instanceof Error ? err.message : 'Error subiendo la imagen.',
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
      await loadAll();
      setBanner({ kind: 'ok', text: 'Portada actualizada y guardada.' });
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error guardando la portada.',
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
      setBanner({ kind: 'ok', text: 'Cambios de la aplicación guardados.' });
      await loadAll();
      await openEditApp(selectedApp.id, true);
    } catch (err) {
      setBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error guardando los cambios.',
      });
    } finally {
      setSavingEdit(false);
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
        <p className="text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0]">
          Portada de la aplicación
        </p>
        <label className="inline-flex items-center gap-2 rounded-lg border border-[#D8DCE6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] dark:hover:bg-[#222B3D] cursor-pointer whitespace-nowrap transition-colors">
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
        <div className="w-44 aspect-[4/3] shrink-0 overflow-hidden rounded-xl border border-[#D8DCE6] bg-[#E8EBF2] dark:border-[#242E42] dark:bg-[#182030]">
          <CoverMedia src={value} alt="Vista previa" type={appType} />
        </div>
        <div className="flex-1 w-full">
          <p className="mb-2 text-[11px] text-[#525B6B] dark:text-[#94A0B5]">
            O elige una de las portadas sugeridas (JPG, PNG, WebP, AVIF, BMP o GIF, máx. 15 MB):
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {COVER_PRESETS.map((preset) => (
              <button
                key={preset.src}
                type="button"
                onClick={() => handleSelectPresetCover(preset.src, onChange, appIdToSave)}
                className={`overflow-hidden rounded-lg border text-left cursor-pointer transition-all ${
                  value === preset.src
                    ? 'border-[#2563EB] ring-2 ring-[#2563EB]/25 dark:border-[#60A5FA] dark:ring-[#3B82F6]/30'
                    : 'border-[#E2E5EC] hover:border-[#C7D0E0] dark:border-[#242E42] dark:hover:border-[#364461]'
                }`}
              >
                <img
                  src={preset.src}
                  alt={preset.label}
                  className="aspect-[4/3] w-full object-cover"
                />
                <span className="block px-2 py-1 text-[11px] text-[#525B6B] dark:text-[#94A0B5] truncate">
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

  const totalInboxCount = inbox.length + listingFees.length;
  const filteredUsers = adminUsers.filter((u) => {
    const q = userQuery.trim().toLowerCase();
    if (!q) return true;
    return `${u.email} ${u.username ?? ''} ${u.displayName ?? ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 pb-24">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-8">
        <div>
          <p className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA]">
            Consola de gestión
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#0F141C] dark:text-[#F3F5F9]">
            Administración
          </h1>
          <p className="mt-1 text-sm text-[#525B6B] dark:text-[#94A0B5]">
            Gestiona pagos, aplicaciones multimoneda, permisos de publicación y licencias.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl bg-[#E8EBF2] p-1 overflow-x-auto dark:bg-[#141A26]">
          <button
            type="button"
            onClick={() => setSection('inbox')}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
              section === 'inbox'
                ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#222B3D] dark:text-[#F3F5F9]'
                : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
            }`}
          >
            Inbox ({totalInboxCount})
          </button>
          <button
            type="button"
            onClick={() => setSection('apps')}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
              section === 'apps' || section === 'edit'
                ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#222B3D] dark:text-[#F3F5F9]'
                : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
            }`}
          >
            Apps ({apps.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('users')}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
              section === 'users'
                ? 'bg-white text-[#0F141C] shadow-sm dark:bg-[#222B3D] dark:text-[#F3F5F9]'
                : 'text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9]'
            }`}
          >
            Usuarios ({adminUsers.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('new')}
            className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-all ${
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

      {/* KPI row */}
      {stats && (
        <div className="mb-8 grid grid-cols-2 lg:grid-cols-4 border border-[#E2E5EC] rounded-2xl bg-white divide-y lg:divide-y-0 lg:divide-x divide-[#E8EBF2] dark:border-[#1E2636] dark:bg-[#121722] dark:divide-[#1E2636]">
          <div className="p-6">
            <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">Usuarios</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
              {stats.totalUsers}
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">Solicitudes</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
              {stats.totalRequests}
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">Pagadas</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-[#15803D] dark:text-emerald-400">
              {stats.paidRequests}
            </p>
          </div>
          <div className="p-6">
            <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">En revisión</p>
            <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-[#B45309] dark:text-amber-400">
              {stats.reviewRequests + listingFees.length}
            </p>
          </div>
        </div>
      )}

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

      {section === 'inbox' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-hidden dark:border-[#1E2636] dark:bg-[#121722]">
            <div className="flex items-center justify-between border-b border-[#E8EBF2] px-6 py-4 dark:border-[#1E2636]">
              <h2 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Pagos manuales en revisión ({inbox.length})
              </h2>
              <button
                type="button"
                onClick={loadAll}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9] cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Actualizar</span>
              </button>
            </div>
            {inbox.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-[#525B6B] dark:text-[#94A0B5]">
                No hay pagos manuales de apps pendientes de revisión.
              </div>
            ) : (
              <div className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {inbox.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6 hover:bg-[#F8F9FC] dark:hover:bg-[#161C29] transition-colors"
                  >
                    <div className="space-y-1">
                      <p className="font-display text-base font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                        {item.app.name}
                      </p>
                      <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                        {item.userEmail} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(item.paymentAmount, item.paymentCurrency ?? 'USD')}
                        </span>
                      </p>
                      <p className="font-mono text-xs text-[#737E92] dark:text-[#6E7A90]">
                        ID: {item.id}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.hasProof && (
                        <button
                          type="button"
                          onClick={() => handleViewProof(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-xs font-medium text-[#0F141C] hover:bg-[#ECEFF4] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] dark:hover:bg-[#222B3D] cursor-pointer"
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
                        className="w-40 rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 text-xs text-[#0F141C] placeholder:text-[#737E92] dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9] dark:placeholder:text-[#6E7A90]"
                      />
                      <button
                        type="button"
                        onClick={() => handleRejectPayment(item)}
                        className="rounded-lg border border-[#F5C2C7] bg-white px-3 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FDF2F2] dark:border-rose-500/40 dark:bg-transparent dark:text-rose-400 dark:hover:bg-rose-500/10 cursor-pointer"
                      >
                        Rechazar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmPayment(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] dark:bg-emerald-500 dark:text-[#06120C] dark:hover:bg-emerald-400 cursor-pointer"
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

          {/* Listing fee proofs from paid publishers */}
          {listingFees.length > 0 && (
            <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-hidden dark:border-[#1E2636] dark:bg-[#121722]">
              <div className="border-b border-[#E8EBF2] px-6 py-4 dark:border-[#1E2636]">
                <h2 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                  Tarifas de publicación en revisión ({listingFees.length})
                </h2>
              </div>
              <div className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {listingFees.map((fee) => (
                  <div
                    key={fee.id}
                    className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-6"
                  >
                    <div className="space-y-1">
                      <p className="font-display text-base font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                        {fee.name}
                      </p>
                      <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                        Publicador: {fee.ownerUsername ? `@${fee.ownerUsername} · ` : ''}
                        {fee.ownerEmail} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(fee.listingFeeAmount, fee.listingFeeCurrency)}
                        </span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {fee.hasProof && (
                        <button
                          type="button"
                          onClick={() => handleViewListingProof(fee)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-xs font-medium text-[#0F141C] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#F3F5F9] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Ver comprobante</span>
                        </button>
                      )}
                      <input
                        type="text"
                        value={feeRejectReasons[fee.id] ?? ''}
                        onChange={(e) =>
                          setFeeRejectReasons((prev) => ({
                            ...prev,
                            [fee.id]: e.target.value,
                          }))
                        }
                        placeholder="Motivo si rechaza"
                        className="w-40 rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 text-xs text-[#0F141C] dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9]"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await api.rejectListingFee(fee.id, feeRejectReasons[fee.id]);
                          setBanner({ kind: 'ok', text: `Tarifa rechazada para "${fee.name}".` });
                          await loadAll();
                        }}
                        className="rounded-lg border border-[#F5C2C7] px-3 py-2 text-xs font-medium text-[#B91C1C] dark:border-rose-500/40 dark:text-rose-400 cursor-pointer"
                      >
                        Rechazar
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.confirmListingFee(fee.id);
                          setBanner({
                            kind: 'ok',
                            text: `Tarifa confirmada. "${fee.name}" ya puede publicarse.`,
                          });
                          await loadAll();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white dark:bg-emerald-500 dark:text-[#06120C] cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Aprobar publicación</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {section === 'apps' && (
        <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-x-auto dark:border-[#1E2636] dark:bg-[#121722]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E5EC] bg-[#F4F5F8] text-xs font-medium text-[#525B6B] dark:border-[#1E2636] dark:bg-[#0D1119] dark:text-[#94A0B5]">
              <tr>
                <th className="px-6 py-3.5">Aplicación</th>
                <th className="px-6 py-3.5">Tipo</th>
                <th className="px-6 py-3.5 text-right">Precios</th>
                <th className="px-6 py-3.5">Estado</th>
                <th className="px-6 py-3.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
              {apps.map((a) => {
                const pricesList = getAppPrices(a);
                return (
                  <tr
                    key={a.id}
                    className="hover:bg-[#F8F9FC] dark:hover:bg-[#161C29] transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3.5">
                        <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-[#E2E5EC] bg-[#E8EBF2] dark:border-[#242E42] dark:bg-[#182030]">
                          <CoverMedia src={a.coverImage} alt={a.name} type={a.type} />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-[#0F141C] dark:text-[#F3F5F9] truncate">
                            {a.name}
                          </p>
                          <p className="text-xs text-[#737E92] dark:text-[#6E7A90] font-mono tabular-nums">
                            {a.versions?.length ?? 0} v.
                            {a.ownerUsername ? ` · @${a.ownerUsername}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                      {a.type === 'DOWNLOAD' ? 'Descargable' : 'Web'}
                    </td>
                    <td className="px-6 py-4 text-right font-mono text-xs tabular-nums text-[#0F141C] dark:text-[#F3F5F9]">
                      <div>{formatMoney(pricesList[0].amount, pricesList[0].currency)}</div>
                      {pricesList.length > 1 && (
                        <div className="text-[11px] text-[#737E92] dark:text-[#7E8BA3]">
                          +{pricesList.length - 1} {pricesList.length - 1 === 1 ? 'moneda' : 'monedas'}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs">
                      {a.published ? (
                        <span className="font-medium text-[#15803D] dark:text-emerald-400">
                          Publicada
                        </span>
                      ) : (
                        <span className="font-medium text-[#525B6B] dark:text-[#94A0B5]">
                          Borrador
                        </span>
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
                        onClick={async () => {
                          await api.publishApp(a.id, !a.published);
                          await loadAll();
                        }}
                        className="text-xs font-medium text-[#0F141C] dark:text-[#DCE3F0] hover:underline cursor-pointer"
                      >
                        {a.published ? 'Despublicar' : 'Publicar'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar ${a.name}`}
                        onClick={async () => {
                          await api.deleteApp(a.id);
                          setBanner({ kind: 'ok', text: `"${a.name}" eliminada.` });
                          await loadAll();
                        }}
                        className="inline-flex items-center text-xs font-medium text-[#B91C1C] dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {section === 'users' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Permisos de publicación por usuario
              </h2>
              <p className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                Habilita o retira en cualquier momento el permiso para subir apps de forma gratuita o con costo.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737E92]" />
              <input
                type="search"
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Buscar usuario..."
                className={`${inputClass} pl-9`}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-hidden dark:border-[#1E2636] dark:bg-[#121722]">
            {filteredUsers.length === 0 ? (
              <div className="px-6 py-14 text-center text-sm text-[#525B6B] dark:text-[#94A0B5]">
                No se encontraron usuarios.
              </div>
            ) : (
              <div className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {filteredUsers.map((u) => {
                  const draft = userDrafts[u.id] ?? {
                    canPublish: Boolean(u.canPublish),
                    publishFeeMode: u.publishFeeMode === 'PAID' ? 'PAID' : 'FREE',
                    publishFeeAmount: String(u.publishFeeAmount ?? 0),
                    publishFeeCurrency: u.publishFeeCurrency || 'USD',
                  };
                  const updateDraft = (patch: Partial<UserDraft>) =>
                    setUserDrafts((prev) => ({
                      ...prev,
                      [u.id]: { ...draft, ...patch },
                    }));

                  return (
                    <div
                      key={u.id}
                      className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 p-5 hover:bg-[#F8F9FC] dark:hover:bg-[#161C29] transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-medium text-[#0F141C] dark:text-[#F3F5F9]">
                            {u.displayName || u.username || u.email}
                          </span>
                          <span className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                            · {u.role}
                          </span>
                          <span className="font-mono text-xs text-[#737E92] dark:text-[#6E7A90] tabular-nums">
                            · {u.appCount} {u.appCount === 1 ? 'app' : 'apps'}
                          </span>
                        </div>
                        <p className="text-xs text-[#525B6B] dark:text-[#94A0B5] truncate">
                          {u.username ? `@${u.username} · ` : ''}
                          {u.email}
                        </p>
                      </div>

                      {u.role === 'ADMIN' ? (
                        <p className="text-xs font-medium text-[#15803D] dark:text-emerald-400 whitespace-nowrap">
                          Acceso total (administrador)
                        </p>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => updateDraft({ canPublish: !draft.canPublish })}
                            className={`rounded-lg px-3.5 py-2 text-xs font-medium border cursor-pointer whitespace-nowrap transition-colors ${
                              draft.canPublish
                                ? 'border-[#2563EB] bg-[#2563EB] text-white dark:border-[#3B82F6] dark:bg-[#3B82F6] dark:text-[#0B0E14]'
                                : 'border-[#D8DCE6] bg-white text-[#525B6B] dark:border-[#242E42] dark:bg-[#1A2232] dark:text-[#94A0B5]'
                            }`}
                          >
                            {draft.canPublish ? 'Puede subir apps' : 'Sin permiso'}
                          </button>

                          {draft.canPublish && (
                            <>
                              <select
                                value={draft.publishFeeMode}
                                onChange={(e) =>
                                  updateDraft({
                                    publishFeeMode: e.target.value as PublishFeeMode,
                                  })
                                }
                                className="rounded-lg border border-[#D8DCE6] bg-white px-3 py-2 text-xs text-[#0F141C] dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9]"
                              >
                                <option value="FREE">Gratis</option>
                                <option value="PAID">Con costo</option>
                              </select>

                              {draft.publishFeeMode === 'PAID' && (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={draft.publishFeeAmount}
                                    onChange={(e) =>
                                      updateDraft({ publishFeeAmount: e.target.value })
                                    }
                                    placeholder="0.00"
                                    aria-label="Costo por app"
                                    className="w-24 rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 font-mono text-xs text-[#0F141C] dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9]"
                                  />
                                  <input
                                    type="text"
                                    maxLength={8}
                                    value={draft.publishFeeCurrency}
                                    onChange={(e) =>
                                      updateDraft({
                                        publishFeeCurrency: e.target.value
                                          .toUpperCase()
                                          .replace(/[^A-Z0-9]/g, ''),
                                      })
                                    }
                                    placeholder="USD"
                                    aria-label="Moneda del costo"
                                    className="w-16 rounded-lg border border-[#D8DCE6] bg-white px-2.5 py-2 font-mono text-xs text-[#0F141C] dark:border-[#242E42] dark:bg-[#0D1119] dark:text-[#F3F5F9]"
                                  />
                                </div>
                              )}
                            </>
                          )}

                          <button
                            type="button"
                            disabled={savingUserId === u.id}
                            onClick={() => handleSaveUserAccess(u)}
                            className="rounded-lg bg-[#0F141C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#232B3A] dark:bg-[#F3F5F9] dark:text-[#0B0E14] dark:hover:bg-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            {savingUserId === u.id ? 'Guardando...' : 'Guardar'}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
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

          <div>
            <label className={labelClass}>Nombre</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Descripción</label>
            <textarea
              required
              rows={4}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Tipo</label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as AppType)}
                className={inputClass}
              >
                <option value="DOWNLOAD">Descargable</option>
                <option value="WEB">Aplicación web</option>
              </select>
            </div>
            {newType === 'DOWNLOAD' && Number(newPrices[0]?.amount || 0) > 0 && (
              <div>
                <label className={labelClass}>Máximo de activaciones por licencia</label>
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
            className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] cursor-pointer"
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
                {selectedApp.type === 'DOWNLOAD' ? 'Descargable' : 'Aplicación web'} ·{' '}
                {getAppPrices(selectedApp)
                  .map((p) => formatMoney(p.amount, p.currency))
                  .join(' · ')}{' '}
                · {selectedApp.published ? 'Publicada' : 'Borrador'}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await api.publishApp(selectedApp.id, !selectedApp.published);
                await loadAll();
                await openEditApp(selectedApp.id);
              }}
              className="rounded-lg bg-[#0F141C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#232B3A] dark:bg-[#F3F5F9] dark:text-[#0B0E14] dark:hover:bg-white cursor-pointer"
            >
              {selectedApp.published ? 'Pasar a borrador' : 'Publicar app'}
            </button>
          </div>

          <form
            onSubmit={handleUpdateApp}
            className="rounded-2xl border border-[#E2E5EC] bg-white p-7 space-y-5 dark:border-[#1E2636] dark:bg-[#121722]"
          >
            <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
              Datos de la aplicación
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className={labelClass}>Nombre</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelClass}>Descripción</label>
                <textarea
                  required
                  rows={4}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Tipo</label>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as AppType)}
                  className={inputClass}
                >
                  <option value="DOWNLOAD">Descargable</option>
                  <option value="WEB">Aplicación web</option>
                </select>
              </div>
              {editType === 'DOWNLOAD' && Number(editPrices[0]?.amount || 0) > 0 && (
                <div>
                  <label className={labelClass}>Máximo de activaciones por licencia</label>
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

            <div className="pt-1">
              <button
                type="submit"
                disabled={savingEdit || uploadingCover}
                className="rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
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
              <label className={labelClass}>Notas de versión (changelog)</label>
              <textarea
                rows={2}
                value={verChangelog}
                onChange={(e) => setVerChangelog(e.target.value)}
                className={inputClass}
              />
            </div>
            {selectedApp.type === 'DOWNLOAD' && (
              <div>
                <label className={labelClass}>Archivo binario (máx. 500 MB)</label>
                <input
                  type="file"
                  required
                  onChange={(e) => setVerFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-xs text-[#525B6B] dark:text-[#94A0B5] file:mr-3 file:rounded-lg file:border file:border-[#D8DCE6] file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#0F141C] hover:file:bg-[#ECEFF4] dark:file:border-[#242E42] dark:file:bg-[#1A2232] dark:file:text-[#F3F5F9]"
                />
              </div>
            )}
            <button
              type="submit"
              disabled={uploading}
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] dark:bg-[#3B82F6] dark:text-[#0B0E14] dark:hover:bg-[#60A5FA] disabled:opacity-50 cursor-pointer"
            >
              {uploading ? 'Subiendo y calculando SHA-256...' : 'Subir versión'}
            </button>
          </form>

          {/* Versions list */}
          <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-x-auto dark:border-[#1E2636] dark:bg-[#121722]">
            <div className="border-b border-[#E8EBF2] px-6 py-4 dark:border-[#1E2636]">
              <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                Historial de versiones
              </h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2E5EC] bg-[#F4F5F8] text-xs font-medium text-[#525B6B] dark:border-[#1E2636] dark:bg-[#0D1119] dark:text-[#94A0B5]">
                <tr>
                  <th className="px-6 py-3.5">Versión</th>
                  <th className="px-6 py-3.5">Archivo / Tamaño</th>
                  <th className="px-6 py-3.5">Integridad</th>
                  <th className="px-6 py-3.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                {(selectedApp.versions ?? []).map((v) => (
                  <tr
                    key={v.id}
                    className="hover:bg-[#F8F9FC] dark:hover:bg-[#161C29] transition-colors"
                  >
                    <td className="px-6 py-4 font-mono text-xs text-[#0F141C] dark:text-[#F3F5F9]">
                      v{v.version}
                      {v.isLatest && (
                        <span className="ml-2 font-sans text-[#2563EB] dark:text-[#60A5FA] font-medium">
                          Actual
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-xs text-[#525B6B] dark:text-[#94A0B5]">
                      {selectedApp.type === 'DOWNLOAD'
                        ? `${v.fileName ?? '—'} (${formatBytes(v.fileSize)})`
                        : 'URL externa configurada'}
                    </td>
                    <td className="px-6 py-4">
                      {selectedApp.type === 'DOWNLOAD' ? (
                        <ChecksumStatusText verified={Boolean(v.checksumVerifiedAt)} />
                      ) : (
                        <span className="text-xs text-[#525B6B] dark:text-[#94A0B5]">
                          No aplica
                        </span>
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
                          className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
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
            <div className="rounded-2xl border border-[#E2E5EC] bg-white overflow-x-auto dark:border-[#1E2636] dark:bg-[#121722]">
              <div className="border-b border-[#E8EBF2] px-6 py-4 dark:border-[#1E2636]">
                <h3 className="font-display text-lg font-semibold text-[#0F141C] dark:text-[#F3F5F9]">
                  Licencias emitidas ({appLicenses.length})
                </h3>
              </div>
              {appLicenses.length === 0 ? (
                <div className="px-6 py-10 text-sm text-[#525B6B] dark:text-[#94A0B5]">
                  Aún no se han emitido licencias para esta aplicación.
                </div>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E2E5EC] bg-[#F4F5F8] text-xs font-medium text-[#525B6B] dark:border-[#1E2636] dark:bg-[#0D1119] dark:text-[#94A0B5]">
                    <tr>
                      <th className="px-6 py-3.5">Usuario</th>
                      <th className="px-6 py-3.5">Clave</th>
                      <th className="px-6 py-3.5 text-right">Activaciones</th>
                      <th className="px-6 py-3.5">Estado</th>
                      <th className="px-6 py-3.5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EBF2] dark:divide-[#1E2636]">
                    {appLicenses.map((lic) => (
                      <tr
                        key={lic.id}
                        className="hover:bg-[#F8F9FC] dark:hover:bg-[#161C29] transition-colors"
                      >
                        <td className="px-6 py-4 text-xs text-[#0F141C] dark:text-[#DCE3F0]">
                          {lic.userEmail}
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-[#0F141C] dark:text-[#F3F5F9]">
                          {lic.key}
                        </td>
                        <td className="px-6 py-4 text-right font-mono text-xs tabular-nums text-[#3D4655] dark:text-[#B4BED0]">
                          {lic.activationCount} / {lic.maxActivations}
                        </td>
                        <td className="px-6 py-4 text-xs">
                          {lic.revokedAt ? (
                            <span className="text-[#B91C1C] dark:text-rose-400 font-medium">
                              Revocada
                            </span>
                          ) : (
                            <span className="text-[#15803D] dark:text-emerald-400 font-medium">
                              Activa
                            </span>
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
                              className="text-xs font-medium text-[#B91C1C] dark:text-rose-400 hover:underline cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-6">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E2E5EC] bg-white shadow-2xl flex flex-col dark:border-[#242E42] dark:bg-[#121722]">
            <div className="flex items-center justify-between border-b border-[#E2E5EC] px-5 py-3.5 dark:border-[#1E2636]">
              <p className="font-mono text-xs text-[#0F141C] dark:text-[#F3F5F9] truncate">
                {proofPreview.name}
              </p>
              <button
                type="button"
                aria-label="Cerrar vista previa"
                onClick={() => {
                  URL.revokeObjectURL(proofPreview.url);
                  setProofPreview(null);
                }}
                className="p-1 text-[#525B6B] hover:text-[#0F141C] dark:text-[#94A0B5] dark:hover:text-[#F3F5F9] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-auto p-6 text-center">
              {proofPreview.isImage ? (
                <img
                  src={proofPreview.url}
                  alt={proofPreview.name}
                  className="mx-auto max-h-[65vh] rounded-lg border border-[#E2E5EC] dark:border-[#242E42]"
                />
              ) : (
                <a
                  href={proofPreview.url}
                  download={proofPreview.name}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white dark:bg-[#3B82F6] dark:text-[#0B0E14]"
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
