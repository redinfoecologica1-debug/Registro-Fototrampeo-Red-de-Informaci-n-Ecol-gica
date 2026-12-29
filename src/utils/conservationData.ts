export type RedListCode = 'CR' | 'EN' | 'VU' | 'NT' | 'LC' | 'DD' | 'NE';

export interface ConservationStatusEntry {
  bolivia2026: RedListCode;
  bolivia2026Verified: boolean;
  boliviaNote?: string;
  iucn: RedListCode;
  iucnNote?: string;
  cites?: 'Apéndice I' | 'Apéndice II';
  priorityRole?: string;
  keyThreats?: string;
}

export type SdMrvGroup = 'Aves' | 'Mamíferos' | 'Anfibios y Reptiles';

export interface SdMrvPriorityEntry {
  group: SdMrvGroup;
  groupTotal: number;
  rank: number;
  sourceId: number;
  cientifico: string;
  comun: string;
  scorePct: number;
}

export interface SdMrvIndex {
  bySpecies: Map<string, SdMrvPriorityEntry>;
  totalsByGroup: Record<SdMrvGroup, number>;
  totalMatrixSpecies: number;
}

export const SD_MRV_MATRIX_SOURCES: { group: SdMrvGroup; url: string }[] = [
  {
    group: 'Aves',
    url: '/assets/aistudio/Matriz_de_priorizaci_n_de_especies_indicadoras_e2a61ea5.csv',
  },
  {
    group: 'Mamíferos',
    url: '/assets/aistudio/Anexo_3._Matriz_de_priorizaci_n_de_especies_indicadoras_801d5df9.csv',
  },
  {
    group: 'Anfibios y Reptiles',
    url: '/assets/aistudio/Anexo_3._Matriz_de_priorizaci_n_de_especies_indicadoras2_ace075b0.csv',
  },
];

export const RED_LIST_META: Record<
  RedListCode,
  { label: string; shortLabel: string; rank: number; className: string; color: string }
> = {
  CR: {
    label: 'En Peligro Crítico',
    shortLabel: 'CR',
    rank: 6,
    className: 'bg-[#7F1D1D]/12 text-[#7F1D1D] border-[#7F1D1D]/30',
    color: '#7F1D1D',
  },
  EN: {
    label: 'En Peligro',
    shortLabel: 'EN',
    rank: 5,
    className: 'bg-[#9F2222]/12 text-[#9F2222] border-[#9F2222]/30',
    color: '#9F2222',
  },
  VU: {
    label: 'Vulnerable',
    shortLabel: 'VU',
    rank: 4,
    className: 'bg-[#B45309]/12 text-[#B45309] border-[#B45309]/30',
    color: '#B45309',
  },
  NT: {
    label: 'Casi Amenazada',
    shortLabel: 'NT',
    rank: 3,
    className: 'bg-[#B8731E]/12 text-[#8B4A1E] border-[#B8731E]/35',
    color: '#D49A3A',
  },
  DD: {
    label: 'Datos Insuficientes',
    shortLabel: 'DD',
    rank: 2,
    className: 'bg-[#2E5A68]/12 text-[#2E5A68] border-[#2E5A68]/30',
    color: '#2E5A68',
  },
  LC: {
    label: 'Preocupación Menor',
    shortLabel: 'LC',
    rank: 1,
    className: 'bg-[#1B5E42]/10 text-[#1B5E42] border-[#1B5E42]/25',
    color: '#1B5E42',
  },
  NE: {
    label: 'Por verificar / No evaluada',
    shortLabel: 'NE',
    rank: 0,
    className: 'bg-surface-subtle text-ink-muted border-border-hairline',
    color: '#9A8470',
  },
};

export function isThreatened(code: RedListCode): boolean {
  return code === 'CR' || code === 'EN' || code === 'VU';
}

export function isConservationPriority(
  entry?: ConservationStatusEntry,
  sdMrv?: SdMrvPriorityEntry
): boolean {
  if (sdMrv) return true;
  if (!entry) return false;
  return (
    isThreatened(entry.bolivia2026) ||
    isThreatened(entry.iucn) ||
    entry.bolivia2026 === 'NT' ||
    entry.iucn === 'NT' ||
    entry.bolivia2026 === 'DD' ||
    entry.iucn === 'DD'
  );
}

