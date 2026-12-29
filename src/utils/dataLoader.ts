import type {
  CameraRecord,
  CampaignSummary,
  DatasetKey,
  HabitatGroup,
  KmlBoundary,
  LoadedPortalData,
  RevisionSpan,
  SpeciesSummary,
  StationSummary,
  TaxonGroup,
  ThreatType,
} from '../types/wildlife';

const DATASET_URLS: Record<DatasetKey, string> = {
  humeda: '/assets/aistudio/EPOCA_HUMEDA_COMPLETA_fed18d62.csv',
  seca: '/assets/aistudio/EPOCA_SECA_COMPLETA_6e78f003.csv',
  dosel: '/assets/aistudio/DOSELBOT5_8906b363.csv',
};

const KML_URL = '/assets/aistudio/limite_jardin_botanico_2159e0a7.kml';

export const LOGOS = {
  rie: '/assets/aistudio/Logo_RIE_792cbe3a.png',
  jardinBotanico: '/assets/aistudio/393161056_364179246003661_1180816048476250922_n_69e0a22a.jpg',
};

export const DATASET_META: Record<
  DatasetKey,
  { label: string; shortLabel: string; stratum: 'Sotobosque' | 'Dosel'; color: string }
> = {
  humeda: {
    label: 'Época Húmeda (11 est.)',
    shortLabel: 'Época Húmeda',
    stratum: 'Sotobosque',
    color: '#1B5E42', // Jardín Botánico deep forest green
  },
  seca: {
    label: 'Época Seca (13 est.)',
    shortLabel: 'Época Seca',
    stratum: 'Sotobosque',
    color: '#B8731E', // RIE golden ochre amber
  },
  dosel: {
    label: 'Trampa Dosel (BOT5)',
    shortLabel: 'Dosel',
    stratum: 'Dosel',
    color: '#2E5A68', // Slate forest teal for crisp contrast
  },
};

// Explicit taxonomic overrides for species with missing clase or higher-rank labels in the CSVs
const TAXON_FALLBACKS: Record<
  string,
  { taxonGroup: TaxonGroup; orden: string; familia: string; genero: string; note?: string }
> = {
  'ARAMIDES CAJANEUS': {
    taxonGroup: 'Aves',
    orden: 'Gruiformes',
    familia: 'Rallidae',
    genero: 'Aramides',
  },
  'ORTALIS GUTTATA': {
    taxonGroup: 'Aves',
    orden: 'Galliformes',
    familia: 'Cracidae',
    genero: 'Ortalis',
  },
  'TROCHILIDAE': {
    taxonGroup: 'Aves',
    orden: 'Apodiformes',
    familia: 'Trochilidae',
    genero: 'Sin asignar',
    note: 'Identificado a nivel de familia',
  },
  'CHELONOIDIS CARBONARIA': {
    taxonGroup: 'Reptiles',
    orden: 'Testudines',
    familia: 'Testudinidae',
    genero: 'Chelonoidis',
  },
  'SALVATOR MERIANAE': {
    taxonGroup: 'Reptiles',
    orden: 'Squamata',
    familia: 'Teiidae',
    genero: 'Salvator',
  },
  'SUBULO GOUAZOUBIRA': {
    taxonGroup: 'Mamíferos',
    orden: 'Artiodactyla',
    familia: 'Cervidae',
    genero: 'Subulo',
  },
  'PHILANDER CANUS': {
    taxonGroup: 'Mamíferos',
    orden: 'Didelphimorphia',
    familia: 'Didelphidae',
    genero: 'Philander',
  },
  'RODENTIA': {
    taxonGroup: 'Mamíferos',
    orden: 'Rodentia',
    familia: 'Sin asignar',
    genero: 'Sin asignar',
    note: 'Identificado a nivel de orden',
  },
};

