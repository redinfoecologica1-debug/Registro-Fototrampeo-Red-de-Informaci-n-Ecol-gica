import type {
  CameraRecord,
  DatasetKey,
  DriveFolderInfo,
  DriveMediaItem,
  DriveScanResult,
  MediaMatchType,
  SpeciesSummary,
} from '../types/wildlife';

export const DRIVE_ROOT_FOLDERS = [
  {
    id: '1c2G3ZDaQC4O3IpMoq9SnXyNOPnNynxOU',
    fallbackLabel: 'Carpeta Drive 1',
    url: 'https://drive.google.com/drive/folders/1c2G3ZDaQC4O3IpMoq9SnXyNOPnNynxOU?usp=drive_link',
  },
  {
    id: '1nfjqAbZgcWhgA8EMcDE7btP5cAOjVOC3',
    fallbackLabel: 'Carpeta Drive 2',
    url: 'https://drive.google.com/drive/folders/1nfjqAbZgcWhgA8EMcDE7btP5cAOjVOC3?usp=drive_link',
  },
  {
    id: '1eK3IRg6ujT-DT0K8kPXpjSQqli1U9T7k',
    fallbackLabel: 'Carpeta Drive 3',
    url: 'https://drive.google.com/drive/folders/1eK3IRg6ujT-DT0K8kPXpjSQqli1U9T7k?usp=sharing',
  },
];

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const SHORTCUT_MIME = 'application/vnd.google-apps.shortcut';
const MAX_ITEMS_PER_FOLDER = 1800;
const MAX_DEPTH = 6;

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i;
const VIDEO_EXT_RE = /\.(mp4|avi|mov|mkv|webm|m4v|3gp|wmv)$/i;

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  createdTime?: string;
  modifiedTime?: string;
  shortcutDetails?: { targetId?: string; targetMimeType?: string };
}

export class DriveAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBaseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim().toUpperCase();
}

function isImageFile(file: RawDriveFile): boolean {
  return file.mimeType.startsWith('image/') || IMAGE_EXT_RE.test(file.name);
}

function isVideoFile(file: RawDriveFile): boolean {
  return file.mimeType.startsWith('video/') || VIDEO_EXT_RE.test(file.name);
}

function inferSeasonFromPath(pathParts: string[], fileName: string): DatasetKey | null {
  const joined = normalizeText([...pathParts, fileName].join(' '));
  if (/\bdosel\b|\bbot\s*5\b|\bt1\s*dosel\b/.test(joined)) return 'dosel';
  if (/\bhumed[ao]?\b|\bepoca\s*h\b/.test(joined)) return 'humeda';
  if (/\bsec[ao]?\b|\bepoca\s*s\b/.test(joined)) return 'seca';
  return null;
}

function inferStationFromPath(pathParts: string[], fileName: string, knownStations: Set<string>): string | null {
  // Prefer matching station tokens from deepest folder upward, then filename
  const candidates = [...pathParts].reverse().concat([fileName]);
  for (const part of candidates) {
    const cleaned = part.toUpperCase().replace(/(CHA|CHI|RIO|BOT)\s+(?=\d)/g, '$1').replace(/[^A-Z0-9]+/g, ' ');
    const tokens = cleaned.split(/\s+/).filter(Boolean);
    for (const tok of tokens) {
      if (knownStations.has(tok)) return tok;
    }
    // Check compact patterns like CHA10 or CHI7 embedded in a token
    for (const st of knownStations) {
      const re = new RegExp(`(^|[^A-Z])${st}([^0-9]|$)`);
      if (re.test(cleaned)) return st;
    }
  }
  return null;
}