/**
 * Conservation statuses compiled from:
 * - Libro Rojo de los Vertebrados de Bolivia (Edición 2026: Vol. I Tortugas, Vol. II Reptiles, Vol. IV Aves, Vol. V Mamíferos)
 * - UICN Red List of Threatened Species (global assessments)
 */
export const PORTAL_CONSERVATION_STATUS: Record<string, ConservationStatusEntry> = {
  // === REPTILES Y MAMÍFEROS PRIORITARIOS / AMENAZADOS ===
  'CHELONOIDIS CARBONARIA': {
    bolivia2026: 'NT',
    bolivia2026Verified: true,
    boliviaNote: 'Vol. I Tortugas · Evaluada tradicionalmente como NT a nivel nacional; confirmar recategorización en impreso 2026.',
    iucn: 'EN',
    iucnNote: 'Evaluación global reciente de UICN la clasifica como En Peligro (EN).',
    cites: 'Apéndice II',
    priorityRole: 'Especie foco · Dispersor de semillas',
    keyThreats: 'Tráfico ilegal de mascotas, cacería de subsistencia y pérdida de hábitat.',
  },
  'ALOUATTA CARAYA': {
    bolivia2026: 'VU',
    bolivia2026Verified: true,
    boliviaNote: 'Vol. V Mamíferos (2026) · Recategorizada desde NT (2009) a Vulnerable (VU).',
    iucn: 'VU',
    cites: 'Apéndice II',
    priorityRole: 'Indicadora de salud del dosel',
    keyThreats: 'Fragmentación forestal, deforestación, incendios y fiebre amarilla.',
  },
  'SAPAJUS CAY': {
    bolivia2026: 'VU',
    bolivia2026Verified: true,
    boliviaNote: 'Vol. V Mamíferos (2026) · Recategorizada desde DD (2009) a Vulnerable (VU).',
    iucn: 'VU',
    cites: 'Apéndice II',
    priorityRole: 'Primate sombrilla en bosque urbano',
    keyThreats: 'Pérdida de conectividad boscosa, electrocución y mascotismo.',
  },
  'MICO MELANURUS': {
    bolivia2026: 'VU',
    bolivia2026Verified: true,
    boliviaNote: 'Vol. V Mamíferos (2026) · Incorporada formalmente como Vulnerable (VU) a nivel nacional.',
    iucn: 'NT',
    cites: 'Apéndice II',
    priorityRole: 'Indicadora de corredores arbóreos',
    keyThreats: 'Incendios en Chiquitania/tierras bajas, fragmentación y ataques domésticos.',
  },
  'LONTRA LONGICAUDIS': {
    bolivia2026: 'NT',
    bolivia2026Verified: true,
    boliviaNote: 'Vol. V Mamíferos (2026, pp. 259–260) · Actualizada de VU (2009) a Casi Amenazada (NT).',
    iucn: 'NT',
    cites: 'Apéndice I',
    priorityRole: 'Bioindicadora de calidad hídrica (Río)',
    keyThreats: 'Contaminación y alteración de cursos de agua, conflicto pesquero.',
  },
  'LEOPARDUS GEOFFROYI': {
    bolivia2026: 'NT',
    bolivia2026Verified: true,
    boliviaNote: 'Vol. V Mamíferos (2026) · Casi Amenazada (NT) en Bolivia.',
    iucn: 'LC',
    cites: 'Apéndice I',
    priorityRole: 'Depredador tope mesocarnívoro',
    keyThreats: 'Fragmentación de bosque chaqueño y conflicto con aves de corral.',
  },
  'HERPAILURUS YAGOUAROUNDI': {
    bolivia2026: 'DD',
    bolivia2026Verified: false,
    boliviaNote: 'Históricamente evaluada como DD en Bolivia; confirmar ficha final en Vol. V (2026).',
    iucn: 'NT',
    iucnNote: 'UICN revisó su estado global a Casi Amenazada (NT) por pérdida y fragmentación de hábitat.',
    cites: 'Apéndice II',
    priorityRole: 'Mesocarnívoro diurno de baja densidad',
    keyThreats: 'Pérdida de cobertura, tráfico y persecución.',
  },
  'TAMANDUA TETRADACTYLA': {
    bolivia2026: 'NT',
    bolivia2026Verified: true,
    boliviaNote: 'Categorizada nacionalmente como Casi Amenazada (NT).',
    iucn: 'LC',
    priorityRole: 'Controlador de hormigas y termitas',
    keyThreats: 'Ataques de perros domésticos, atropellamientos y quemas.',
  },
  'DASYPROCTA AZARAE': {
    bolivia2026: 'DD',
    bolivia2026Verified: false,
    boliviaNote: 'Revisión taxonómica al sur del río Beni; DD en evaluaciones previas.',
    iucn: 'DD',
    priorityRole: 'Dispersor clave de semillas grandes',
    keyThreats: 'Deforestación, cacería local y perros domésticos.',
  },
  'DASYPROCTA VARIEGATA': {
    bolivia2026: 'NE',
    bolivia2026Verified: false,
    boliviaNote: 'Verificar delimitación taxonómica frente a D. azarae en Vol. V (2026).',
    iucn: 'DD',
    priorityRole: 'Dispersor clave de sotobosque',
    keyThreats: 'Pérdida de hábitat y presión de cacería.',
  },
  'AOTUS AZARAE': {
    bolivia2026: 'DD',
    bolivia2026Verified: false,
    boliviaNote: 'Frecuentemente clasificada como DD en evaluaciones regionales de Bolivia.',
    iucn: 'LC',
    cites: 'Apéndice II',
    priorityRole: 'Primate nocturno indicador de dosel',
    keyThreats: 'Pérdida y fragmentación de bosque maduro.',
  },
  'SCIURUS IGNITUS': {
    bolivia2026: 'DD',
    bolivia2026Verified: false,
    boliviaNote: 'Escasos datos ecológicos; verificar ficha en Vol. V (2026).',
    iucn: 'DD',
    priorityRole: 'Especie arborícola poco documentada',
    keyThreats: 'Alteración del estrato arbóreo.',
  },

  // === OTROS MAMÍFEROS DETECTADOS ===
  'DICOTYLES TAJACU': {
    bolivia2026: 'LC',
    bolivia2026Verified: true,
    boliviaNote: 'Vol. V Mamíferos (2026, pp. 261–262) · Preocupación Menor (LC), sujeta a presión cinegética.',
    iucn: 'LC',
    cites: 'Apéndice II',
    priorityRole: 'Especie focal · Ingeniero de sotobosque',
    keyThreats: 'Cacería de subsistencia y pérdida de cobertura vegetal.',
  },
  'CUNICULUS PACA': {
    bolivia2026: 'LC',
    bolivia2026Verified: false,
    iucn: 'LC',
    priorityRole: 'Dispersor y presa clave',
    keyThreats: 'Cacería por carne y fragmentación.',
  },
  'EIRA BARBARA': {
    bolivia2026: 'LC',
    bolivia2026Verified: false,
    iucn: 'LC',
    priorityRole: 'Mesocarnívoro omnívoro',
    keyThreats: 'Deforestación y perros domésticos.',
  },
  'PROCYON CANCRIVORUS': {
    bolivia2026: 'LC',
    bolivia2026Verified: false,
    iucn: 'LC',
    priorityRole: 'Indicador de bordes ribereños',
    keyThreats: 'Alteración de humedales y atropellamientos.',
  },
  'HYDROCHOERUS HYDROCHAERIS': {
    bolivia2026: 'LC',
    bolivia2026Verified: false,
    iucn: 'LC',
    priorityRole: 'Herbívoro semiacuático',
    keyThreats: 'Presión de cacería y disturbio en cuerpos de agua.',
  },
  'SUBULO GOUAZOUBIRA': {
    bolivia2026: 'LC',
    bolivia2026Verified: false,
    iucn: 'LC',
    priorityRole: 'Ramoneador / dispersor en sotobosque',
    keyThreats: 'Perros domésticos y fragmentación.',
  },
  'NASUA NASUA': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'DASYPUS NOVEMCINCTUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'CERDOCYON THOUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'DIDELPHIS MARSUPIALIS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'PHILANDER CANUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'SCIURUS SPADICEUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'MARMOSA SP.': { bolivia2026: 'NE', bolivia2026Verified: false, iucn: 'NE', boliviaNote: 'Identificado a nivel de género.' },
  'SYLVILAGUS SP.': { bolivia2026: 'NE', bolivia2026Verified: false, iucn: 'NE', boliviaNote: 'Taxonomía en revisión a nivel de género.' },
  'RODENTIA': { bolivia2026: 'NE', bolivia2026Verified: false, iucn: 'NE', boliviaNote: 'Identificado a nivel de orden.' },

  // === REPTILES ===
  'SALVATOR MERIANAE': {
    bolivia2026: 'LC',
    bolivia2026Verified: false,
    boliviaNote: 'Verificar estatus en Vol. II Reptiles (2026).',
    iucn: 'LC',
    cites: 'Apéndice II',
    priorityRole: 'Reptil grande · Regulado por CITES II',
    keyThreats: 'Comercio de pieles/mascotismo y quemas.',
  },

  // === AVES DETECTADAS ===
  'ARAMIDES CAJANEUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'ARAMUS GUARAUNA': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'CACICUS SOLITARIUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'COLUMBINA TALPACOTI': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'CROTOPHAGA ANI': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'CRYPTURELLUS UNDULATUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'CYANOCORAX CHRYSOPS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'CYANOCORAX CYANOMELAS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'FURNARIUS RUFUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'HYLOCHARIS CHRYSURA': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'JACANA JACANA': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'LEPTOTILA VERREAUXI': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'MESEMBRINIBIS CAYENNENSIS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'ORTALIS GUTTATA': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'PIAYA CAYANA': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'PILHERODIUS PILEATUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'PSAROCOLIUS DECUMANUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'RUPORNIS MAGNIROSTRIS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'SETOPAGIS PARVULA': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'TARABA MAJOR': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'TIGRISOMA LINEATUM': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'TROCHILIDAE': { bolivia2026: 'NE', bolivia2026Verified: false, iucn: 'NE', boliviaNote: 'Identificado a nivel de familia.' },
  'TURDUS AMAUROCHALINUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'TURDUS LEUCOMELAS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
  'XIPHORHYNCHUS GUTTATUS': { bolivia2026: 'LC', bolivia2026Verified: false, iucn: 'LC' },
};