const CANONICAL_COMMON_NAMES: Record<string, string> = {
  'SAPAJUS CAY': 'Mono capuchino / Martín',
  'ALOUATTA CARAYA': 'Manechi negro y dorado',
  'AOTUS AZARAE': 'Mono nocturno',
  'ARAMIDES CAJANEUS': 'Chiricote',
  'CANIS LUPUS': 'Perro doméstico',
  'CERDOCYON THOUS': 'Zorro patas negras',
  'CHELONOIDIS CARBONARIA': 'Tortuga patas rojas',
  'CUNICULUS PACA': 'Jochi pintado',
  'DASYPROCTA VARIEGATA': 'Jochi calucha / colorado',
  'DASYPUS NOVEMCINCTUS': 'Tatú',
  'DIDELPHIS MARSUPIALIS': 'Carachupa',
  'DICOTYLES TAJACU': 'Taitetú',
  'EIRA BARBARA': 'Melero',
  'FELIS CATUS': 'Gato doméstico',
  'HOMO SAPIENS': 'Humano',
  'LEOPARDUS GEOFFROYI': 'Gato de monte',
  'LEPTOTILA VERREAUXI': 'Cuquisa',
  'MARMOSA SP.': 'Marmosa',
  'MICO MELANURUS': 'Mono leoncito',
  'NASUA NASUA': 'Tejón',
  'ORTALIS GUTTATA': 'Pava',
  'PHILANDER CANUS': 'Carachupa cuatro ojos',
  'PIAYA CAYANA': 'Cocinero',
  'PROCYON CANCRIVORUS': 'Osito lavador',
  'RODENTIA': 'Roedor (orden)',
  'SALVATOR MERIANAE': 'Peni',
  'SCIURUS SPADICEUS': 'Ardilla colorada',
  'SETOPAGIS PARVULA': 'Atajacaminos chico',
  'SUBULO GOUAZOUBIRA': 'Urina',
  'SYLVILAGUS SP.': 'Tapití',
  'TAMANDUA TETRADACTYLA': 'Tamandua',
  'TROCHILIDAE': 'Colibrí (familia)',
  'TURDUS AMAUROCHALINUS': 'Jichi taruma',
};

function parseCsvRows(rawText: string): Record<string, string>[] {
  const text = rawText.replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ';' && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };

  const headers = splitLine(lines[0]).map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = (values[idx] ?? '').trim();
    });
    return obj;
  });
}

function parseLocaleNumber(val: string): number | null {
  if (!val) return null;
  const cleaned = val.replace(/^'+/, '').replace(/\s+/g, '').replace(',', '.');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function normalizeCoords(rawLat: string, rawLon: string): { lat: number; lon: number; corrected: boolean } {
  let lat = parseLocaleNumber(rawLat) ?? 0;
  let lon = parseLocaleNumber(rawLon) ?? 0;
  let corrected = false;
  // Detect swapped coordinates (e.g. humeda CHA2: lat ~ -63.06, lon ~ -17.78)
  if (Math.abs(lat) > 40 && Math.abs(lon) < 40) {
    const tmp = lat;
    lat = lon;
    lon = tmp;
    corrected = true;
  }
  return { lat, lon, corrected };
}

function normalizeScientificName(raw: string): string {
  const cleaned = (raw || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!cleaned) return '';
  const normalized = cleaned.replace(/\s+SP$/, ' SP.');
  // Consolidate disputed Sylvilagus brasiliensis record into Sylvilagus sp.
  if (normalized === 'SYLVILAGUS BRASILIENSIS') return 'SYLVILAGUS SP.';
  // Unify Jochi colorado / Jochi calucha under Dasyprocta variegata
  if (normalized === 'DASYPROCTA AZARAE') return 'DASYPROCTA VARIEGATA';
  return normalized;
}

function resolveHabitat(dataset: DatasetKey, estacion: string): HabitatGroup {
  if (dataset === 'dosel' || estacion.startsWith('BOT')) return 'Dosel';
  if (estacion.startsWith('CHA')) return 'Chaqueño';
  if (estacion.startsWith('RIO')) return 'Río';
  return 'Chiquitano';
}

function parseDateTime(val: string): Date | null {
  if (!val) return null;
  let m = val.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (m) {
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  }
  m = val.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (m) {
    return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0));
  }
  return null;
}

function parseIsoDateOnly(val: string): Date | null {
  const m = val.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3], 12, 0, 0);
}

