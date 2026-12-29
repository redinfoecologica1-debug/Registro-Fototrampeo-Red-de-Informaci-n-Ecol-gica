import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type {
  CameraRecord,
  DatasetKey,
  DriveMediaItem,
  DriveScanResult,
  SpeciesSummary,
} from '../types/wildlife';
import {
  clearDriveToken,
  initDriveAuth,
  signInWithGoogleDrive,
  signOutGoogleDrive,
} from '../utils/googleAuth';
import {
  DRIVE_ROOT_FOLDERS,
  DriveAuthError,
  clearDriveBlobCache,
  enlargeDriveThumbnail,
  fetchDriveImageBlobUrl,
  formatFileSize,
  scanDriveFolders,
} from '../utils/driveService';

interface MediaGalleryTabProps {
  records: CameraRecord[];
  speciesCatalog: SpeciesSummary[];
}

const SEASON_LABELS: Record<DatasetKey, string> = {
  humeda: 'Época Húmeda',
  seca: 'Época Seca',
  dosel: 'Dosel',
};

const SEASON_COLORS: Record<DatasetKey, string> = {
  humeda: '#1B5E42',
  seca: '#B8731E',
  dosel: '#2E5A68',
};

const PAGE_SIZE = 48;

function formatDateTimeEs(d: Date | null, raw: string): string {
  if (!d) return raw || 'Sin fecha';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()} · ${hh}:${mi}`;
}

function formatDateOnlyEs(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function matchTypeLabel(matchType: DriveMediaItem['matchType']): string {
  switch (matchType) {
    case 'exact_file_station':
      return 'Vinculado por archivo y estación';
    case 'exact_file':
      return 'Vinculado por nombre de archivo';
    case 'species_name':
      return 'Vinculado por nombre de especie';
    case 'station_only':
      return 'Estación identificada (sin especie)';
    default:
      return 'Sin vincular al CSV';
  }
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

interface DriveThumbnailProps {
  item: DriveMediaItem;
  accessToken: string | null;
  size?: number;
  className?: string;
  allowFullBlobFallback?: boolean;
  onAuthExpired?: () => void;
}

function DriveThumbnail({
  item,
  accessToken,
  size = 500,
  className = 'w-full h-full object-cover',
  allowFullBlobFallback = false,
  onAuthExpired,
}: DriveThumbnailProps) {
  const thumbUrl = enlargeDriveThumbnail(item.thumbnailLink, size);
  const [src, setSrc] = useState<string | null>(thumbUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSrc(enlargeDriveThumbnail(item.thumbnailLink, size));
    setFailed(false);
  }, [item.id, item.thumbnailLink, size]);

  const handleError = async () => {
    if (allowFullBlobFallback && item.mediaType === 'image' && accessToken && src === thumbUrl) {
      try {
        const blobUrl = await fetchDriveImageBlobUrl(item.id, accessToken);
        if (blobUrl) {
          setSrc(blobUrl);
          return;
        }
      } catch (err) {
        if (err instanceof DriveAuthError && err.status === 401) {
          onAuthExpired?.();
        }
      }
    }
    if (src?.startsWith('https://lh3.googleusercontent.com/d/')) {setSrc('https://drive.google.com/thumbnail?id='+item.id+'&sz=w'+size);return;}
    setFailed(true);
  };

  if (!src || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-surface-subtle text-ink-muted gap-1.5 p-2 text-center">
        {item.mediaType === 'video' ? (
          <Film className="w-7 h-7 text-rie-bark/70" aria-hidden="true" />
        ) : (
          <ImageIcon className="w-7 h-7 text-rie-bark/70" aria-hidden="true" />
        )}
        <span className="text-[10px] font-mono leading-tight line-clamp-2">{item.name}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={item.name}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => void handleError()}
      className={className}
    />
  );
}

export function MediaGalleryTab({ records, speciesCatalog }: MediaGalleryTabProps) {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('Conectando con Google Drive...');
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<DriveScanResult | null>(null);

  // Browsing state
  const [viewMode, setViewMode] = useState<'species' | 'all'>('species');
  const [selectedSpeciesKey, setSelectedSpeciesKey] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'image' | 'video'>('all');
  const [seasonFilter, setSeasonFilter] = useState<'all' | DatasetKey>('all');
  const [stationFilter, setStationFilter] = useState<string>('all');
  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [matchFilter, setMatchFilter] = useState<'all' | 'linked' | 'unlinked'>('all');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Lightbox modal state
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  // Public no-login folder viewer state (uses Drive embeddedfolderview for link-shared folders)
  const [publicFolderId, setPublicFolderId] = useState<string | null>(null);

  const speciesLookup = useMemo(() => {
    const map = new Map<string, SpeciesSummary>();
    for (const sp of speciesCatalog) map.set(sp.cientifico, sp);
    return map;
  }, [speciesCatalog]);

  const handleAuthExpired = useCallback(() => {
    clearDriveToken();
    clearDriveBlobCache();
    setAccessToken(null);
    setNeedsAuth(true);
    setAuthNotice('Tu sesión de Google expiró. Vuelve a iniciar sesión para ver los archivos de Drive.');
  }, []);

  const runScan = useCallback(
    async (token: string) => {
      setScanning(true);
      setScanError(null);
      setScanStatus('Consultando carpetas de Google Drive...');
      try {
        const res = await scanDriveFolders(token, records, speciesCatalog, setScanStatus);
        setScanResult(res);
      } catch (err) {
        if (err instanceof DriveAuthError && err.status === 401) {
          handleAuthExpired();
          return;
        }
        setScanError(
          err instanceof Error ? err.message : 'No se pudieron leer las carpetas de Google Drive.'
        );
      } finally {
        setScanning(false);
      }
    },
    [records, speciesCatalog, handleAuthExpired]
  );

  // Subscribe to auth state changes
  useEffect(() => {
    let unsubscribe = () => {};
    try { unsubscribe = initDriveAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      }
    );
    } catch {setIsCheckingAuth(false);setNeedsAuth(false)}
    return unsubscribe;
  }, []);

  // Trigger initial scan once authenticated
  useEffect(() => {
    if (!isCheckingAuth && !needsAuth && !scanResult && !scanning && !scanError) {
      void runScan(accessToken || '');
    }
  }, [isCheckingAuth, needsAuth, accessToken, scanResult, scanning, scanError, runScan]);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await signInWithGoogleDrive();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      setScanResult(null);
      setScanError(null);
    } catch {
      setAuthNotice(
        'El inicio de sesión fue cancelado o bloqueado. Permite ventanas emergentes e inténtalo de nuevo.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    clearDriveBlobCache();
    await signOutGoogleDrive();
    setScanResult(null);
    setSelectedSpeciesKey(null);
    setActiveItemId(null);
    setAccessToken(null);
    setUser(null);
    setNeedsAuth(true);
  };

  const allItems = scanResult?.items ?? [];

  const availableStations = useMemo(() => {
    const set = new Set<string>();
    for (const item of allItems) {
      if (item.inferredStation) set.add(item.inferredStation);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  }, [allItems]);

  // Group matched Drive media by species
  const speciesGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        sci: string;
        meta: SpeciesSummary | undefined;
        items: DriveMediaItem[];
        images: number;
        videos: number;
        cover: DriveMediaItem | null;
      }
    >();

    for (const item of allItems) {
      if (!item.matchedSpecies) continue;
      let grp = map.get(item.matchedSpecies);
      if (!grp) {
        grp = {
          sci: item.matchedSpecies,
          meta: speciesLookup.get(item.matchedSpecies),
          items: [],
          images: 0,
          videos: 0,
          cover: null,
        };
        map.set(item.matchedSpecies, grp);
      }
      grp.items.push(item);
      if (item.mediaType === 'image') {
        grp.images += 1;
        if (!grp.cover && item.thumbnailLink) grp.cover = item;
      } else {
        grp.videos += 1;
        if (!grp.cover && item.thumbnailLink) grp.cover = item;
      }
    }

    const q = searchTerm.trim().toLowerCase();
    return [...map.values()]
      .map((g) => ({ ...g, cover: g.cover ?? g.items[0] ?? null }))
      .filter((g) => {
        if (!q) return true;
        return (
          g.sci.toLowerCase().includes(q) ||
          (g.meta?.comun ?? '').toLowerCase().includes(q) ||
          (g.meta?.familia ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.items.length - a.items.length || a.sci.localeCompare(b.sci));
  }, [allItems, speciesLookup, searchTerm]);

  const unlinkedCount = useMemo(
    () => allItems.filter((i) => !i.matchedSpecies).length,
    [allItems]
  );

  // Filtered flat list of Drive media items
  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allItems.filter((item) => {
      if (selectedSpeciesKey && item.matchedSpecies !== selectedSpeciesKey) return false;
      if (mediaFilter !== 'all' && item.mediaType !== mediaFilter) return false;
      if (seasonFilter !== 'all' && item.inferredSeason !== seasonFilter) return false;
      if (stationFilter !== 'all' && item.inferredStation !== stationFilter) return false;
      if (folderFilter !== 'all' && item.rootFolderId !== folderFilter) return false;
      if (matchFilter === 'linked' && !item.matchedSpecies) return false;
      if (matchFilter === 'unlinked' && item.matchedSpecies) return false;
      if (q && !selectedSpeciesKey) {
        const spMeta = item.matchedSpecies ? speciesLookup.get(item.matchedSpecies) : undefined;
        const hay = [
          item.name,
          item.inferredStation ?? '',
          item.matchedSpecies ?? '',
          spMeta?.comun ?? '',
          item.folderPath.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allItems,
    selectedSpeciesKey,
    mediaFilter,
    seasonFilter,
    stationFilter,
    folderFilter,
    matchFilter,
    searchTerm,
    speciesLookup,
  ]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedSpeciesKey, mediaFilter, seasonFilter, stationFilter, folderFilter, matchFilter, searchTerm, viewMode]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  // Summary of CSV sightings for the currently selected species (in species drill-down view or lightbox)
  const getSpeciesSightingSummary = useCallback(
    (sci: string | null) => {
      if (!sci) return null;
      const spRecs = records.filter((r) => r.cientifico === sci);
      if (spRecs.length === 0) return null;
      const bySeason: Record<DatasetKey, { count: number; stations: Set<string>; dates: Date[] }> = {
        humeda: { count: 0, stations: new Set(), dates: [] },
        seca: { count: 0, stations: new Set(), dates: [] },
        dosel: { count: 0, stations: new Set(), dates: [] },
      };
      for (const r of spRecs) {
        const bucket = bySeason[r.dataset];
        bucket.count += 1;
        bucket.stations.add(r.estacion);
        if (r.fecha && r.timestampReliable) bucket.dates.push(r.fecha);
      }
      return {
        total: spRecs.length,
        seasons: (['humeda', 'seca', 'dosel'] as DatasetKey[])
          .filter((k) => bySeason[k].count > 0)
          .map((k) => {
            const dates = bySeason[k].dates.sort((a, b) => a.getTime() - b.getTime());
            return {
              key: k,
              label: SEASON_LABELS[k],
              color: SEASON_COLORS[k],
              count: bySeason[k].count,
              stations: [...bySeason[k].stations].sort((a, b) => a.localeCompare(b, 'es', { numeric: true })),
              dateRange:
                dates.length > 0
                  ? `${formatDateOnlyEs(dates[0])} — ${formatDateOnlyEs(dates[dates.length - 1])}`
                  : 'Fecha referencial',
            };
          }),
      };
    },
    [records]
  );

  const selectedSpeciesSummary = useMemo(
    () => getSpeciesSightingSummary(selectedSpeciesKey),
    [selectedSpeciesKey, getSpeciesSightingSummary]
  );

  const activeIndex = useMemo(
    () => (activeItemId ? filteredItems.findIndex((i) => i.id === activeItemId) : -1),
    [activeItemId, filteredItems]
  );
  const activeItem = activeIndex >= 0 ? filteredItems[activeIndex] : null;
  const activeItemSpeciesSummary = useMemo(
    () => (activeItem?.matchedSpecies ? getSpeciesSightingSummary(activeItem.matchedSpecies) : null),
    [activeItem, getSpeciesSightingSummary]
  );

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (!activeItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveItemId(null);
      if (e.key === 'ArrowRight' && activeIndex < filteredItems.length - 1) {
        setActiveItemId(filteredItems[activeIndex + 1].id);
      }
      if (e.key === 'ArrowLeft' && activeIndex > 0) {
        setActiveItemId(filteredItems[activeIndex - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeItem, activeIndex, filteredItems]);

  const totalImages = allItems.filter((i) => i.mediaType === 'image').length;
  const totalVideos = allItems.filter((i) => i.mediaType === 'video').length;

  // Loading auth check
  if (isCheckingAuth) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-3 text-sm text-ink-muted">
        <RefreshCw className="w-5 h-5 animate-spin text-rie-bark" aria-hidden="true" />
        <span>Verificando acceso a Google Drive...</span>
      </div>
    );
  }

  // Signed-out connect screen (never fake/seeded images)
  if (needsAuth) {
    return (
      <div className="space-y-8">
        <section className="pb-6 border-b border-border-hairline">
          <p className="text-xs font-mono text-ink-muted mb-1.5">
            Google Drive · Solo lectura · 3 carpetas vinculadas
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-rie-espresso">
            Registros fotográficos y de video
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary max-w-2xl">
            Explora las fotografías y videos reales de las cámaras trampa almacenados en Google Drive, organizados por especie y vinculados con su estación, fecha y época de registro.
          </p>
        </section>

        <section className="max-w-2xl mx-auto bg-surface border border-border-hairline rounded-md p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-surface-subtle flex items-center justify-center mx-auto border border-border-hairline">
            <FolderOpen className="w-6 h-6 text-rie-bark" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-xl font-semibold text-rie-espresso">
              Acceso a las carpetas de Drive
            </h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Al iniciar sesión con una cuenta de Google con acceso a las carpetas compartidas, el portal leerá en modo solo lectura las miniaturas, fotos y videos para vincularlos automáticamente con las especies de la base de datos.
            </p>
          </div>

          <button className="px-4 py-2 rounded bg-emerald-800 text-white cursor-pointer" onClick={()=>{setScanError(null);setNeedsAuth(false)}}>Volver a la galería pública</button>
            {authNotice && (
            <div className="text-xs text-threat bg-threat/10 border border-threat/25 rounded-md px-4 py-2.5 text-left">
              {authNotice}
            </div>
          )}

          <div className="flex justify-center pt-1">
            <button
              onClick={() => void handleSignIn()}
              disabled={isSigningIn}
              className="inline-flex items-center gap-3 px-5 py-2.5 bg-white hover:bg-canvas border border-[#D4CBB5] rounded-md text-sm font-medium text-[#2B170A] shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              <GoogleIcon />
              {isSigningIn ? 'Conectando...' : 'Iniciar sesión con Google'}
            </button>
          </div>

          <div className="pt-5 border-t border-border-hairline text-left space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-medium text-ink-muted">
                Acceso directo sin iniciar sesión (si las carpetas son públicas con enlace)
              </div>
              {publicFolderId && (
                <button
                  onClick={() => setPublicFolderId(null)}
                  className="text-xs text-ink-muted hover:text-ink-primary underline cursor-pointer"
                >
                  Ocultar vista integrada
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {DRIVE_ROOT_FOLDERS.map((folder, idx) => {
                const isSelected = publicFolderId === folder.id;
                return (
                  <div
                    key={folder.id}
                    className={`flex items-center justify-between gap-1.5 px-3 py-2 text-xs border rounded-md transition-colors ${
                      isSelected
                        ? 'bg-rie-espresso text-white border-rie-espresso'
                        : 'bg-canvas hover:bg-surface-subtle border-border-hairline text-ink-primary'
                    }`}
                  >
                    <button
                      onClick={() => setPublicFolderId(isSelected ? null : folder.id)}
                      className="flex-1 text-left font-medium truncate cursor-pointer"
                      title={`Ver Carpeta ${idx + 1} integrada`}
                    >
                      Ver Carpeta {idx + 1}
                    </button>
                    <a
                      href={folder.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`shrink-0 ${isSelected ? 'text-white/90 hover:text-white' : 'text-rie-bark hover:text-rie-espresso'}`}
                      aria-label={`Abrir Carpeta ${idx + 1} en Google Drive`}
                      title="Abrir en Google Drive"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-ink-muted leading-relaxed">
              El catálogo público se actualiza cada vez que se publica el portal. Abre las carpetas para consultar archivos añadidos después de la última publicación.
            </p>
          </div>
        </section>

        {publicFolderId && (
          <section className="bg-surface border border-border-hairline rounded-md overflow-hidden">
            <div className="px-4 py-3 bg-surface-subtle/70 border-b border-border-hairline flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-medium text-rie-espresso">
                <FolderOpen className="w-4 h-4 text-rie-bark" aria-hidden="true" />
                <span>
                  Vista pública integrada —{' '}
                  {DRIVE_ROOT_FOLDERS.findIndex((f) => f.id === publicFolderId) >= 0
                    ? `Carpeta ${DRIVE_ROOT_FOLDERS.findIndex((f) => f.id === publicFolderId) + 1}`
                    : 'Google Drive'}
                </span>
              </div>
              <a
                href={DRIVE_ROOT_FOLDERS.find((f) => f.id === publicFolderId)?.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-rie-bark hover:text-rie-espresso font-medium"
              >
                Abrir en pestaña nueva
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
            <iframe
              key={publicFolderId}
              src={`https://drive.google.com/embeddedfolderview?id=${publicFolderId}#grid`}
              title="Vista pública de carpeta de Google Drive"
              className="w-full h-[560px] bg-white border-0"
              loading="lazy"
            />
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-border-hairline">
        <div className="max-w-3xl">
          <p className="text-xs font-mono text-ink-muted mb-1.5">
            Google Drive · {user?.email ?? 'Galería pública'} · Solo lectura
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-rie-espresso">
            Registros fotográficos y de video
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Selecciona una especie para ver todas sus fotos y videos desde Drive, o haz clic en cualquier archivo para revisar en qué fechas, estación y época fue registrado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => void runScan(accessToken || '')}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-border-hairline bg-surface rounded-md text-rie-espresso hover:bg-surface-subtle disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            Recargar galería
          </button>
          <button
            onClick={() => accessToken ? void handleSignOut() : setNeedsAuth(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-border-hairline bg-surface rounded-md text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            {accessToken ? 'Cerrar sesión' : 'Ver carpetas de Drive'}
          </button>
        </div>
      </section>

      {/* Folder summary cards */}
      {scanResult && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {scanResult.folders.map((folder) => (
            <div
              key={folder.id}
              className="bg-surface border border-border-hairline rounded-md p-4 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-medium text-sm text-rie-espresso truncate" title={folder.name}>
                    {folder.name}
                  </div>
                  {folder.error ? (
                    <p className="text-xs text-threat mt-1 leading-snug">{folder.error}</p>
                  ) : (
                    <p className="text-xs font-mono tabular-nums text-ink-muted mt-1">
                      {folder.fileCount} archivos · {folder.imageCount} fotos · {folder.videoCount} videos
                    </p>
                  )}
                </div>
                <a
                  href={folder.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-rie-bark hover:text-rie-espresso shrink-0 p-1"
                  title={`Abrir "${folder.name}" en Google Drive`}
                  aria-label={`Abrir ${folder.name} en Google Drive`}
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Scanning skeleton */}
      {scanning && (
        <section className="space-y-4">
          <div className="flex items-center gap-2.5 text-sm text-ink-secondary">
            <RefreshCw className="w-4 h-4 animate-spin text-rie-bark" aria-hidden="true" />
            <span>{scanStatus}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 animate-pulse">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <div key={n} className="aspect-[4/3] bg-surface-subtle rounded-md border border-border-hairline" />
            ))}
          </div>
        </section>
      )}

      {/* Fatal scan error */}
      {scanError && !scanning && (
        <section className="bg-surface border border-border-hairline rounded-md p-6 text-center space-y-3">
          <AlertCircle className="w-6 h-6 text-threat mx-auto" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-rie-espresso">
            No se pudieron cargar las carpetas de Drive
          </h2>
          <p className="text-sm text-ink-secondary max-w-lg mx-auto">{scanError}</p>
          <div className="flex justify-center gap-2 pt-1">
            <button
              onClick={() => void runScan(accessToken || '')}
              className="px-4 py-2 text-xs font-medium text-white bg-rie-espresso rounded-md hover:bg-rie-bark cursor-pointer"
            >
              Reintentar
            </button>
            <button
              onClick={() => void handleSignIn()}
              className="px-4 py-2 text-xs font-medium border border-border-hairline rounded-md bg-surface text-ink-primary hover:bg-surface-subtle cursor-pointer"
            >
              Cambiar cuenta de Google
            </button>
          </div>
        </section>
      )}

      {/* Loaded Gallery */}
      {scanResult && !scanning && !scanError && (
        <>
          {/* Truncation notice if huge folders */}
          {scanResult.truncated && (
            <div className="bg-surface border border-border-hairline rounded-md px-4 py-2.5 text-xs text-ink-secondary">
              Se muestran hasta 1.800 archivos multimedia por carpeta para mantener el portal ágil. Usa los enlaces de arriba para explorar todo en Google Drive.
            </div>
          )}

          {/* View Mode & Search Toolbar */}
          <section className="bg-surface border border-border-hairline rounded-md p-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {selectedSpeciesKey ? (
                  <button
                    onClick={() => setSelectedSpeciesKey(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-surface-subtle hover:bg-border-hairline/60 text-rie-espresso rounded-md cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    Todas las especies
                  </button>
                ) : (
                  <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-md" role="group" aria-label="Vista de galería">
                    <button
                      onClick={() => setViewMode('species')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                        viewMode === 'species'
                          ? 'bg-surface text-rie-espresso shadow-sm font-semibold'
                          : 'text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      Por especie ({speciesGroups.length})
                    </button>
                    <button
                      onClick={() => setViewMode('all')}
                      className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                        viewMode === 'all'
                          ? 'bg-surface text-rie-espresso shadow-sm font-semibold'
                          : 'text-ink-secondary hover:text-ink-primary'
                      }`}
                    >
                      Todos los archivos ({allItems.length})
                    </button>
                  </div>
                )}

                <span className="text-xs font-mono tabular-nums text-ink-muted hidden sm:inline">
                  {totalImages} fotos · {totalVideos} videos · {unlinkedCount} sin vincular
                </span>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={viewMode === 'species' && !selectedSpeciesKey ? 'Buscar especie...' : 'Buscar archivo, estación o especie...'}
                  className="w-full pl-9 pr-3 py-1.5 text-sm border border-border-hairline rounded-md bg-canvas text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-rie-bark/30"
                />
              </div>
            </div>

            {/* Extra filters when browsing files */}
            {(viewMode === 'all' || selectedSpeciesKey) && (
              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-border-hairline text-xs">
                <div className="flex items-center gap-1 p-0.5 bg-surface-subtle rounded-md">
                  {(
                    [
                      { key: 'all', label: 'Todo' },
                      { key: 'image', label: 'Fotos' },
                      { key: 'video', label: 'Videos' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      onClick={() => setMediaFilter(opt.key)}
                      className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                        mediaFilter === opt.key ? 'bg-surface text-rie-espresso shadow-sm' : 'text-ink-secondary'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <select
                  value={seasonFilter}
                  onChange={(e) => setSeasonFilter(e.target.value as 'all' | DatasetKey)}
                  aria-label="Filtrar por época"
                  className="px-2.5 py-1.5 border border-border-hairline rounded-md bg-canvas text-ink-primary"
                >
                  <option value="all">Todas las épocas</option>
                  <option value="humeda">Época Húmeda</option>
                  <option value="seca">Época Seca</option>
                  <option value="dosel">Dosel</option>
                </select>

                <select
                  value={stationFilter}
                  onChange={(e) => setStationFilter(e.target.value)}
                  aria-label="Filtrar por estación"
                  className="px-2.5 py-1.5 border border-border-hairline rounded-md bg-canvas text-ink-primary"
                >
                  <option value="all">Todas las estaciones</option>
                  {availableStations.map((st) => (
                    <option key={st} value={st}>
                      Estación {st}
                    </option>
                  ))}
                </select>

                <select
                  value={folderFilter}
                  onChange={(e) => setFolderFilter(e.target.value)}
                  aria-label="Filtrar por carpeta raíz"
                  className="px-2.5 py-1.5 border border-border-hairline rounded-md bg-canvas text-ink-primary"
                >
                  <option value="all">Todas las carpetas</option>
                  {scanResult.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                {!selectedSpeciesKey && (
                  <select
                    value={matchFilter}
                    onChange={(e) => setMatchFilter(e.target.value as 'all' | 'linked' | 'unlinked')}
                    aria-label="Estado de vínculo con CSV"
                    className="px-2.5 py-1.5 border border-border-hairline rounded-md bg-canvas text-ink-primary"
                  >
                    <option value="all">Todos los archivos</option>
                    <option value="linked">Vinculados a especie</option>
                    <option value="unlinked">Sin vincular</option>
                  </select>
                )}

                <span className="ml-auto font-mono tabular-nums text-ink-muted">
                  {filteredItems.length} resultados
                </span>
              </div>
            )}
          </section>

          {/* Species drill-down summary banner */}
          {selectedSpeciesKey && (
            <section className="bg-surface border border-border-hairline rounded-md p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-ink-muted">
                  {speciesLookup.get(selectedSpeciesKey)?.taxonGroup ?? 'Fauna'} ·{' '}
                  {speciesLookup.get(selectedSpeciesKey)?.familia ?? ''}
                </p>
                <h2 className="font-display text-2xl font-semibold text-rie-espresso mt-0.5">
                  {speciesLookup.get(selectedSpeciesKey)?.comun ?? selectedSpeciesKey}{' '}
                  <span className="italic font-normal text-lg text-ink-secondary">
                    ({selectedSpeciesKey.charAt(0) + selectedSpeciesKey.slice(1).toLowerCase()})
                  </span>
                </h2>
              </div>

              {selectedSpeciesSummary && (
                <div className="flex flex-wrap gap-3">
                  {selectedSpeciesSummary.seasons.map((s) => (
                    <div
                      key={s.key}
                      className="px-3.5 py-2 bg-canvas border border-border-hairline rounded-md text-xs"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-ink-primary">
                        <span
                          className="w-2 h-2 rounded-sm shrink-0"
                          style={{ backgroundColor: s.color }}
                          aria-hidden="true"
                        />
                        {s.label} · {s.count} reg.
                      </div>
                      <div className="font-mono text-[11px] text-ink-muted mt-0.5">
                        Est.: {s.stations.join(', ')}
                      </div>
                      <div className="font-mono text-[10px] text-ink-muted mt-0.5">
                        {s.dateRange}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Species Directory View */}
          {viewMode === 'species' && !selectedSpeciesKey && (
            <>
              {speciesGroups.length === 0 ? (
                <div className="bg-surface border border-border-hairline rounded-md p-10 text-center space-y-3">
                  <p className="text-sm text-ink-secondary">
                    {allItems.length === 0
                      ? 'No se encontraron fotografías ni videos en las carpetas de Google Drive vinculadas.'
                      : 'No hubo coincidencias automáticas por especie con el filtro actual. Puedes ver todos los archivos en la pestaña "Todos los archivos".'}
                  </p>
                  {allItems.length > 0 && (
                    <button
                      onClick={() => setViewMode('all')}
                      className="px-4 py-2 text-xs font-medium text-white bg-rie-espresso rounded-md hover:bg-rie-bark cursor-pointer"
                    >
                      Ver los {allItems.length} archivos de Drive
                    </button>
                  )}
                </div>
              ) : (
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {speciesGroups.map((grp) => {
                    const sSummary = getSpeciesSightingSummary(grp.sci);
                    return (
                      <button
                        key={grp.sci}
                        onClick={() => {
                          setSelectedSpeciesKey(grp.sci);
                          setSearchTerm('');
                        }}
                        className="group text-left bg-surface border border-border-hairline hover:border-rie-bark/60 rounded-md overflow-hidden transition-colors flex flex-col cursor-pointer"
                      >
                        <div className="aspect-[4/3] w-full bg-surface-subtle overflow-hidden relative">
                          {grp.cover ? (
                            <DriveThumbnail
                              item={grp.cover}
                              accessToken={accessToken}
                              size={520}
                              onAuthExpired={handleAuthExpired}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-ink-muted">
                              <ImageIcon className="w-8 h-8" aria-hidden="true" />
                            </div>
                          )}
                          <div className="absolute bottom-2 right-2 bg-rie-espresso/85 text-white text-[11px] font-mono tabular-nums px-2 py-0.5 rounded">
                            {grp.images > 0 ? `${grp.images} foto${grp.images === 1 ? '' : 's'}` : ''}
                            {grp.images > 0 && grp.videos > 0 ? ' · ' : ''}
                            {grp.videos > 0 ? `${grp.videos} vid.` : ''}
                          </div>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                          <div>
                            <div className="font-display font-semibold text-base text-rie-espresso leading-tight">
                              {grp.meta?.comun ?? grp.sci}
                            </div>
                            <div className="italic text-xs text-ink-secondary mt-0.5">
                              {grp.sci.charAt(0) + grp.sci.slice(1).toLowerCase()}
                            </div>
                          </div>

                          <div className="pt-2 border-t border-border-hairline flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-ink-muted">
                            {sSummary?.seasons.map((s) => (
                              <span key={s.key} className="inline-flex items-center gap-1">
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{ backgroundColor: s.color }}
                                  aria-hidden="true"
                                />
                                {s.key === 'humeda' ? 'Húmeda' : s.key === 'seca' ? 'Seca' : 'Dosel'}
                              </span>
                            ))}
                            {grp.meta && (
                              <span className="ml-auto tabular-nums">{grp.meta.stationCount} est.</span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </section>
              )}
            </>
          )}

          {/* Flat Media Thumbnail Grid (All files OR selected species) */}
          {(viewMode === 'all' || selectedSpeciesKey) && (
            <>
              {visibleItems.length === 0 ? (
                <div className="bg-surface border border-border-hairline rounded-md p-10 text-center text-sm text-ink-muted">
                  No se encontraron fotos ni videos con los filtros seleccionados.
                </div>
              ) : (
                <>
                  <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                    {visibleItems.map((item) => {
                      const spMeta = item.matchedSpecies ? speciesLookup.get(item.matchedSpecies) : null;
                      const firstRec = item.matchedRecords[0] ?? null;
                      return (
                        <button
                          key={item.id}
                          onClick={() => setActiveItemId(item.id)}
                          className="group text-left bg-surface border border-border-hairline hover:border-rie-bark/60 rounded-md overflow-hidden transition-colors flex flex-col cursor-pointer"
                        >
                          <div className="aspect-[4/3] w-full bg-surface-subtle overflow-hidden relative">
                            <DriveThumbnail
                              item={item}
                              accessToken={accessToken}
                              size={420}
                              onAuthExpired={handleAuthExpired}
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                            <div className="absolute top-2 left-2 bg-rie-espresso/85 text-white text-[10px] font-mono px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                              {item.mediaType === 'video' ? (
                                <>
                                  <Film className="w-3 h-3" aria-hidden="true" />
                                  VIDEO
                                </>
                              ) : (
                                <>
                                  <ImageIcon className="w-3 h-3" aria-hidden="true" />
                                  FOTO
                                </>
                              )}
                            </div>
                          </div>

                          <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                            <div>
                              <div className="font-medium text-xs text-rie-espresso truncate">
                                {spMeta ? spMeta.comun : item.name}
                              </div>
                              {spMeta && (
                                <div className="italic text-[11px] text-ink-secondary truncate">
                                  {spMeta.cientifico.charAt(0) + spMeta.cientifico.slice(1).toLowerCase()}
                                </div>
                              )}
                            </div>

                            <div className="pt-1.5 border-t border-border-hairline/70 flex items-center justify-between gap-1 text-[10px] font-mono text-ink-muted">
                              <span className="truncate">
                                {item.inferredStation ? item.inferredStation : item.rootFolderName}
                                {item.inferredSeason
                                  ? ` · ${item.inferredSeason === 'humeda' ? 'Húmeda' : item.inferredSeason === 'seca' ? 'Seca' : 'Dosel'}`
                                  : ''}
                              </span>
                              {firstRec?.fecha && firstRec.timestampReliable && (
                                <span className="shrink-0 tabular-nums">
                                  {formatDateOnlyEs(firstRec.fecha)}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </section>

                  {filteredItems.length > visibleCount && (
                    <div className="flex justify-center pt-2">
                      <button
                        onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        className="px-5 py-2 text-xs font-medium bg-surface border border-border-hairline hover:bg-surface-subtle text-rie-espresso rounded-md cursor-pointer"
                      >
                        Mostrar más ({filteredItems.length - visibleCount} restantes)
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}

      {/* Rich Lightbox / Detail Modal */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Detalle de ${activeItem.name}`}
          onClick={() => setActiveItemId(null)}
        >
          <div
            className="bg-surface border border-border-hairline rounded-md w-full max-w-6xl max-h-[92vh] overflow-hidden flex flex-col lg:flex-row"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Media Stage */}
            <div className="lg:w-[62%] bg-[#19120B] relative flex items-center justify-center min-h-[280px] sm:min-h-[420px] lg:min-h-[540px]">
              {activeItem.mediaType === 'video' ? (
                <iframe
                  src={activeItem.previewEmbedUrl}
                  title={activeItem.name}
                  allow="autoplay; fullscreen; encrypted-media" allowFullScreen
                  className="w-full h-full min-h-[320px] lg:min-h-[540px] border-0"
                />
              ) : (
                <DriveThumbnail
                  item={activeItem}
                  accessToken={accessToken}
                  size={1600}
                  allowFullBlobFallback
                  onAuthExpired={handleAuthExpired}
                  className="max-w-full max-h-[70vh] lg:max-h-[88vh] object-contain"
                />
              )}

              {/* Prev / Next arrows */}
              {activeIndex > 0 && (
                <button
                  onClick={() => setActiveItemId(filteredItems[activeIndex - 1].id)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Anterior archivo"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}
              {activeIndex < filteredItems.length - 1 && (
                <button
                  onClick={() => setActiveItemId(filteredItems[activeIndex + 1].id)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Siguiente archivo"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}

              <div className="absolute bottom-3 left-3 bg-black/60 text-white/90 text-[11px] font-mono tabular-nums px-2.5 py-1 rounded">
                {activeIndex + 1} / {filteredItems.length}
              </div>
            </div>

            {/* Right Sighting Metadata Panel */}
            <div className="lg:w-[38%] flex flex-col max-h-[50vh] lg:max-h-[92vh] bg-surface">
              <div className="px-5 py-4 border-b border-border-hairline flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono text-rie-bark">
                    {matchTypeLabel(activeItem.matchType)}
                  </div>
                  <h3 className="font-display text-lg font-semibold text-rie-espresso mt-0.5 truncate">
                    {activeItem.matchedSpecies
                      ? speciesLookup.get(activeItem.matchedSpecies)?.comun ?? activeItem.matchedSpecies
                      : activeItem.name}
                  </h3>
                  {activeItem.matchedSpecies && (
                    <p className="italic text-xs text-ink-secondary">
                      {activeItem.matchedSpecies.charAt(0) + activeItem.matchedSpecies.slice(1).toLowerCase()}
                      {' · '}
                      {speciesLookup.get(activeItem.matchedSpecies)?.taxonGroup ?? ''}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setActiveItemId(null)}
                  className="p-1.5 text-ink-muted hover:text-ink-primary rounded-md hover:bg-surface-subtle shrink-0 cursor-pointer"
                  aria-label="Cerrar detalle"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 text-xs">
                {/* Exact matched records */}
                {activeItem.matchedRecords.length > 0 &&
                  (activeItem.matchType === 'exact_file_station' || activeItem.matchType === 'exact_file') && (
                    <div className="space-y-2.5">
                      <div className="font-semibold text-rie-espresso flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-rie-bark" aria-hidden="true" />
                        Registro exacto en la base de datos
                      </div>
                      {activeItem.matchedRecords.slice(0, 6).map((rec) => (
                        <div
                          key={rec.id}
                          className="p-3 bg-canvas border border-border-hairline rounded-md space-y-1 font-mono tabular-nums"
                        >
                          <div className="flex items-center justify-between gap-2 font-sans font-medium text-ink-primary">
                            <span>{SEASON_LABELS[rec.dataset]}</span>
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] text-white"
                              style={{ backgroundColor: SEASON_COLORS[rec.dataset] }}
                            >
                              {rec.estacion}
                            </span>
                          </div>
                          <div className="text-ink-secondary">
                            Fecha: {formatDateTimeEs(rec.fecha, rec.fechaRaw)}
                          </div>
                          <div className="text-ink-muted">
                            Ambiente: {rec.habitat} · Individuos: {rec.individuos}
                          </div>
                          {rec.lat !== 0 && rec.lon !== 0 && (
                            <div className="text-ink-muted text-[11px]">
                              {rec.lat.toFixed(6)}, {rec.lon.toFixed(6)}
                            </div>
                          )}
                          {rec.observaciones && (
                            <div className="text-ink-secondary font-sans pt-1">
                              Obs.: {rec.observaciones}
                            </div>
                          )}
                          {!rec.timestampReliable && (
                            <div className="text-rie-amber font-sans text-[11px] pt-1">
                              Marca horaria no confiable (fecha de copia o reloj desfasado).
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                {/* Season & station distribution for this species */}
                {activeItemSpeciesSummary && (
                  <div className="space-y-2.5">
                    <div className="font-semibold text-rie-espresso flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-rie-bark" aria-hidden="true" />
                      Presencia registrada de esta especie ({activeItemSpeciesSummary.total} reg.)
                    </div>
                    <div className="space-y-2">
                      {activeItemSpeciesSummary.seasons.map((s) => (
                        <div
                          key={s.key}
                          className="p-3 bg-canvas border border-border-hairline rounded-md space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-ink-primary flex items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-sm"
                                style={{ backgroundColor: s.color }}
                                aria-hidden="true"
                              />
                              {s.label}
                            </span>
                            <span className="font-mono tabular-nums text-ink-secondary">
                              {s.count} reg.
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-ink-muted flex items-start gap-1">
                            <MapPin className="w-3 h-3 shrink-0 mt-0.5" aria-hidden="true" />
                            <span>Estaciones: {s.stations.join(', ')}</span>
                          </div>
                          <div className="text-[11px] font-mono text-ink-muted">
                            Fechas: {s.dateRange}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* File metadata from Google Drive */}
                <div className="space-y-1.5 pt-3 border-t border-border-hairline font-mono text-[11px] text-ink-muted">
                  <div className="font-sans font-semibold text-xs text-rie-espresso mb-1">
                    Detalles del archivo en Drive
                  </div>
                  <div className="break-all">
                    <span className="text-ink-secondary">Archivo:</span> {activeItem.name}
                  </div>
                  <div className="break-words">
                    <span className="text-ink-secondary">Ruta:</span> {activeItem.folderPath.join(' / ')}
                  </div>
                  <div>
                    <span className="text-ink-secondary">Tamaño:</span> {formatFileSize(activeItem.sizeBytes)}
                  </div>
                  {activeItem.inferredStation && (
                    <div>
                      <span className="text-ink-secondary">Estación detectada:</span> {activeItem.inferredStation}
                    </div>
                  )}
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-border-hairline bg-canvas/60 flex items-center justify-between gap-2">
                <a
                  href={activeItem.webViewLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-rie-espresso hover:bg-rie-bark rounded-md transition-colors"
                >
                  Abrir en Google Drive
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <button
                  onClick={() => setActiveItemId(null)}
                  className="px-3.5 py-2 text-xs font-medium border border-border-hairline bg-surface rounded-md text-ink-secondary hover:text-ink-primary cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