function parseSemicolonRows(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ';' && !inQuotes) {
      row.push(cur);
      cur = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0 || row.length > 0) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

/**
 * Loads all three official SD-MRV Santa Cruz prioritization CSV matrices
 * (Aves, Mamíferos, Anfibios y Reptiles) into a fast scientific-name lookup index.
 */
export async function loadSdMrvIndex(): Promise<SdMrvIndex> {
  const bySpecies = new Map<string, SdMrvPriorityEntry>();
  const totalsByGroup: Record<SdMrvGroup, number> = {
    Aves: 0,
    Mamíferos: 0,
    'Anfibios y Reptiles': 0,
  };

  const responses = await Promise.all(
    SD_MRV_MATRIX_SOURCES.map(async (src) => {
      try {
        const res = await fetch(src.url);
        if (!res.ok) return { group: src.group, text: '' };
        return { group: src.group, text: await res.text() };
      } catch {
        return { group: src.group, text: '' };
      }
    })
  );

  for (const { group, text } of responses) {
    if (!text) continue;
    const rows = parseSemicolonRows(text);
    const headerIdx = rows.findIndex((r) =>
      r.some((cell) => /nombre\s+cient[ií]fico/i.test(cell))
    );
    if (headerIdx === -1) continue;

    const entries: SdMrvPriorityEntry[] = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const rank = parseInt((r[0] ?? '').trim(), 10);
      const sourceId = parseInt((r[1] ?? '').trim(), 10);
      const comun = (r[2] ?? '').trim();
      const cientifico = (r[3] ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
      const scoreRaw = (r[5] ?? '').replace('%', '').replace(',', '.').trim();
      const scorePct = Number(scoreRaw);

      if (!cientifico || !Number.isFinite(scorePct)) continue;

      entries.push({
        group,
        groupTotal: 0,
        rank: Number.isFinite(rank) ? rank : entries.length + 1,
        sourceId: Number.isFinite(sourceId) ? sourceId : 0,
        cientifico,
        comun,
        scorePct,
      });
    }

    totalsByGroup[group] = entries.length;
    for (const entry of entries) {
      entry.groupTotal = entries.length;
      bySpecies.set(entry.cientifico, entry);
    }
  }

  return {
    bySpecies,
    totalsByGroup,
    totalMatrixSpecies:
      totalsByGroup.Aves + totalsByGroup.Mamíferos + totalsByGroup['Anfibios y Reptiles'],
  };
}