function extractRevisionLabel(dataset: DatasetKey, ruta: string): string {
  if (dataset === 'dosel') return 'Revisión única';
  const normalized = ruta.replace(/\//g, '\\');
  const parts = normalized.split('\\').map((p) => p.trim()).filter(Boolean);

  // Check explicit revision folder tokens
  for (const p of parts) {
    if (/primera\s*revisi|1ra\s*revisi|^1pr\b/i.test(p)) return 'Primera revisión';
    if (/segunda\s*revisi|2da\s*revisi|^2pr\b/i.test(p)) return 'Segunda revisión';
    if (/tercera\s*revisi|3ra\s*revisi|^3pr\b/i.test(p)) return 'Tercera revisión';
    if (/cuarta\s*revisi|4ta\s*revisi|^4pr\b/i.test(p)) return 'Cuarta revisión';
    if (/quinta\s*revisi|5ta\s*revisi/i.test(p)) return 'Quinta revisión';
    if (/ultima\s*revisi|última\s*revisi/i.test(p)) return 'Última revisión';
    if (/^revisi[oó]n\s*\d+/i.test(p)) return p;
    if (/^p[1-4]\b/i.test(p)) return `Periodo ${p.toUpperCase()}`;
  }

  // Fallback to parent directory excluding filename and generic 100MEDIA
  const meaningful = parts.filter((p) => !/\.(avi|mp4|mov|jpg|jpeg)$/i.test(p) && !/^\d+media$/i.test(p));
  if (meaningful.length >= 2) {
    return meaningful[meaningful.length - 1];
  }
  return 'Revisión única';
}

function titleCaseCommon(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (s === s.toUpperCase()) {
    const low = s.toLowerCase();
    return low.charAt(0).toUpperCase() + low.slice(1);
  }
  return s;
}

function resolveTaxonGroup(clase: string, cientifico: string): TaxonGroup | null {
  if (!cientifico) return null;
  const c = clase.toLowerCase();
  if (c === 'mammalia') return 'Mamíferos';
  if (c === 'aves') return 'Aves';
  if (c === 'squamata' || c === 'reptilia' || c === 'testudines') return 'Reptiles';
  return TAXON_FALLBACKS[cientifico]?.taxonGroup ?? 'Mamíferos';
}

function resolveThreatType(cientifico: string, comun: string): ThreatType | null {
  const sci = cientifico.toUpperCase();
  const com = comun.toUpperCase();
  if (sci === 'HOMO SAPIENS' || com.includes('HUMANO')) return 'human';
  if (sci === 'CANIS LUPUS' || sci.includes('CANIS FAMILIARIS') || com.includes('PERRO')) return 'dog';
  if (sci.includes('FELIS CATUS') || com.includes('GATO DOM')) return 'cat';
  return null;
}

function formatDateShort(d: Date | null): string {
  if (!d) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function parseKml(xmlText: string): KmlBoundary {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  const coordText = doc.getElementsByTagName('coordinates')[0]?.textContent?.trim() ?? '';
  const coordinates: [number, number][] = coordText
    .split(/\s+/)
    .map((pair) => {
      const [lonStr, latStr] = pair.split(',');
      const lon = Number(lonStr);
      const lat = Number(latStr);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      return [lat, lon] as [number, number];
    })
    .filter((p): p is [number, number] => p !== null);

  const descRaw = doc.getElementsByTagName('description')[0]?.textContent ?? '';
  const areaMatch = descRaw.match(/area_ha<\/th><td>([\d.]+)<\/td>/i);
  const crsMatch = descRaw.match(/crs_origen<\/th><td>([^<]+)<\/td>/i);
  const layerMatch = descRaw.match(/capa_origen<\/th><td>([^<]+)<\/td>/i);

  return {
    name: doc.getElementsByTagName('Placemark')[0]?.getElementsByTagName('name')[0]?.textContent?.trim() || 'Jardín Botánico',
    sourceLayer: layerMatch?.[1] ?? 'limite_jardin_botanico',
    sourceCrs: crsMatch?.[1] ?? 'EPSG:32720',
    areaHa: areaMatch ? Number(areaMatch[1]) : 240.7,
    coordinates,
  };
}

function tagIndependentEvents(records: CameraRecord[]): void {
  const byKey = new Map<string, CameraRecord[]>();
  for (const rec of records) {
    if (!rec.cientifico) continue;
    if (!rec.timestampReliable || !rec.fecha) {
      rec.isIndependent30m = true;
      rec.isIndependent60m = true;
      continue;
    }
    const key = `${rec.dataset}|${rec.estacion}|${rec.cientifico}`;
    const list = byKey.get(key) ?? [];
    list.push(rec);
    byKey.set(key, list);
  }

  for (const list of byKey.values()) {
    list.sort((a, b) => a.fecha!.getTime() - b.fecha!.getTime());
    let last30 = -Infinity;
    let last60 = -Infinity;
    for (const rec of list) {
      const t = rec.fecha!.getTime();
      if (t - last30 >= 30 * 60 * 1000) {
        rec.isIndependent30m = true;
        last30 = t;
      } else {
        rec.isIndependent30m = false;
      }
      if (t - last60 >= 60 * 60 * 1000) {
        rec.isIndependent60m = true;
        last60 = t;
      } else {
        rec.isIndependent60m = false;
      }
    }
  }
}

function mergeDateIntervals(intervals: { start: number; end: number }[]): number {
  if (intervals.length === 0) return 0;
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const last = merged[merged.length - 1];
    // Merge overlapping revisions so double-logged folders don't inflate trap days
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged.reduce((sum, seg) => sum + Math.max(0, (seg.end - seg.start) / 86400000), 0);
}

function buildStationSummary(key: DatasetKey, estacion: string, recs: CameraRecord[]): StationSummary {
  const meta = DATASET_META[key];
  const sample = recs.find((r) => r.lat !== 0 && r.lon !== 0) ?? recs[0];
  const elev = recs.find((r) => r.elevacion !== null)?.elevacion ?? null;
  const habitat = resolveHabitat(key, estacion);
  const coordsCorrected = recs.some((r) => r.coordsCorrected);

  // Deduplicate video counting by archivo when multiple species share one video
  const totalVideos = recs.filter((r) => r.videoEvaluable || r.estado).length;
  const evaluableVideos = recs.filter((r) => r.videoEvaluable).length;
  const faunaVideos = recs.filter((r) => r.videoConFauna && r.cientifico).length;
  const emptyVideos = recs.filter((r) => r.estado.toLowerCase() === 'sin fauna' && r.videoEvaluable).length;
  const uncertainVideos = recs.filter((r) => /incierta|pendiente/i.test(r.estado)).length;
  const setupVideos = recs.filter((r) => /instalaci|retiro/i.test(r.estado)).length;
  const unreliableRows = recs.filter((r) => !r.timestampReliable).length;

  const revMap = new Map<string, CameraRecord[]>();
  for (const r of recs) {
    const list = revMap.get(r.revision) ?? [];
    list.push(r);
    revMap.set(r.revision, list);
  }

  const revisions: RevisionSpan[] = [];
  const rawIntervals: { start: number; end: number }[] = [];
  let globalMin: Date | null = null;
  let globalMax: Date | null = null;

  for (const [label, rList] of revMap.entries()) {
    const reliableDates = rList
      .filter((r) => r.timestampReliable && r.fecha)
      .map((r) => r.fecha!)
      .sort((a, b) => a.getTime() - b.getTime());

    if (reliableDates.length === 0) continue;
    const start = reliableDates[0];
    const end = reliableDates[reliableDates.length - 1];
    const days = Math.max(0, (end.getTime() - start.getTime()) / 86400000);
    rawIntervals.push({ start: start.getTime(), end: end.getTime() });
    if (!globalMin || start < globalMin) globalMin = start;
    if (!globalMax || end > globalMax) globalMax = end;
    revisions.push({
      label,
      start,
      end,
      days,
      videos: rList.length,
      evaluables: rList.filter((r) => r.videoEvaluable).length,
      conFauna: rList.filter((r) => r.videoConFauna && r.cientifico).length,
    });
  }

  revisions.sort((a, b) => a.start.getTime() - b.start.getTime());

  let trapDays = mergeDateIntervals(rawIntervals);
  let trapDaysNote = 'Suma de intervalos activos con fecha confiable (fusionando solapes entre revisiones).';
  let dateStart = formatDateShort(globalMin);
  let dateEnd = formatDateShort(globalMax);
  let timestampReliable = unreliableRows === 0;
  let timestampWarning: string | null = null;

  if (key === 'dosel') {
    const instDate = parseIsoDateOnly(sample?.instalacion ?? '');
    const allDates = recs
      .map((r) => r.fecha)
      .filter((d): d is Date => d !== null)
      .sort((a, b) => a.getTime() - b.getTime());
    const lastCopy = allDates[allDates.length - 1] ?? null;
    if (instDate && lastCopy) {
      trapDays = Math.max(1, Math.round((lastCopy.getTime() - instDate.getTime()) / 86400000));
      dateStart = formatDateShort(instDate);
      dateEnd = formatDateShort(lastCopy);
    } else {
      trapDays = 6;
    }
    timestampReliable = false;
    timestampWarning =
      'Los 135 archivos de BOT5 comparten fecha de modificación de copia (26/12/2026, 10:58–11:06). Se excluyen por defecto de las curvas horarias.';
    trapDaysNote = 'Estimado entre instalación (20/12/2026) y descarga de archivos (26/12/2026).';
  } else if (unreliableRows > 0) {
    timestampWarning = `${unreliableRows} registro(s) de 2026 con reloj reiniciado o fecha estimada (sin día/hora exactos) excluidos del cálculo horario y de días-trampa.`;
  }

  const calendarSpanDays =
    globalMin && globalMax ? Math.max(0, (globalMax.getTime() - globalMin.getTime()) / 86400000) : trapDays;

  const speciesCounts: Record<string, number> = {};
  for (const r of recs) {
    if (r.cientifico) {
      speciesCounts[r.cientifico] = (speciesCounts[r.cientifico] ?? 0) + 1;
    }
  }

  return {
    id: `${key}:${estacion}`,
    key,
    estacion,
    label: `${estacion} · ${meta.shortLabel}`,
    shortLabel: meta.shortLabel,
    stratum: meta.stratum,
    habitat,
    lat: sample?.lat ?? 0,
    lon: sample?.lon ?? 0,
    coordsCorrected,
    elevacion: elev,
    trapDays,
    trapDaysNote,
    calendarSpanDays: key === 'dosel' ? trapDays : calendarSpanDays,
    dateStart,
    dateEnd,
    totalVideos,
    evaluableVideos,
    faunaVideos,
    emptyVideos,
    uncertainVideos,
    setupVideos,
    captureSuccessPct: evaluableVideos > 0 ? (faunaVideos / evaluableVideos) * 100 : 0,
    revisions,
    timestampReliable,
    timestampWarning,
    unreliableRows,
    speciesList: Object.keys(speciesCounts).sort(),
    speciesCounts,
    color: meta.color,
  };
}

function buildCampaignSummary(key: DatasetKey, stations: StationSummary[]): CampaignSummary {
  const meta = DATASET_META[key];
  const stList = stations.filter((s) => s.key === key);
  const trapDays = stList.reduce((acc, s) => acc + s.trapDays, 0);
  const totalVideos = stList.reduce((acc, s) => acc + s.totalVideos, 0);
  const evaluableVideos = stList.reduce((acc, s) => acc + s.evaluableVideos, 0);
  const faunaVideos = stList.reduce((acc, s) => acc + s.faunaVideos, 0);
  const emptyVideos = stList.reduce((acc, s) => acc + s.emptyVideos, 0);
  const uncertainVideos = stList.reduce((acc, s) => acc + s.uncertainVideos, 0);
  const setupVideos = stList.reduce((acc, s) => acc + s.setupVideos, 0);
  const revisionsCount = stList.reduce((acc, s) => acc + Math.max(1, s.revisions.length), 0);
  const unreliableRows = stList.reduce((acc, s) => acc + s.unreliableRows, 0);

  let minDate: Date | null = null;
  let maxDate: Date | null = null;
  for (const s of stList) {
    for (const r of s.revisions) {
      if (!minDate || r.start < minDate) minDate = r.start;
      if (!maxDate || r.end > maxDate) maxDate = r.end;
    }
  }

  let dateStart = formatDateShort(minDate);
  let dateEnd = formatDateShort(maxDate);
  let note = 'Suma de días-trampa efectivos entre las estaciones de la campaña (con fusión de revisiones solapadas).';

  if (key === 'dosel' && stList[0]) {
    dateStart = stList[0].dateStart;
    dateEnd = stList[0].dateEnd;
    note = 'Estimado entre fecha de instalación (20/12/2026) y descarga de archivos (26/12/2026).';
  } else if (key === 'humeda') {
    note = '11 estaciones en bosques chaqueño y chiquitano. Se corrigieron coordenadas invertidas en CHA2 y se normalizó el código por hoja de origen.';
  } else if (key === 'seca') {
    note = '13 estaciones en bosque chaqueño, chiquitano y ribereño (RIO1, RIO2). Se excluyeron 22 filas de la hoja Control.';
  }

  return {
    key,
    label: meta.label,
    shortLabel: meta.shortLabel,
    stratum: meta.stratum,
    stationCount: stList.length,
    stationCodes: stList.map((s) => s.estacion),
    trapDays,
    dateStart,
    dateEnd,
    totalVideos,
    evaluableVideos,
    faunaVideos,
    emptyVideos,
    uncertainVideos,
    setupVideos,
    captureSuccessPct: evaluableVideos > 0 ? (faunaVideos / evaluableVideos) * 100 : 0,
    revisionsCount,
    unreliableRows,
    note,
    color: meta.color,
  };
}

function buildSpeciesCatalog(records: CameraRecord[]): SpeciesSummary[] {
  const map = new Map<string, { summary: SpeciesSummary; stations: Set<string> }>();

  for (const rec of records) {
    if (!rec.cientifico || !rec.taxonGroup) continue;
    let bucket = map.get(rec.cientifico);
    if (!bucket) {
      const fb = TAXON_FALLBACKS[rec.cientifico];
      bucket = {
        stations: new Set<string>(),
        summary: {
          cientifico: rec.cientifico,
          comun: CANONICAL_COMMON_NAMES[rec.cientifico] || titleCaseCommon(rec.comun) || rec.cientifico,
          taxonGroup: rec.taxonGroup,
          orden: rec.orden || fb?.orden || 'Sin asignar',
          familia: rec.familia || fb?.familia || 'Sin asignar',
          genero: rec.genero || fb?.genero || 'Sin asignar',
          taxonomiaEstado: rec.taxonomiaEstado || 'Registrado',
          taxonomiaPendiente: rec.taxonomiaPendiente,
          taxonomiaId: rec.taxonomiaId,
          isHuman: rec.isHuman,
          isDomestic: rec.isDomestic,
          threatType: rec.threatType,
          totalRecords: 0,
          totalIndividuals: 0,
          humedaRecords: 0,
          secaRecords: 0,
          doselRecords: 0,
          stationCount: 0,
          independent30m: 0,
          independent60m: 0,
          reliableHours: [],
          allHours: [],
        },
      };
      map.set(rec.cientifico, bucket);
    }

    const entry = bucket.summary;
    bucket.stations.add(rec.estacion);
    entry.totalRecords += 1;
    entry.totalIndividuals += rec.individuos;
    if (rec.dataset === 'humeda') entry.humedaRecords += 1;
    if (rec.dataset === 'seca') entry.secaRecords += 1;
    if (rec.dataset === 'dosel') entry.doselRecords += 1;
    if (rec.isIndependent30m) entry.independent30m += 1;
    if (rec.isIndependent60m) entry.independent60m += 1;

    if (rec.fecha) {
      const h = rec.fecha.getHours() + rec.fecha.getMinutes() / 60 + rec.fecha.getSeconds() / 3600;
      entry.allHours.push(h);
      if (rec.timestampReliable) {
        entry.reliableHours.push(h);
      }
    }
  }

  return [...map.values()]
    .map(({ summary, stations }) => ({ ...summary, stationCount: stations.size }))
    .sort((a, b) => b.totalRecords - a.totalRecords || a.cientifico.localeCompare(b.cientifico));
}

export async function loadPortalData(): Promise<LoadedPortalData> {
  const [humedaRes, secaRes, doselRes, kmlRes] = await Promise.all([
    fetch(DATASET_URLS.humeda),
    fetch(DATASET_URLS.seca),
    fetch(DATASET_URLS.dosel),
    fetch(KML_URL),
  ]);

  if (!humedaRes.ok || !secaRes.ok || !doselRes.ok || !kmlRes.ok) {
    throw new Error('No se pudieron cargar los archivos de datos del Jardín Botánico.');
  }

  const [humedaText, secaText, doselText, kmlText] = await Promise.all([
    humedaRes.text(),
    secaRes.text(),
    doselRes.text(),
    kmlRes.text(),
  ]);

  const rawByKey: Record<DatasetKey, Record<string, string>[]> = {
    humeda: parseCsvRows(humedaText),
    seca: parseCsvRows(secaText),
    dosel: parseCsvRows(doselText),
  };

  // Pass 1: build cross-dataset taxonomic dictionary for species with intermittent blank clase/orden/familia
  const knownTaxonomy = new Map<string, { clase: string; orden: string; familia: string; genero: string; comun: string }>();
  (['humeda', 'seca', 'dosel'] as DatasetKey[]).forEach((dataset) => {
    for (const row of rawByKey[dataset]) {
      const hoja = (row.hoja_origen || row.estacion || '').trim().toUpperCase();
      if (hoja === 'CONTROL') continue;
      const sci = normalizeScientificName(row.cientifico);
      if (!sci) continue;
      const existing = knownTaxonomy.get(sci) ?? { clase: '', orden: '', familia: '', genero: '', comun: '' };
      if (!existing.clase && row.clase) existing.clase = row.clase.trim();
      if (!existing.orden && row.orden) existing.orden = row.orden.trim();
      if (!existing.familia && row.familia) existing.familia = row.familia.trim();
      if (!existing.genero && row.genero) existing.genero = row.genero.trim();
      if (!existing.comun && row.comun) existing.comun = row.comun.trim();
      knownTaxonomy.set(sci, existing);
    }
  });

  // Pass 2: parse all valid rows into normalized CameraRecords
  const records: CameraRecord[] = [];
  const stationGroups = new Map<string, { key: DatasetKey; estacion: string; recs: CameraRecord[] }>();
  const seenFilesForBlankEval = new Set<string>();
  let skippedControlRows = 0;

  (['humeda', 'seca', 'dosel'] as DatasetKey[]).forEach((dataset) => {
    rawByKey[dataset].forEach((row, idx) => {
      const rawHoja = (row.hoja_origen || '').trim().toUpperCase();
      if (rawHoja === 'CONTROL') {
        skippedControlRows += 1;
        return;
      }

      const estacion = (rawHoja || (row.estacion || '').trim().toUpperCase() || dataset.toUpperCase());
      const cientifico = normalizeScientificName(row.cientifico);
      const known = cientifico ? knownTaxonomy.get(cientifico) : undefined;
      const fb = TAXON_FALLBACKS[cientifico];

      const rawComun = (row.comun || known?.comun || '').trim();
      const claseOriginal = (row.clase || known?.clase || '').trim();
      const parsedFecha = parseDateTime(row.fecha_hora);
      const fuenteFecha = (row.fuente_fecha || '').trim();
      const estado = (row.estado || '').trim();

      const isHuman = cientifico === 'HOMO SAPIENS';
      const threatType = resolveThreatType(cientifico, rawComun);
      const isDomestic = threatType === 'dog' || threatType === 'cat';

      const { lat, lon, corrected: coordsCorrected } = normalizeCoords(row.latitud, row.longitud);
      const habitat = resolveHabitat(dataset, estacion);

      // All field data are from 2026; pre-2026 timestamps (e.g. factory-reset 2010-06-29 00:00:00) lack a real day/time
      const isEstimated = /estimada/i.test(fuenteFecha);
      const isPlaceholderYear = parsedFecha !== null && parsedFecha.getFullYear() < 2026;
      const fecha = isPlaceholderYear ? null : parsedFecha;
      const fechaRaw = isPlaceholderYear ? '2026 (hora sin verificar)' : (row.fecha_hora || '');
      const timestampReliable = dataset !== 'dosel' && fecha !== null && !isEstimated;

      // Blank video_evaluable handling (some Cuarta revision & CHI7 photos leave flag blank)
      let videoEvaluable = row.video_evaluable === '1';
      let videoConFauna = row.video_con_fauna === '1';
      if (row.video_evaluable === '' && (estado === 'Revisado' || estado === 'Sin fauna')) {
        const fileKey = `${dataset}|${estacion}|${row.archivo || idx}`;
        if (!seenFilesForBlankEval.has(fileKey)) {
          seenFilesForBlankEval.add(fileKey);
          videoEvaluable = true;
          videoConFauna = estado === 'Revisado' && cientifico !== '';
        }
      } else if (row.video_evaluable === '1' && row.archivo) {
        seenFilesForBlankEval.add(`${dataset}|${estacion}|${row.archivo}`);
      }

      const taxonomiaEstado = (row.taxonomia_estado || '').trim();
      const taxonomiaPendiente =
        /pendiente/i.test(taxonomiaEstado) ||
        cientifico === 'RODENTIA' ||
        cientifico === 'TROCHILIDAE' ||
        (cientifico !== '' && !claseOriginal);

      const rec: CameraRecord = {
        id: `${dataset}-${estacion}-${idx + 1}`,
        dataset,
        datasetLabel: DATASET_META[dataset].shortLabel,
        ucpn: row.nombre_ucpn || '',
        sitio: row.sitio || '',
        estacion,
        habitat,
        camara: row.camara || estacion,
        revision: extractRevisionLabel(dataset, row.ruta || ''),
        lat,
        lon,
        coordsCorrected,
        elevacion: parseLocaleNumber(row.elevacion_msnm),
        instalacion: row.instalacion || '',
        retiro: row.retiro || '',
        archivo: row.archivo || '',
        estado,
        fechaRaw,
        fecha,
        fuenteFecha,
        duracionS: parseLocaleNumber(row.duracion_s),
        cientifico,
        comun: CANONICAL_COMMON_NAMES[cientifico] || titleCaseCommon(rawComun) || cientifico,
        genero: (row.genero || known?.genero || fb?.genero || '').trim(),
        familia: (row.familia || known?.familia || fb?.familia || '').trim(),
        orden: (row.orden || known?.orden || fb?.orden || '').trim(),
        claseOriginal,
        taxonGroup: resolveTaxonGroup(claseOriginal, cientifico),
        taxonomiaEstado,
        taxonomiaId: row.taxonomia_id || '',
        taxonomiaPendiente,
        individuos: Math.max(1, parseInt(row.individuos || '1', 10) || 1),
        observaciones: row.observaciones || '',
        videoEvaluable,
        videoConFauna,
        isHuman,
        isDomestic,
        threatType,
        timestampReliable,
        isIndependent30m: true,
        isIndependent60m: true,
      };

      records.push(rec);
      const gk = `${dataset}:${estacion}`;
      let grp = stationGroups.get(gk);
      if (!grp) {
        grp = { key: dataset, estacion, recs: [] };
        stationGroups.set(gk, grp);
      }
      grp.recs.push(rec);
    });
  });

  tagIndependentEvents(records);

  const stations: StationSummary[] = [...stationGroups.values()]
    .map((g) => buildStationSummary(g.key, g.estacion, g.recs))
    .sort((a, b) => {
      const order: Record<DatasetKey, number> = { humeda: 0, seca: 1, dosel: 2 };
      if (order[a.key] !== order[b.key]) return order[a.key] - order[b.key];
      return a.estacion.localeCompare(b.estacion, 'es', { numeric: true });
    });

  const campaigns: CampaignSummary[] = [
    buildCampaignSummary('humeda', stations),
    buildCampaignSummary('seca', stations),
    buildCampaignSummary('dosel', stations),
  ];

  const kml = parseKml(kmlText);
  const speciesCatalog = buildSpeciesCatalog(records);

  return { records, stations, campaigns, kml, speciesCatalog, skippedControlRows };
}