function buildSpeciesMatchers(speciesCatalog: SpeciesSummary[]) {
  const matchers: { sci: string; tokens: string[] }[] = [];
  for (const sp of speciesCatalog) {
    const tokens = new Set<string>();
    const sciNorm = normalizeText(sp.cientifico).replace(/\./g, '');
    if (sciNorm.length >= 4) tokens.add(sciNorm);

    // Genus + epithet without "sp."
    const parts = sciNorm.split(' ').filter((p) => p && p !== 'sp');
    if (parts.length >= 2) {
      tokens.add(`${parts[0]} ${parts[1]}`);
      tokens.add(parts[1]); // specific epithet alone only if long enough
    }

    // Split common name aliases by "/" or "("
    const rawCommon = sp.comun
      .replace(/\(.*?\)/g, ' ')
      .split('/')
      .map((s) => normalizeText(s))
      .filter((s) => s.length >= 4);
    rawCommon.forEach((c) => tokens.add(c));

    // Include historical/disputed synonym aliases for merged taxa
    if (sp.cientifico === 'SYLVILAGUS SP.') {
      tokens.add('sylvilagus brasiliensis');
      tokens.add('sylvilagus');
    }
    if (sp.cientifico === 'DASYPROCTA VARIEGATA') {
      tokens.add('dasyprocta azarae');
      tokens.add('jochi colorado');
      tokens.add('jochi calucha');
    }

    // Avoid overly generic short tokens colliding with unrelated folder words
    const filtered = [...tokens].filter((t) => {
      if (t.length < 4) return false;
      if (t === 'mono' || t === 'gato' || t === 'pava' || t === 'roedor' || t === 'orden') return false;
      return true;
    });

    matchers.push({ sci: sp.cientifico, tokens: filtered });
  }
  // Prefer longer, more specific phrases first
  return matchers.sort((a, b) => {
    const maxA = Math.max(...a.tokens.map((t) => t.length), 0);
    const maxB = Math.max(...b.tokens.map((t) => t.length), 0);
    return maxB - maxA;
  });
}

