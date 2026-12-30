import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Download,
  Info,
  Search,
  AlertTriangle,
} from 'lucide-react';
import type {
  CameraRecord,
  DatasetKey,
  EventFilterMode,
  HabitatGroup,
  ScopeKey,
  SpeciesSummary,
  StationSummary,
} from '../types/wildlife';

interface StationEffectivenessTabProps {
  records: CameraRecord[];
  stations: StationSummary[];
  speciesCatalog: SpeciesSummary[];
  includeHumans: boolean;
  eventMode: EventFilterMode;
}

type SortKey =
  | 'estacion'
  | 'trapDays'
  | 'evaluableVideos'
  | 'captureSuccessPct'
  | 'emptyPct'
  | 'filteredRecords'
  | 'speciesRichness'
  | 'rai100'
  | 'recordsPerDay';

type RankMetric = 'rai100' | 'captureSuccessPct' | 'speciesRichness' | 'emptyPct' | 'trapDays';

type DiagnosticStatus = 'Óptima' | 'Estable' | 'Falsos disparos' | 'Baja detección' | 'Esfuerzo corto';

interface StationRow {
  station: StationSummary;
  filteredRecords: number;
  filteredIndividuals: number;
  speciesRichness: number;
  rai100: number;
  recordsPerDay: number;
  emptyPct: number;
  uncertainPct: number;
  setupPct: number;
  faunaPct: number;
  humanCount: number;
  dogCount: number;
  catCount: number;
  topSpecies: { sci: string; comun: string; count: number }[];
  diagnostic: DiagnosticStatus;
  diagnosticNote: string;
}

const DATASET_LABELS: Record<ScopeKey, string> = {
  general: 'Todas las campañas',
  humeda: 'Época Húmeda',
  seca: 'Época Seca',
  dosel: 'Dosel',
};

const DATASET_SHORT: Record<DatasetKey, string> = {
  humeda: 'Húmeda',
  seca: 'Seca',
  dosel: 'Dosel',
};

const DATASET_COLORS: Record<DatasetKey, string> = {
  humeda: '#2AD4C5',
  seca: '#F5A623',
  dosel: '#60A5FA',
};

const HABITAT_OPTIONS: ('Todos' | HabitatGroup)[] = [
  'Todos',
  'Chaqueño',
  'Chiquitano',
  'Río',
  'Dosel',
];

const DIAGNOSTIC_STYLES: Record<DiagnosticStatus, string> = {
  Óptima: 'text-forest bg-forest/10 border-forest/25',
  Estable: 'text-rie-espresso bg-surface-subtle border-border-hairline',
  'Falsos disparos': 'text-rie-amber bg-rie-amber/10 border-rie-amber/30',
  'Baja detección': 'text-threat bg-threat/10 border-threat/25',
  'Esfuerzo corto': 'text-canopy bg-canopy/10 border-canopy/25',
};

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function classifyStation(
  station: StationSummary,
  emptyPct: number,
  rai100: number,
  medRai: number
): { status: DiagnosticStatus; note: string } {
  if (station.trapDays < 10) {
    return {
      status: 'Esfuerzo corto',
      note: 'Menos de 10 días-trampa efectivos; interpretar tasas con cautela.',
    };
  }
  if (emptyPct >= 55 && station.captureSuccessPct < 35) {
    return {
      status: 'Falsos disparos',
      note: 'Alta proporción de videos vacíos; revisar ángulo, vegetación o sensibilidad del sensor.',
    };
  }
  if (station.captureSuccessPct >= 45 && rai100 >= medRai) {
    return {
      status: 'Óptima',
      note: 'Alto éxito de captura y tasa de detección sobre la mediana de la campaña.',
    };
  }
  if (station.captureSuccessPct < 20 || (station.evaluableVideos >= 15 && rai100 < medRai * 0.4)) {
    return {
      status: 'Baja detección',
      note: 'Baja tasa de registros de fauna; considerar reubicación o revisión de sendas.',
    };
  }
  return {
    status: 'Estable',
    note: 'Desempeño equilibrado dentro del rango esperado para el área de estudio.',
  };
}