function matchSpeciesFromText(
  haystackRaw: string,
  matchers: { sci: string; tokens: string[] }[]
): string | null {
  const hay = ` ${normalizeText(haystackRaw).replace(/\./g, '')} `;
  let bestSci: string | null = null;
  let bestLen = 0;

  for (const m of matchers) {
    for (const tok of m.tokens) {
      if (tok.length <= bestLen) continue;
      // Word-boundary match so "paca" doesn't match "capacidad"
      const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`);
      if (re.test(hay)) {
        bestLen = tok.length;
        bestSci = m.sci;
      }
    }
  }
  return bestSci;
}

async function fetchDriveJson<T>(url: string, accessToken: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    throw new DriveAuthError('Tu sesión de Google expiró. Vuelve a iniciar sesión para acceder a Drive.', 401);
  }
  if (res.status === 403) {
    throw new DriveAuthError(
      'No tienes permisos para leer esta carpeta de Google Drive con la cuenta seleccionada.',
      403
    );
  }
  if (res.status === 404) {
    throw new DriveAuthError('No se encontró la carpeta o no está compartida con esta cuenta.', 404);
  }
  if (!res.ok) {
    throw new DriveAuthError(`Error al consultar Google Drive (${res.status}).`, res.status);
  }
  return (await res.json()) as T;
}

async function listFolderChildren(folderId: string, accessToken: string): Promise<RawDriveFile[]> {
  const all: RawDriveFile[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false`,
      fields:
        'nextPageToken,files(id,name,mimeType,size,thumbnailLink,webViewLink,createdTime,modifiedTime,shortcutDetails)',
      pageSize: '200',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const data = await fetchDriveJson<{ files?: RawDriveFile[]; nextPageToken?: string }>(
      `${DRIVE_API_BASE}?${params.toString()}`,
      accessToken
    );
    if (data.files) all.push(...data.files);
    pageToken = data.nextPageToken;
  } while (pageToken && all.length < MAX_ITEMS_PER_FOLDER);

  return all;
}

export async function scanDriveFolders(
  accessToken: string,
  records: CameraRecord[],
  speciesCatalog: SpeciesSummary[],
  onProgress?: (status: string) => void
): Promise<DriveScanResult> {
  const catalog: Record<string, [string,string,string][]> | null = accessToken ? null : await fetch(import.meta.env.BASE_URL + 'galeria.json', {cache:'no-cache'}).then(r => { if (!r.ok) throw Error('Catálogo no disponible'); return r.json(); });
  const labels = ['Época seca', 'Época húmeda', 'Dosel BOT5'];
  // Build fast lookup indices from CSV records
  const knownStations = new Set<string>();
  const byFileName = new Map<string, CameraRecord[]>();
  const byBaseName = new Map<string, CameraRecord[]>();

  for (const r of records) {
    if (r.estacion) knownStations.add(r.estacion.toUpperCase());
    if (r.archivo) {
      const fKey = r.archivo.trim().toUpperCase();
      const fl = byFileName.get(fKey) ?? [];
      fl.push(r);
      byFileName.set(fKey, fl);

      const bKey = getBaseName(r.archivo);
      const bl = byBaseName.get(bKey) ?? [];
      bl.push(r);
      byBaseName.set(bKey, bl);
    }
  }

  const speciesMatchers = buildSpeciesMatchers(speciesCatalog);

  const folders: DriveFolderInfo[] = [];
  const items: DriveMediaItem[] = [];
  let truncated = false;

  for (const root of DRIVE_ROOT_FOLDERS) {
    onProgress?.(`Explorando carpeta ${root.fallbackLabel}...`);
    let rootName = root.fallbackLabel;

    try {
      const meta = catalog ? {name:labels[DRIVE_ROOT_FOLDERS.indexOf(root)]} : await fetchDriveJson<{ id: string; name: string }>(
        `${DRIVE_API_BASE}/${root.id}?fields=id,name&supportsAllDrives=true`,
        accessToken
      );
      if (meta?.name) rootName = meta.name;
    } catch (err) {
      if (err instanceof DriveAuthError && err.status === 401) throw err;
      folders.push({
        id: root.id,
        name: rootName,
        url: root.url,
        fileCount: 0,
        imageCount: 0,
        videoCount: 0,
        error: err instanceof Error ? err.message : 'No se pudo acceder a la carpeta.',
      });
      continue;
    }

    onProgress?.(`Leyendo archivos de "${rootName}"...`);

    let folderFiles = 0;
    let folderImages = 0;
    let folderVideos = 0;

    // BFS recursive walk with depth and item caps
    const queue: { id: string; path: string[]; depth: number }[] = [
      { id: root.id, path: [rootName], depth: 0 },
    ];
    const visited = new Set<string>([root.id]);

    try {
      while (queue.length > 0 && folderFiles < MAX_ITEMS_PER_FOLDER) {
        const current = queue.shift()!;
        const children: RawDriveFile[] = catalog ? (catalog[current.id] || []).map(([id,name,kind])=>({id,name,mimeType:kind === 'folder' ? FOLDER_MIME : kind + '/unknown', thumbnailLink:'https://lh3.googleusercontent.com/d/'+id+'=s600'})) : await listFolderChildren(current.id, accessToken);

        for (const file of children) {
          if (file.mimeType === FOLDER_MIME) {
            if (current.depth < MAX_DEPTH && !visited.has(file.id)) {
              visited.add(file.id);
              queue.push({ id: file.id, path: [...current.path, file.name], depth: current.depth + 1 });
            }
            continue;
          }

          if (file.mimeType === SHORTCUT_MIME && file.shortcutDetails?.targetMimeType === FOLDER_MIME && file.shortcutDetails.targetId) {
            const tId = file.shortcutDetails.targetId;
            if (current.depth < MAX_DEPTH && !visited.has(tId)) {
              visited.add(tId);
              queue.push({ id: tId, path: [...current.path, file.name], depth: current.depth + 1 });
            }
            continue;
          }

          const image = isImageFile(file);
          const video = isVideoFile(file);
          if (!image && !video) continue;

          if (folderFiles >= MAX_ITEMS_PER_FOLDER) {
            truncated = true;
            break;
          }

          folderFiles += 1;
          if (image) folderImages += 1;
          else folderVideos += 1;

          const inferredSeason = inferSeasonFromPath(current.path, file.name);
          const inferredStation = inferStationFromPath(current.path, file.name, knownStations);
          const baseName = getBaseName(file.name);
          const upperName = file.name.trim().toUpperCase();

          // Smart matching against CSV records
          let matchType: MediaMatchType = 'unmatched';
          let matchedRecords: CameraRecord[] = [];
          let matchedSpecies: string | null = null;

          // Priority 1: Exact filename (or base name) + station / season disambiguation
          const original = baseName.match(/(?:^|_)((?:IMG_|IMAG|PICT|DSCF)\d+)(?:_[A-F0-9]{8,})?$/)?.[1];
          const fileCandidates = (byFileName.get(upperName) ?? byBaseName.get(baseName) ?? (original && inferredStation ? byBaseName.get(original) : null) ?? []).filter(r=>(!inferredSeason || r.dataset===inferredSeason) && (!inferredStation || r.estacion===inferredStation));
          if (fileCandidates.length > 0) {
            let narrowed = fileCandidates;
            if (inferredSeason) {
              const bySeason = narrowed.filter((r) => r.dataset === inferredSeason);
              if (bySeason.length > 0) narrowed = bySeason;
            }
            if (inferredStation) {
              const byStation = narrowed.filter((r) => r.estacion === inferredStation);
              if (byStation.length > 0) {
                narrowed = byStation;
                matchType = 'exact_file_station';
              }
            }
            // If still multiple records, check species hint from folder path
            if (narrowed.length > 1) {
              const pathSp = matchSpeciesFromText(current.path.join(' '), speciesMatchers);
              if (pathSp) {
                const bySp = narrowed.filter((r) => r.cientifico === pathSp);
                if (bySp.length > 0) narrowed = bySp;
              }
            }

            // Pick fauna records first if present
            const withFauna = narrowed.filter((r) => r.cientifico);
            if (withFauna.length > 0) {
              matchedRecords = withFauna;
              matchedSpecies = withFauna[0].cientifico;
              if (matchType === 'unmatched') {
                matchType = inferredStation && withFauna.some((r) => r.estacion === inferredStation)
                  ? 'exact_file_station'
                  : 'exact_file';
              }
            } else {
              // Empty / setup / pending video found in CSV
              matchedRecords = narrowed;
              if (matchType === 'unmatched') matchType = 'exact_file';
            }
          }

          // Priority 2: Match species name directly from folder path or filename
          if (!matchedSpecies) {
            const spFromFile = matchSpeciesFromText(file.name.replace(/\.[^.]+$/, ''), speciesMatchers);
            const spFromFolders = matchSpeciesFromText(
              [...current.path].reverse().join(' '),
              speciesMatchers
            );
            const detected = spFromFile || spFromFolders;
            if (detected) {
              matchedSpecies = detected;
              matchType = 'species_name';
              // Attach CSV sightings filtered by season/station if present, otherwise all sightings for that species
              let spRecs = records.filter((r) => r.cientifico === detected);
              if (inferredSeason) {
                const byS = spRecs.filter((r) => r.dataset === inferredSeason);
                if (byS.length > 0) spRecs = byS;
              }
              if (inferredStation) {
                const bySt = spRecs.filter((r) => r.estacion === inferredStation);
                if (bySt.length > 0) spRecs = bySt;
              }
              matchedRecords = spRecs;
            }
          }

          // Priority 3: Station inferred without species
          if (matchType === 'unmatched' && inferredStation) {
            matchType = 'station_only';
          }

          items.push({
            id: file.id,
            name: file.name,
            baseName,
            mimeType: file.mimeType,
            mediaType: image ? 'image' : 'video',
            sizeBytes: file.size ? Number(file.size) : null,
            thumbnailLink: file.thumbnailLink ?? null,
            webViewLink:
              file.webViewLink || `https://drive.google.com/file/d/${file.id}/view`,
            previewEmbedUrl: `https://drive.google.com/file/d/${file.id}/preview`,
            createdTime: file.createdTime ?? null,
            modifiedTime: file.modifiedTime ?? null,
            rootFolderId: root.id,
            rootFolderName: rootName,
            folderPath: current.path,
            inferredSeason: inferredSeason ?? matchedRecords[0]?.dataset ?? null,
            inferredStation: inferredStation ?? matchedRecords[0]?.estacion ?? null,
            matchType,
            matchedSpecies,
            matchedRecords,
          });
        }
      }

      folders.push({
        id: root.id,
        name: rootName,
        url: root.url,
        fileCount: folderFiles,
        imageCount: folderImages,
        videoCount: folderVideos,
      });
    } catch (err) {
      if (err instanceof DriveAuthError && err.status === 401) throw err;
      folders.push({
        id: root.id,
        name: rootName,
        url: root.url,
        fileCount: folderFiles,
        imageCount: folderImages,
        videoCount: folderVideos,
        error: err instanceof Error ? err.message : 'Error al recorrer subcarpetas.',
      });
    }
  }

  return { folders, items, truncated };
}

// In-memory blob URL cache for authenticated image previews
const blobUrlCache = new Map<string, string>();

export async function fetchDriveImageBlobUrl(fileId: string, accessToken: string): Promise<string | null> {
  const existing = blobUrlCache.get(fileId);
  if (existing) return existing;

  const res = await fetch(`${DRIVE_API_BASE}/${fileId}?alt=media&supportsAllDrives=true`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    throw new DriveAuthError('Tu sesión de Google expiró.', 401);
  }
  if (!res.ok) return null;
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  blobUrlCache.set(fileId, objUrl);
  return objUrl;
}

export function clearDriveBlobCache(): void {
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
}

export function enlargeDriveThumbnail(thumbnailLink: string | null, size = 600): string | null {
  if (!thumbnailLink) return null;
  if (/=s\d+/.test(thumbnailLink)) {
    return thumbnailLink.replace(/=s\d+/, `=s${size}`);
  }
  return thumbnailLink;
}

export function formatFileSize(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace('.', ',')} GB`;
}