function csvEscape(val: string | number): string {
  const s = String(val);
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function StationEffectivenessTab({
  records,
  stations,
  speciesCatalog,
  includeHumans,
  eventMode,
}: StationEffectivenessTabProps) {
  const [scope, setScope] = useState<ScopeKey>('general');
  const [habitatFilter, setHabitatFilter] = useState<'Todos' | HabitatGroup>('Todos');
  const [compositionMode, setCompositionMode] = useState<'pct' | 'abs'>('pct');
  const [scatterYMetric, setScatterYMetric] = useState<'speciesRichness' | 'rai100'>('rai100');
  const [rankMetric, setRankMetric] = useState<RankMetric>('captureSuccessPct');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('captureSuccessPct');
  const [sortAsc, setSortAsc] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const commonNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const sp of speciesCatalog) map.set(sp.cientifico, sp.comun);
    return map;
  }, [speciesCatalog]);

  // Compute filtered records per station deployment (respecting global toolbar)
  const allStationRows = useMemo<StationRow[]>(() => {
    const byStation = new Map<
      string,
      {
        recs: CameraRecord[];
        humans: number;
        dogs: number;
        cats: number;
      }
    >();

    for (const rec of records) {
      const id = `${rec.dataset}:${rec.estacion}`;
      let bucket = byStation.get(id);
      if (!bucket) {
        bucket = { recs: [], humans: 0, dogs: 0, cats: 0 };
        byStation.set(id, bucket);
      }
      if (rec.cientifico) {
        if (rec.threatType === 'human') bucket.humans += 1;
        else if (rec.threatType === 'dog') bucket.dogs += 1;
        else if (rec.threatType === 'cat') bucket.cats += 1;
      }
      if (!rec.cientifico) continue;
      if (!includeHumans && (rec.isHuman || rec.isDomestic)) continue;
      if (eventMode === '30m' && !rec.isIndependent30m) continue;
      if (eventMode === '60m' && !rec.isIndependent60m) continue;
      bucket.recs.push(rec);
    }

    const preliminary = stations.map((station) => {
      const bucket = byStation.get(station.id) ?? { recs: [], humans: 0, dogs: 0, cats: 0 };
      const counts = new Map<string, number>();
      let individuals = 0;
      for (const r of bucket.recs) {
        counts.set(r.cientifico, (counts.get(r.cientifico) ?? 0) + 1);
        individuals += r.individuos;
      }
      const filteredRecords = bucket.recs.length;
      const speciesRichness = counts.size;
      const safeTrapDays = Math.max(0.1, station.trapDays);
      const rai100 = station.trapDays > 0 ? (filteredRecords / safeTrapDays) * 100 : 0;
      const recordsPerDay = station.trapDays > 0 ? filteredRecords / safeTrapDays : 0;

      const evalDenom = Math.max(1, station.evaluableVideos);
      const emptyPct = station.evaluableVideos > 0 ? (station.emptyVideos / evalDenom) * 100 : 0;

      const totalDenom = Math.max(1, station.totalVideos);
      const faunaPct = (station.faunaVideos / totalDenom) * 100;
      const uncertainPct = (station.uncertainVideos / totalDenom) * 100;
      const setupPct = (station.setupVideos / totalDenom) * 100;

      const topSpecies = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([sci, count]) => ({
          sci,
          comun: commonNameMap.get(sci) ?? sci,
          count,
        }));

      return {
        station,
        filteredRecords,
        filteredIndividuals: individuals,
        speciesRichness,
        rai100,
        recordsPerDay,
        emptyPct,
        uncertainPct,
        setupPct,
        faunaPct,
        humanCount: bucket.humans,
        dogCount: bucket.dogs,
        catCount: bucket.cats,
        topSpecies,
      };
    });

    const medRai = median(
      preliminary.filter((r) => r.station.trapDays >= 10).map((r) => r.rai100)
    );

    return preliminary.map((item) => {
      const { status, note } = classifyStation(item.station, item.emptyPct, item.rai100, medRai);
      return {
        ...item,
        diagnostic: status,
        diagnosticNote: note,
      };
    });
  }, [records, stations, includeHumans, eventMode, commonNameMap]);

  // Scoped rows by campaign + habitat filter
  const scopedRows = useMemo(() => {
    return allStationRows.filter((row) => {
      if (scope !== 'general' && row.station.key !== scope) return false;
      if (habitatFilter !== 'Todos' && row.station.habitat !== habitatFilter) return false;
      return true;
    });
  }, [allStationRows, scope, habitatFilter]);

  // KPI aggregates for scoped stations
  const kpis = useMemo(() => {
    const totalEval = scopedRows.reduce((s, r) => s + r.station.evaluableVideos, 0);
    const totalFauna = scopedRows.reduce((s, r) => s + r.station.faunaVideos, 0);
    const totalEmpty = scopedRows.reduce((s, r) => s + r.station.emptyVideos, 0);
    const totalTrapDays = scopedRows.reduce((s, r) => s + r.station.trapDays, 0);
    const totalFiltered = scopedRows.reduce((s, r) => s + r.filteredRecords, 0);

    const captureRate = totalEval > 0 ? (totalFauna / totalEval) * 100 : 0;
    const emptyRate = totalEval > 0 ? (totalEmpty / totalEval) * 100 : 0;
    const pooledRai = totalTrapDays > 0 ? (totalFiltered / totalTrapDays) * 100 : 0;

    const qualified = scopedRows.filter((r) => r.station.trapDays >= 10);
    const bestPool = qualified.length > 0 ? qualified : scopedRows;
    const bestBySuccess = [...bestPool].sort(
      (a, b) => b.station.captureSuccessPct - a.station.captureSuccessPct
    )[0];
    const bestByRai = [...bestPool].sort((a, b) => b.rai100 - a.rai100)[0];
    const highEmptyCount = scopedRows.filter((r) => r.diagnostic === 'Falsos disparos').length;

    return {
      totalEval,
      totalFauna,
      totalEmpty,
      totalTrapDays,
      captureRate,
      emptyRate,
      pooledRai,
      bestBySuccess,
      bestByRai,
      highEmptyCount,
      medTrapDays: median(scopedRows.map((r) => r.station.trapDays)),
      medSpecies: median(scopedRows.map((r) => r.speciesRichness)),
      medRai: median(scopedRows.map((r) => r.rai100)),
    };
  }, [scopedRows]);

  // Stacked video composition chart data
  const compositionData = useMemo(() => {
    return [...scopedRows]
      .sort((a, b) => b.station.captureSuccessPct - a.station.captureSuccessPct)
      .map((r) => {
        const displayName =
          scope === 'general' ? `${r.station.estacion} (${r.station.key === 'humeda' ? 'H' : r.station.key === 'seca' ? 'S' : 'D'})` : r.station.estacion;
        const total = Math.max(1, r.station.totalVideos);
        const other = Math.max(
          0,
          r.station.totalVideos -
            r.station.faunaVideos -
            r.station.emptyVideos -
            r.station.uncertainVideos -
            r.station.setupVideos
        );
        if (compositionMode === 'pct') {
          return {
            name: displayName,
            fullLabel: r.station.label,
            fauna: Number(((r.station.faunaVideos / total) * 100).toFixed(1)),
            vacio: Number(((r.station.emptyVideos / total) * 100).toFixed(1)),
            incierto: Number(((r.station.uncertainVideos / total) * 100).toFixed(1)),
            setup: Number((((r.station.setupVideos + other) / total) * 100).toFixed(1)),
            rawTotal: r.station.totalVideos,
          };
        }
        return {
          name: displayName,
          fullLabel: r.station.label,
          fauna: r.station.faunaVideos,
          vacio: r.station.emptyVideos,
          incierto: r.station.uncertainVideos,
          setup: r.station.setupVideos + other,
          rawTotal: r.station.totalVideos,
        };
      });
  }, [scopedRows, scope, compositionMode]);

  // Ranked bar chart data
  const rankedData = useMemo(() => {
    const getVal = (r: StationRow) => {
      if (rankMetric === 'captureSuccessPct') return Number(r.station.captureSuccessPct.toFixed(1));
      if (rankMetric === 'rai100') return Number(r.rai100.toFixed(1));
      if (rankMetric === 'speciesRichness') return r.speciesRichness;
      if (rankMetric === 'emptyPct') return Number(r.emptyPct.toFixed(1));
      return Number(r.station.trapDays.toFixed(1));
    };
    return [...scopedRows]
      .map((r) => ({
        name:
          scope === 'general'
            ? `${r.station.estacion} (${r.station.key === 'humeda' ? 'H' : r.station.key === 'seca' ? 'S' : 'D'})`
            : r.station.estacion,
        fullLabel: r.station.label,
        value: getVal(r),
        color: DATASET_COLORS[r.station.key],
        dataset: r.station.key,
        trapDays: r.station.trapDays,
        richness: r.speciesRichness,
        capturePct: r.station.captureSuccessPct,
      }))
      .sort((a, b) => b.value - a.value);
  }, [scopedRows, scope, rankMetric]);

  // Paired stations across both wet and dry seasons
  const pairedStations = useMemo(() => {
    const byCode = new Map<string, { humeda?: StationRow; seca?: StationRow }>();
    for (const r of allStationRows) {
      if (r.station.key === 'dosel') continue;
      if (habitatFilter !== 'Todos' && r.station.habitat !== habitatFilter) continue;
      const entry = byCode.get(r.station.estacion) ?? {};
      if (r.station.key === 'humeda') entry.humeda = r;
      if (r.station.key === 'seca') entry.seca = r;
      byCode.set(r.station.estacion, entry);
    }
    return [...byCode.entries()]
      .filter(([, v]) => v.humeda && v.seca)
      .map(([estacion, v]) => ({
        estacion,
        habitat: v.humeda!.station.habitat,
        h: v.humeda!,
        s: v.seca!,
        deltaSuccess: v.seca!.station.captureSuccessPct - v.humeda!.station.captureSuccessPct,
        deltaRichness: v.seca!.speciesRichness - v.humeda!.speciesRichness,
        deltaRai: v.seca!.rai100 - v.humeda!.rai100,
      }))
      .sort((a, b) => a.estacion.localeCompare(b.estacion, 'es', { numeric: true }));
  }, [allStationRows, habitatFilter]);

  // Scatter chart points split by dataset so legend and colors stay crisp
  const scatterGroups = useMemo(() => {
    const map: Record<DatasetKey, Array<{
      name: string;
      x: number;
      y: number;
      z: number;
      habitat: string;
      capturePct: number;
      richness: number;
      rai: number;
      filteredRecords: number;
      trapDays: number;
      datasetLabel: string;
    }>> = { humeda: [], seca: [], dosel: [] };

    for (const r of scopedRows) {
      map[r.station.key].push({
        name: r.station.estacion,
        x: Number(r.station.trapDays.toFixed(1)),
        y:
          scatterYMetric === 'speciesRichness'
            ? r.speciesRichness
            : Number(r.rai100.toFixed(1)),
        z: Math.max(40, r.station.evaluableVideos),
        habitat: r.station.habitat,
        capturePct: r.station.captureSuccessPct,
        richness: r.speciesRichness,
        rai: r.rai100,
        filteredRecords: r.filteredRecords,
        trapDays: r.station.trapDays,
        datasetLabel: DATASET_SHORT[r.station.key],
      });
    }
    return map;
  }, [scopedRows, scatterYMetric]);

  // Table filter & sort
  const tableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = scopedRows.filter((r) => {
      if (!q) return true;
      return (
        r.station.estacion.toLowerCase().includes(q) ||
        r.station.habitat.toLowerCase().includes(q) ||
        r.diagnostic.toLowerCase().includes(q) ||
        DATASET_SHORT[r.station.key].toLowerCase().includes(q)
      );
    });

    const dir = sortAsc ? 1 : -1;
    return filtered.sort((a, b) => {
      if (sortKey === 'estacion') {
        return a.station.estacion.localeCompare(b.station.estacion, 'es', { numeric: true }) * dir;
      }
      if (sortKey === 'trapDays') return (a.station.trapDays - b.station.trapDays) * dir;
      if (sortKey === 'evaluableVideos') return (a.station.evaluableVideos - b.station.evaluableVideos) * dir;
      if (sortKey === 'captureSuccessPct')
        return (a.station.captureSuccessPct - b.station.captureSuccessPct) * dir;
      if (sortKey === 'emptyPct') return (a.emptyPct - b.emptyPct) * dir;
      if (sortKey === 'filteredRecords') return (a.filteredRecords - b.filteredRecords) * dir;
      if (sortKey === 'speciesRichness') return (a.speciesRichness - b.speciesRichness) * dir;
      if (sortKey === 'recordsPerDay') return (a.recordsPerDay - b.recordsPerDay) * dir;
      return (a.rai100 - b.rai100) * dir;
    });
  }, [scopedRows, searchQuery, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((prev) => !prev);
    else {
      setSortKey(key);
      setSortAsc(key === 'estacion');
    }
  };

  const handleExportEffectivenessCsv = () => {
    const headers = [
      'campana',
      'estacion',
      'habitat',
      'dias_trampa',
      'videos_totales',
      'videos_evaluables',
      'videos_fauna',
      'videos_vacios',
      'videos_inciertos',
      'videos_setup',
      'exito_captura_pct',
      'falsos_disparos_pct',
      'registros_filtrados',
      'riqueza_especies',
      'rai_100_dias',
      'humanos',
      'perros',
      'gatos',
      'diagnostico',
    ];
    const lines = [
      headers.join(';'),
      ...tableRows.map((r) =>
        [
          DATASET_SHORT[r.station.key],
          r.station.estacion,
          r.station.habitat,
          r.station.trapDays.toFixed(1),
          r.station.totalVideos,
          r.station.evaluableVideos,
          r.station.faunaVideos,
          r.station.emptyVideos,
          r.station.uncertainVideos,
          r.station.setupVideos,
          r.station.captureSuccessPct.toFixed(1),
          r.emptyPct.toFixed(1),
          r.filteredRecords,
          r.speciesRichness,
          r.rai100.toFixed(2),
          r.humanCount,
          r.dogCount,
          r.catCount,
          r.diagnostic,
        ]
          .map(csvEscape)
          .join(';')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `efectividad_estaciones_${scope}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const rankMetricLabel: Record<RankMetric, string> = {
    captureSuccessPct: 'Éxito de captura (%)',
    rai100: 'RAI (registros / 100 días-trampa)',
    speciesRichness: 'Riqueza de especies (S)',
    emptyPct: 'Falsos disparos / vacíos (%)',
    trapDays: 'Días-trampa efectivos',
  };

  const barChartHeight = Math.max(280, scopedRows.length * 26 + 50);

  return (
    <div className="space-y-8">
      {/* Header + Scope / Habitat Controls */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-rie-espresso">
            Efectividad de las Estaciones
          </h1>
          <p className="text-sm text-ink-secondary max-w-2xl">
            Evaluación del desempeño operativo, éxito de captura, tasa de falsos disparos y rendimiento ecológico (RAI por cada 100 días-trampa) de los {scopedRows.length} despliegues analizados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 p-1 bg-surface border border-border-hairline rounded-md"
            role="group"
            aria-label="Filtrar por campaña"
          >
            {(['general', 'humeda', 'seca', 'dosel'] as ScopeKey[]).map((key) => {
              const active = scope === key;
              return (
                <button
                  key={key}
                  onClick={() => setScope(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {key === 'general' ? 'General' : DATASET_SHORT[key]}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Filtrar por hábitat"
            value={habitatFilter}
            onChange={(e) => setHabitatFilter(e.target.value as 'Todos' | HabitatGroup)}
            className="px-3 py-2 text-xs font-medium bg-surface border border-border-hairline rounded-md text-ink-primary focus:outline-none focus:ring-2 focus:ring-rie-bark/30 cursor-pointer"
          >
            {HABITAT_OPTIONS.map((h) => (
              <option key={h} value={h}>
                {h === 'Todos' ? 'Todos los hábitats' : `Hábitat: ${h}`}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* KPI Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">Éxito de captura global</p>
          <p className="mt-2 font-display text-3xl font-bold text-forest tabular-nums">
            {kpis.captureRate.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary tabular-nums">
            {kpis.totalFauna.toLocaleString('es-BO')} con fauna de {kpis.totalEval.toLocaleString('es-BO')} evaluables
          </p>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">RAI conjunto (100 d-t)</p>
          <p className="mt-2 font-display text-3xl font-bold text-rie-espresso tabular-nums">
            {kpis.pooledRai.toFixed(1)}
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary tabular-nums">
            {kpis.totalTrapDays.toFixed(0)} días-trampa efectivos ({DATASET_LABELS[scope]})
          </p>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">Estación más efectiva</p>
          <p className="mt-2 font-display text-2xl font-bold text-rie-bark tabular-nums truncate">
            {kpis.bestBySuccess ? kpis.bestBySuccess.station.estacion : '—'}
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary tabular-nums">
            {kpis.bestBySuccess
              ? `${kpis.bestBySuccess.station.captureSuccessPct.toFixed(1)}% éxito · ${DATASET_SHORT[kpis.bestBySuccess.station.key]}`
              : 'Sin estaciones'}
            {kpis.bestByRai && kpis.bestBySuccess && kpis.bestByRai.station.id !== kpis.bestBySuccess.station.id
              ? ` · Mayor RAI: ${kpis.bestByRai.station.estacion}`
              : ''}
          </p>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">Falsos disparos (vacíos)</p>
          <p className="mt-2 font-display text-3xl font-bold text-rie-amber tabular-nums">
            {kpis.emptyRate.toFixed(1)}%
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary tabular-nums">
            {kpis.totalEmpty.toLocaleString('es-BO')} videos vacíos · {kpis.highEmptyCount} est. con alerta
          </p>
        </div>
      </section>

      {scopedRows.length === 0 ? (
        <div className="bg-surface border border-border-hairline rounded-md p-10 text-center text-sm text-ink-secondary">
          No hay estaciones que coincidan con la combinación de campaña y hábitat seleccionada.
        </div>
      ) : (
        <>
          {/* Charts Grid: Video Composition + Ranking */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Stacked Bar: Video Efficiency Composition */}
            <div className="lg:col-span-7 bg-surface border border-border-hairline rounded-md p-5 flex flex-col">
              <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-rie-espresso">
                    Composición de registros por estación
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Proporción de videos con fauna frente a disparos vacíos, inciertos y de instalación/retiro.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-0.5 bg-canvas border border-border-hairline rounded-md">
                  <button
                    onClick={() => setCompositionMode('pct')}
                    className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                      compositionMode === 'pct'
                        ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    100%
                  </button>
                  <button
                    onClick={() => setCompositionMode('abs')}
                    className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                      compositionMode === 'abs'
                        ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                        : 'text-ink-secondary hover:text-ink-primary'
                    }`}
                  >
                    Videos
                  </button>
                </div>
              </div>

              <div className="w-full" style={{ height: barChartHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={compositionData}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" horizontal={false} />
                    <XAxis
                      type="number"
                      domain={compositionMode === 'pct' ? [0, 100] : [0, 'auto']}
                      tick={{ fontSize: 11, fill: '#A3BEB9' }}
                      axisLine={{ stroke: '#1E3E42' }}
                      tickFormatter={(v) => (compositionMode === 'pct' ? `${v}%` : String(v))}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={78}
                      tick={{ fontSize: 11, fill: '#ECF4F2' }}
                      axisLine={{ stroke: '#1E3E42' }}
                    />
                    <Tooltip
                      cursor={{ fill: '#132B2E' }}
                      contentStyle={{
                        backgroundColor: '#0D1F22',
                        borderColor: '#1E3E42',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#ECF4F2',
                      }}
                      itemStyle={{ color: '#ECF4F2' }}
                      labelStyle={{ color: '#A3BEB9' }}
                      formatter={(val: unknown, name: unknown) => {
                        const labelMap: Record<string, string> = {
                          fauna: 'Con fauna',
                          vacio: 'Sin fauna (vacíos)',
                          incierto: 'Incierta / pendiente',
                          setup: 'Instalación / retiro / otro',
                        };
                        const v = Number(val);
                        return [
                          compositionMode === 'pct' ? `${v.toFixed(1)}%` : `${v} videos`,
                          labelMap[String(name)] ?? String(name),
                        ];
                      }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '11px', paddingTop: '8px', color: '#A3BEB9' }}
                      formatter={(value) => {
                        const map: Record<string, string> = {
                          fauna: 'Con fauna',
                          vacio: 'Sin fauna',
                          incierto: 'Incierta / pend.',
                          setup: 'Setup / retiro',
                        };
                        return map[value] ?? value;
                      }}
                    />
                    <Bar dataKey="fauna" stackId="a" fill="#2AD4C5" />
                    <Bar dataKey="vacio" stackId="a" fill="#F5A623" />
                    <Bar dataKey="incierto" stackId="a" fill="#F87171" />
                    <Bar dataKey="setup" stackId="a" fill="#355457" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Ranked Metric Bar Chart */}
            <div className="lg:col-span-5 bg-surface border border-border-hairline rounded-md p-5 flex flex-col">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-rie-espresso">
                    Ranking por indicador
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">{rankMetricLabel[rankMetric]}</p>
                </div>
                <select
                  aria-label="Seleccionar indicador del ranking"
                  value={rankMetric}
                  onChange={(e) => setRankMetric(e.target.value as RankMetric)}
                  className="px-2.5 py-1.5 text-xs font-medium bg-canvas border border-border-hairline rounded-md text-ink-primary focus:outline-none focus:ring-2 focus:ring-rie-bark/30 cursor-pointer shrink-0"
                >
                  <option value="captureSuccessPct">Éxito de captura (%)</option>
                  <option value="rai100">RAI / 100 días-trampa</option>
                  <option value="speciesRichness">Riqueza de especies (S)</option>
                  <option value="emptyPct">Falsos disparos (%)</option>
                  <option value="trapDays">Días-trampa efectivos</option>
                </select>
              </div>

              <div className="w-full" style={{ height: barChartHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={rankedData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: '#A3BEB9' }}
                      axisLine={{ stroke: '#1E3E42' }}
                      tickFormatter={(v) =>
                        rankMetric === 'captureSuccessPct' || rankMetric === 'emptyPct'
                          ? `${v}%`
                          : String(v)
                      }
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={78}
                      tick={{ fontSize: 11, fill: '#ECF4F2' }}
                      axisLine={{ stroke: '#1E3E42' }}
                    />
                    <Tooltip
                      cursor={{ fill: '#132B2E' }}
                      contentStyle={{
                        backgroundColor: '#0D1F22',
                        borderColor: '#1E3E42',
                        borderRadius: '6px',
                        fontSize: '12px',
                        color: '#ECF4F2',
                      }}
                      itemStyle={{ color: '#ECF4F2' }}
                      labelStyle={{ color: '#A3BEB9' }}
                      formatter={(val: unknown) => {
                        const v = Number(val);
                        const suffix =
                          rankMetric === 'captureSuccessPct' || rankMetric === 'emptyPct'
                            ? '%'
                            : rankMetric === 'trapDays'
                              ? ' d-t'
                              : rankMetric === 'speciesRichness'
                                ? ' spp.'
                                : ' reg/100d';
                        return [`${v.toFixed(rankMetric === 'speciesRichness' ? 0 : 1)}${suffix}`, rankMetricLabel[rankMetric]];
                      }}
                    />
                    <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                      {rankedData.map((entry, idx) => (
                        <Cell key={`${entry.fullLabel}-${idx}`} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 pt-3 border-t border-border-hairline flex flex-wrap items-center gap-4 text-[11px] text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-wet" /> Húmeda
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-dry" /> Seca
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-canopy" /> Dosel
                </span>
              </div>
            </div>
          </section>

          {/* Effort vs Yield Scatter Plot */}
          <section className="bg-surface border border-border-hairline rounded-md p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-rie-espresso">
                  Matriz esfuerzo vs. rendimiento
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Relación entre días-trampa efectivos y rendimiento por estación; las líneas punteadas marcan la mediana de cada eje. El tamaño de cada burbuja representa el volumen de videos evaluables.
                </p>
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-canvas border border-border-hairline rounded-md shrink-0">
                <button
                  onClick={() => setScatterYMetric('rai100')}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                    scatterYMetric === 'rai100'
                      ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  RAI / 100 d-t
                </button>
                <button
                  onClick={() => setScatterYMetric('speciesRichness')}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                    scatterYMetric === 'speciesRichness'
                      ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Riqueza (S)
                </button>
              </div>
            </div>

            <div className="w-full h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 24, bottom: 20, left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name="Días-trampa"
                    tick={{ fontSize: 11, fill: '#A3BEB9' }}
                    axisLine={{ stroke: '#1E3E42' }}
                    label={{
                      value: 'Días-trampa efectivos',
                      position: 'insideBottom',
                      offset: -10,
                      style: { fontSize: 11, fill: '#6F918B' },
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={scatterYMetric === 'speciesRichness' ? 'Riqueza' : 'RAI'}
                    tick={{ fontSize: 11, fill: '#A3BEB9' }}
                    axisLine={{ stroke: '#1E3E42' }}
                    label={{
                      value:
                        scatterYMetric === 'speciesRichness'
                          ? 'Riqueza de especies (S)'
                          : 'RAI (registros / 100 d-t)',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fontSize: 11, fill: '#6F918B' },
                    }}
                  />
                  <ZAxis type="number" dataKey="z" range={[60, 420]} name="Evaluables" />
                  <ReferenceLine
                    x={kpis.medTrapDays}
                    stroke="#6F918B"
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                  />
                  <ReferenceLine
                    y={scatterYMetric === 'speciesRichness' ? kpis.medSpecies : kpis.medRai}
                    stroke="#6F918B"
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                  />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3', stroke: '#2AD4C5' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as {
                        name: string;
                        datasetLabel: string;
                        habitat: string;
                        trapDays: number;
                        capturePct: number;
                        richness: number;
                        rai: number;
                        filteredRecords: number;
                      };
                      return (
                        <div className="bg-surface border border-border-hairline rounded-md p-3 shadow-md text-xs space-y-1">
                          <p className="font-display font-semibold text-rie-espresso">
                            {pt.name} · {pt.datasetLabel} ({pt.habitat})
                          </p>
                          <p className="text-ink-secondary tabular-nums">
                            Esfuerzo: <strong className="text-ink-primary">{pt.trapDays.toFixed(1)} d-t</strong>
                          </p>
                          <p className="text-ink-secondary tabular-nums">
                            Éxito de captura: <strong className="text-ink-primary">{pt.capturePct.toFixed(1)}%</strong>
                          </p>
                          <p className="text-ink-secondary tabular-nums">
                            RAI: <strong className="text-ink-primary">{pt.rai.toFixed(1)} reg / 100 d-t</strong> ({pt.filteredRecords} reg.)
                          </p>
                          <p className="text-ink-secondary tabular-nums">
                            Riqueza: <strong className="text-ink-primary">{pt.richness} spp.</strong>
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px', color: '#A3BEB9' }} />
                  {scatterGroups.humeda.length > 0 && (
                    <Scatter name="Época Húmeda" data={scatterGroups.humeda} fill="#2AD4C5" fillOpacity={0.9} />
                  )}
                  {scatterGroups.seca.length > 0 && (
                    <Scatter name="Época Seca" data={scatterGroups.seca} fill="#F5A623" fillOpacity={0.9} />
                  )}
                  {scatterGroups.dosel.length > 0 && (
                    <Scatter name="Dosel" data={scatterGroups.dosel} fill="#60A5FA" fillOpacity={0.9} />
                  )}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Paired Wet vs Dry Station Comparison */}
          {scope === 'general' && pairedStations.length > 0 && (
            <section className="bg-surface border border-border-hairline rounded-md p-5">
              <div className="mb-4">
                <h2 className="font-display text-base font-semibold text-rie-espresso">
                  Comparativa estacional en estaciones repetidas ({pairedStations.length})
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Estaciones con muestreo tanto en época húmeda como en época seca; Δ positivo indica mayor valor en época seca.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border-hairline text-ink-muted font-medium">
                      <th className="py-2.5 pr-4">Estación</th>
                      <th className="py-2.5 pr-4">Hábitat</th>
                      <th className="py-2.5 px-3 text-right">Éxito Húmeda</th>
                      <th className="py-2.5 px-3 text-right">Éxito Seca</th>
                      <th className="py-2.5 px-3 text-right">Δ Éxito</th>
                      <th className="py-2.5 px-3 text-right">Riqueza H / S</th>
                      <th className="py-2.5 px-3 text-right">RAI H / S</th>
                      <th className="py-2.5 pl-3 text-right">Δ RAI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-hairline/70 tabular-nums">
                    {pairedStations.map((p) => (
                      <tr key={p.estacion} className="hover:bg-surface-subtle/50 transition-colors">
                        <td className="py-2.5 pr-4 font-semibold text-rie-espresso">{p.estacion}</td>
                        <td className="py-2.5 pr-4 text-ink-secondary">{p.habitat}</td>
                        <td className="py-2.5 px-3 text-right text-wet font-medium">
                          {p.h.station.captureSuccessPct.toFixed(1)}%
                        </td>
                        <td className="py-2.5 px-3 text-right text-dry font-medium">
                          {p.s.station.captureSuccessPct.toFixed(1)}%
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold ${
                            p.deltaSuccess >= 0 ? 'text-forest' : 'text-threat'
                          }`}
                        >
                          {p.deltaSuccess >= 0 ? '+' : ''}
                          {p.deltaSuccess.toFixed(1)} pp
                        </td>
                        <td className="py-2.5 px-3 text-right text-ink-secondary">
                          {p.h.speciesRichness} / {p.s.speciesRichness}
                        </td>
                        <td className="py-2.5 px-3 text-right text-ink-secondary">
                          {p.h.rai100.toFixed(1)} / {p.s.rai100.toFixed(1)}
                        </td>
                        <td
                          className={`py-2.5 pl-3 text-right font-semibold ${
                            p.deltaRai >= 0 ? 'text-forest' : 'text-threat'
                          }`}
                        >
                          {p.deltaRai >= 0 ? '+' : ''}
                          {p.deltaRai.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Detailed Station Diagnostics Table */}
          <section className="bg-surface border border-border-hairline rounded-md p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-rie-espresso">
                  Diagnóstico operativo por estación
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Haz clic en cualquier fila para desplegar el historial por revisión, especies dominantes y alertas técnicas.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar estación o hábitat..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-border-hairline rounded-md bg-canvas text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-rie-bark/30 w-52"
                  />
                </div>
                <button
                  onClick={handleExportEffectivenessCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rie-espresso bg-surface-subtle hover:bg-border-hairline/70 border border-border-hairline rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Exportar tabla
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border-hairline text-ink-muted font-medium">
                    <th className="py-2.5 pr-3 w-7" aria-label="Expandir" />
                    <th className="py-2.5 pr-3">
                      <button
                        onClick={() => handleSort('estacion')}
                        className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                      >
                        Estación <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2">Campaña</th>
                    <th className="py-2.5 px-2">Hábitat</th>
                    <th className="py-2.5 px-2 text-right">
                      <button
                        onClick={() => handleSort('trapDays')}
                        className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                      >
                        Días-t <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button
                        onClick={() => handleSort('evaluableVideos')}
                        className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                      >
                        Evaluables <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right min-w-[110px]">
                      <button
                        onClick={() => handleSort('captureSuccessPct')}
                        className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                      >
                        % Éxito <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button
                        onClick={() => handleSort('emptyPct')}
                        className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                      >
                        % Vacíos <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button
                        onClick={() => handleSort('speciesRichness')}
                        className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                      >
                        Riqueza <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button
                        onClick={() => handleSort('rai100')}
                        className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                      >
                        RAI/100d <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="py-2.5 pl-2 text-right">Diagnóstico</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline/70 tabular-nums">
                  {tableRows.map((row) => {
                    const isOpen = expandedId === row.station.id;
                    return (
                      <FragmentRow
                        key={row.station.id}
                        row={row}
                        isOpen={isOpen}
                        onToggle={() => setExpandedId(isOpen ? null : row.station.id)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-4 border-t border-border-hairline flex items-start gap-2.5 text-xs text-ink-secondary leading-relaxed">
              <Info className="w-4 h-4 text-rie-bark shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Criterios de diagnóstico: <strong>Esfuerzo corto</strong> (&lt; 10 días-trampa),{' '}
                <strong>Falsos disparos</strong> (≥ 55% vacíos y &lt; 35% éxito),{' '}
                <strong>Óptima</strong> (≥ 45% éxito y RAI ≥ mediana de campaña),{' '}
                <strong>Baja detección</strong> (&lt; 20% éxito o RAI &lt; 40% de la mediana con ≥ 15 evaluables) y{' '}
                <strong>Estable</strong> (resto). Los valores de <strong>Riqueza</strong> y <strong>RAI/100d</strong> responden al filtro global de fauna silvestre e independencia temporal superior.
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function FragmentRow({
  row,
  isOpen,
  onToggle,
}: {
  row: StationRow;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const s = row.station;
  return (
    <>
      <tr
        onClick={onToggle}
        className={`hover:bg-surface-subtle/60 transition-colors cursor-pointer ${
          isOpen ? 'bg-surface-subtle/50' : ''
        }`}
      >
        <td className="py-2.5 pr-2 text-ink-muted">
          {isOpen ? (
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </td>
        <td className="py-2.5 pr-3 font-semibold text-rie-espresso whitespace-nowrap">
          {s.estacion}
          {s.timestampWarning && (
            <AlertTriangle
              className="w-3 h-3 text-rie-amber inline ml-1.5 -mt-0.5"
              aria-label="Advertencia de fecha"
            />
          )}
        </td>
        <td className="py-2.5 px-2 whitespace-nowrap">
          <span
            className="inline-flex items-center gap-1.5 text-ink-secondary"
            title={s.label}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: DATASET_COLORS[s.key] }}
            />
            {DATASET_SHORT[s.key]}
          </span>
        </td>
        <td className="py-2.5 px-2 text-ink-secondary whitespace-nowrap">{s.habitat}</td>
        <td className="py-2.5 px-2 text-right font-medium text-ink-primary">
          {s.trapDays.toFixed(1)}
        </td>
        <td className="py-2.5 px-2 text-right text-ink-secondary">{s.evaluableVideos}</td>
        <td className="py-2.5 px-2 text-right">
          <div className="flex items-center justify-end gap-2">
            <div className="w-12 h-1.5 bg-border-hairline rounded-full overflow-hidden hidden sm:block">
              <div
                className="h-full bg-forest rounded-full"
                style={{ width: `${Math.min(100, s.captureSuccessPct)}%` }}
              />
            </div>
            <span className="font-semibold text-ink-primary">
              {s.captureSuccessPct.toFixed(1)}%
            </span>
          </div>
        </td>
        <td
          className={`py-2.5 px-2 text-right ${
            row.emptyPct >= 55 ? 'text-rie-amber font-semibold' : 'text-ink-secondary'
          }`}
        >
          {row.emptyPct.toFixed(1)}%
        </td>
        <td className="py-2.5 px-2 text-right font-medium text-ink-primary">
          {row.speciesRichness}
        </td>
        <td className="py-2.5 px-2 text-right font-semibold text-rie-espresso">
          {row.rai100.toFixed(1)}
        </td>
        <td className="py-2.5 pl-2 text-right whitespace-nowrap">
          <span
            className={`inline-block px-2 py-0.5 text-[11px] font-medium border rounded ${DIAGNOSTIC_STYLES[row.diagnostic]}`}
          >
            {row.diagnostic}
          </span>
        </td>
      </tr>

      {isOpen && (
        <tr className="bg-canvas/70">
          <td colSpan={11} className="px-4 py-4 border-b border-border-hairline">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
              {/* Left: Diagnostics + Threats */}
              <div className="lg:col-span-4 space-y-2.5">
                <p className="font-display font-semibold text-rie-espresso">
                  Resumen operativo · {s.label}
                </p>
                <p className="text-ink-secondary leading-relaxed">{row.diagnosticNote}</p>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="bg-surface border border-border-hairline rounded px-2.5 py-2">
                    <span className="text-ink-muted block">Periodo activo</span>
                    <span className="font-medium text-ink-primary">
                      {s.dateStart} – {s.dateEnd}
                    </span>
                  </div>
                  <div className="bg-surface border border-border-hairline rounded px-2.5 py-2">
                    <span className="text-ink-muted block">Registros / día</span>
                    <span className="font-medium text-ink-primary">
                      {row.recordsPerDay.toFixed(2)} reg/d
                    </span>
                  </div>
                </div>
                {(row.humanCount > 0 || row.dogCount > 0 || row.catCount > 0) && (
                  <p className="text-ink-secondary pt-1">
                    Amenazas detectadas:{' '}
                    <span className="font-medium text-threat">{row.humanCount} humanos</span> ·{' '}
                    <span className="font-medium text-dog">{row.dogCount} perros</span> ·{' '}
                    <span className="font-medium text-cat">{row.catCount} gatos</span>
                  </p>
                )}
                {s.timestampWarning && (
                  <p className="text-rie-amber flex items-start gap-1.5 leading-snug">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{s.timestampWarning}</span>
                  </p>
                )}
                {s.coordsCorrected && (
                  <p className="text-ink-muted">
                    Nota: las coordenadas originales fueron corregidas (latitud/longitud invertidas).
                  </p>
                )}
              </div>

              {/* Middle: Revisions */}
              <div className="lg:col-span-4 space-y-2">
                <p className="font-display font-semibold text-rie-espresso">
                  Desempeño por revisión ({s.revisions.length})
                </p>
                {s.revisions.length === 0 ? (
                  <p className="text-ink-muted">Sin fechas confiables para desglosar revisiones.</p>
                ) : (
                  <div className="bg-surface border border-border-hairline rounded divide-y divide-border-hairline/70">
                    {s.revisions.map((rev) => {
                      const revPct = rev.evaluables > 0 ? (rev.conFauna / rev.evaluables) * 100 : 0;
                      return (
                        <div
                          key={rev.label}
                          className="px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-medium text-ink-primary block">{rev.label}</span>
                            <span className="text-[11px] text-ink-muted">
                              {rev.days.toFixed(1)} d-t · {rev.conFauna}/{rev.evaluables} con fauna
                            </span>
                          </div>
                          <span className="font-semibold text-forest">{revPct.toFixed(0)}%</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Top Species */}
              <div className="lg:col-span-4 space-y-2">
                <p className="font-display font-semibold text-rie-espresso">
                  Especies más frecuentes ({row.speciesRichness} spp.)
                </p>
                {row.topSpecies.length === 0 ? (
                  <p className="text-ink-muted">Sin registros bajo el filtro actual.</p>
                ) : (
                  <div className="bg-surface border border-border-hairline rounded divide-y divide-border-hairline/70">
                    {row.topSpecies.map((sp) => (
                      <div
                        key={sp.sci}
                        className="px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="italic font-medium text-ink-primary block truncate">
                            {sp.sci}
                          </span>
                          <span className="text-[11px] text-ink-muted">{sp.comun}</span>
                        </div>
                        <span className="font-semibold text-rie-espresso shrink-0">
                          {sp.count} reg.
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
