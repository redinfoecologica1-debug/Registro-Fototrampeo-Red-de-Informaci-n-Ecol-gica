import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Download,
  Info,
  Search,
} from 'lucide-react';
import type {
  CameraRecord,
  EventFilterMode,
  SpeciesSummary,
  TaxonGroup,
} from '../types/wildlife';
import {
  PORTAL_CONSERVATION_STATUS,
  RED_LIST_META,
  isConservationPriority,
  isThreatened,
  loadSdMrvIndex,
  type ConservationStatusEntry,
  type RedListCode,
  type SdMrvIndex,
  type SdMrvPriorityEntry,
} from '../utils/conservationData';

interface ConservationTabProps {
  records: CameraRecord[];
  speciesCatalog: SpeciesSummary[];
  eventMode: EventFilterMode;
}

type FilterPreset = 'priority' | 'sdmrv' | 'all';
type PortalSortKey = 'severity' | 'sdmrv' | 'records' | 'stations' | 'name';

const CHART_CATEGORIES: RedListCode[] = ['CR', 'EN', 'VU', 'NT', 'DD', 'LC', 'NE'];

function csvEscape(v: string | number): string {
  const s = String(v);
  if (/[",\n;]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function StatusBadge({
  code,
  verified = true,
  title,
}: {
  code: RedListCode;
  verified?: boolean;
  title?: string;
}) {
  const meta = RED_LIST_META[code];
  return (
    <span
      title={title ?? meta.label}
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded whitespace-nowrap ${meta.className}`}
    >
      {meta.shortLabel}
      {!verified && code !== 'NE' && (
        <span className="font-normal opacity-75" aria-label="Por confirmar en volumen oficial">
          *
        </span>
      )}
    </span>
  );
}

function SdMrvBadge({ entry }: { entry?: SdMrvPriorityEntry }) {
  if (!entry) {
    return <span className="text-ink-muted">—</span>;
  }
  return (
    <span
      title={`SD-MRV Santa Cruz · ${entry.group} · Posición #${entry.rank} de ${entry.groupTotal} · Puntaje ${entry.scorePct.toFixed(2)}%`}
      className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold border rounded whitespace-nowrap bg-[#2AD4C5]/12 text-[#2AD4C5] border-[#2AD4C5]/35 tabular-nums"
    >
      #{entry.rank}/{entry.groupTotal}
      <span className="font-normal text-[#A3BEB9]">{entry.scorePct.toFixed(1)}%</span>
    </span>
  );
}

export function ConservationTab({
  records,
  speciesCatalog,
  eventMode,
}: ConservationTabProps) {
  const [filterPreset, setFilterPreset] = useState<FilterPreset>('priority');
  const [taxonFilter, setTaxonFilter] = useState<'Todos' | TaxonGroup>('Todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [portalSort, setPortalSort] = useState<PortalSortKey>('severity');
  const [portalAsc, setPortalAsc] = useState(false);
  const [expandedSci, setExpandedSci] = useState<string | null>(null);
  const [sdMrvIndex, setSdMrvIndex] = useState<SdMrvIndex | null>(null);

  useEffect(() => {
    let active = true;
    loadSdMrvIndex().then((idx) => {
      if (active) setSdMrvIndex(idx);
    });
    return () => {
      active = false;
    };
  }, []);

  // Evaluate all wild species detected in the Jardín Botánico across the 3 criteria
  const wildSpeciesRows = useMemo(() => {
    const countsBySci = new Map<
      string,
      { total: number; h: number; s: number; d: number; stations: Set<string> }
    >();

    for (const r of records) {
      if (!r.cientifico || r.isHuman || r.isDomestic) continue;
      if (eventMode === '30m' && !r.isIndependent30m) continue;
      if (eventMode === '60m' && !r.isIndependent60m) continue;

      let b = countsBySci.get(r.cientifico);
      if (!b) {
        b = { total: 0, h: 0, s: 0, d: 0, stations: new Set() };
        countsBySci.set(r.cientifico, b);
      }
      b.total += 1;
      if (r.dataset === 'humeda') b.h += 1;
      else if (r.dataset === 'seca') b.s += 1;
      else b.d += 1;
      b.stations.add(r.estacion);
    }

    return speciesCatalog
      .filter((sp) => !sp.isHuman && !sp.isDomestic)
      .map((sp) => {
        const status: ConservationStatusEntry = PORTAL_CONSERVATION_STATUS[sp.cientifico] ?? {
          bolivia2026: 'NE',
          bolivia2026Verified: false,
          iucn: 'NE',
        };
        const sdMrv = sdMrvIndex?.bySpecies.get(sp.cientifico.toUpperCase());
        const c = countsBySci.get(sp.cientifico) ?? {
          total: 0,
          h: 0,
          s: 0,
          d: 0,
          stations: new Set<string>(),
        };
        const maxSeverity = Math.max(
          RED_LIST_META[status.bolivia2026].rank,
          RED_LIST_META[status.iucn].rank
        );
        return {
          species: sp,
          status,
          sdMrv,
          totalRecords: c.total,
          humedaRecords: c.h,
          secaRecords: c.s,
          doselRecords: c.d,
          stationCount: c.stations.size,
          maxSeverity,
          isPriority: isConservationPriority(status, sdMrv),
          isThreat: isThreatened(status.bolivia2026) || isThreatened(status.iucn),
        };
      });
  }, [records, speciesCatalog, eventMode, sdMrvIndex]);

  // Summary KPIs
  const kpis = useMemo(() => {
    const threatened = wildSpeciesRows.filter((r) => r.isThreat);
    const sdMrvMatches = wildSpeciesRows.filter((r) => Boolean(r.sdMrv));
    const ntDdOnly = wildSpeciesRows.filter(
      (r) =>
        !r.isThreat &&
        (r.status.bolivia2026 === 'NT' ||
          r.status.iucn === 'NT' ||
          r.status.bolivia2026 === 'DD' ||
          r.status.iucn === 'DD')
    );
    const priorityRows = wildSpeciesRows.filter((r) => r.isPriority);
    const priorityRecords = priorityRows.reduce((acc, r) => acc + r.totalRecords, 0);

    return {
      totalWild: wildSpeciesRows.length,
      threatenedCount: threatened.length,
      sdMrvCount: sdMrvMatches.length,
      ntDdCount: ntDdOnly.length,
      priorityCount: priorityRows.length,
      priorityRecords,
    };
  }, [wildSpeciesRows]);

  // Category distribution chart data (Bolivia 2026 vs UICN)
  const categoryChartData = useMemo(() => {
    return CHART_CATEGORIES.map((code) => ({
      categoria: code,
      'Bolivia 2026': wildSpeciesRows.filter((r) => r.status.bolivia2026 === code).length,
      UICN: wildSpeciesRows.filter((r) => r.status.iucn === code).length,
    }));
  }, [wildSpeciesRows]);

  // SD-MRV chart containing ONLY species actually recorded in the Jardín Botánico
  const sdMrvChartData = useMemo(() => {
    return wildSpeciesRows
      .filter((r): r is typeof r & { sdMrv: SdMrvPriorityEntry } => Boolean(r.sdMrv))
      .sort((a, b) => b.sdMrv.scorePct - a.sdMrv.scorePct)
      .map((r) => {
        const worstRank = Math.max(
          RED_LIST_META[r.status.bolivia2026].rank,
          RED_LIST_META[r.status.iucn].rank
        );
        const worstCode =
          Object.entries(RED_LIST_META).find(([, m]) => m.rank === worstRank)?.[0] as RedListCode | undefined;
        return {
          name: r.species.comun,
          cientifico: r.species.cientifico,
          puntaje: Number(r.sdMrv.scorePct.toFixed(2)),
          rank: r.sdMrv.rank,
          groupTotal: r.sdMrv.groupTotal,
          group: r.sdMrv.group,
          color: RED_LIST_META[worstCode ?? 'NT'].color,
        };
      });
  }, [wildSpeciesRows]);

  // Filtered & sorted unified evaluation table
  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = wildSpeciesRows.filter((r) => {
      if (filterPreset === 'priority' && !r.isPriority) return false;
      if (filterPreset === 'sdmrv' && !r.sdMrv) return false;
      if (taxonFilter !== 'Todos' && r.species.taxonGroup !== taxonFilter) return false;
      if (q) {
        return (
          r.species.cientifico.toLowerCase().includes(q) ||
          r.species.comun.toLowerCase().includes(q) ||
          r.species.familia.toLowerCase().includes(q) ||
          r.status.bolivia2026.toLowerCase().includes(q) ||
          r.status.iucn.toLowerCase().includes(q) ||
          (r.sdMrv?.group.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });

    const dir = portalAsc ? 1 : -1;
    return list.sort((a, b) => {
      if (portalSort === 'name') {
        return a.species.cientifico.localeCompare(b.species.cientifico) * dir;
      }
      if (portalSort === 'records') {
        return (a.totalRecords - b.totalRecords) * dir;
      }
      if (portalSort === 'stations') {
        return (a.stationCount - b.stationCount) * dir;
      }
      if (portalSort === 'sdmrv') {
        const sa = a.sdMrv?.scorePct ?? -1;
        const sb = b.sdMrv?.scorePct ?? -1;
        if (sa !== sb) return (sa - sb) * dir;
        return (a.maxSeverity - b.maxSeverity) * dir;
      }
      if (a.maxSeverity !== b.maxSeverity) {
        return (a.maxSeverity - b.maxSeverity) * dir;
      }
      const sa = a.sdMrv?.scorePct ?? -1;
      const sb = b.sdMrv?.scorePct ?? -1;
      if (sa !== sb) return sb - sa;
      return b.totalRecords - a.totalRecords;
    });
  }, [wildSpeciesRows, filterPreset, taxonFilter, searchTerm, portalSort, portalAsc]);

  const handleSort = (key: PortalSortKey) => {
    if (portalSort === key) setPortalAsc((p) => !p);
    else {
      setPortalSort(key);
      setPortalAsc(key === 'name');
    }
  };

  const exportCsv = () => {
    const headers = [
      'nombre_cientifico',
      'nombre_comun',
      'taxon',
      'bolivia_2026',
      'bolivia_2026_verificado',
      'uicn',
      'sd_mrv_grupo',
      'sd_mrv_posicion',
      'sd_mrv_total_grupo',
      'sd_mrv_puntaje_pct',
      'cites',
      'registros_total',
      'humeda',
      'seca',
      'dosel',
      'estaciones',
      'rol_conservacion',
      'amenazas',
    ];
    const lines = [
      headers.join(';'),
      ...filteredRows.map((r) =>
        [
          r.species.cientifico,
          r.species.comun,
          r.species.taxonGroup,
          r.status.bolivia2026,
          r.status.bolivia2026Verified ? 'Sí' : 'Por confirmar',
          r.status.iucn,
          r.sdMrv?.group ?? '',
          r.sdMrv?.rank ?? '',
          r.sdMrv?.groupTotal ?? '',
          r.sdMrv ? r.sdMrv.scorePct.toFixed(2) : '',
          r.status.cites ?? '',
          r.totalRecords,
          r.humedaRecords,
          r.secaRecords,
          r.doselRecords,
          r.stationCount,
          r.status.priorityRole ?? '',
          r.status.keyThreats ?? '',
        ]
          .map(csvEscape)
          .join(';')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'conservacion_jb_bolivia2026_uicn_sdmrv.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-rie-espresso">
          Conservación y Priorización de Fauna
        </h1>
        <p className="text-sm text-ink-secondary max-w-3xl">
          Evaluación integrada de las {kpis.totalWild} especies silvestres registradas en el Jardín Botánico bajo tres marcos oficiales: el <strong>Libro Rojo de Vertebrados de Bolivia (2026)</strong>, la <strong>Lista Roja de la UICN</strong> y el <strong>SD-MRV de Santa Cruz</strong> (Anexo 3: especies indicadoras de monitoreo).
        </p>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">Amenazadas (CR / EN / VU)</p>
          <p className="mt-2 font-display text-3xl font-bold text-threat tabular-nums">
            {kpis.threatenedCount}
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Según Bolivia 2026 y/o UICN
          </p>
        </div>
        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">Prioritarias SD-MRV Santa Cruz</p>
          <p className="mt-2 font-display text-3xl font-bold text-rie-bark tabular-nums">
            {kpis.sdMrvCount}
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Presentes en las {sdMrvIndex?.totalMatrixSpecies ?? 86} spp. del Anexo 3
          </p>
        </div>
        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">NT / Datos Insuficientes (DD)</p>
          <p className="mt-2 font-display text-3xl font-bold text-canopy tabular-nums">
            {kpis.ntDdCount}
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary">
            Vigilancia e investigación prioritaria
          </p>
        </div>
        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <p className="text-xs font-medium text-ink-muted">Registros prioritarios</p>
          <p className="mt-2 font-display text-3xl font-bold text-rie-espresso tabular-nums">
            {kpis.priorityRecords.toLocaleString('es-BO')}
          </p>
          <p className="mt-1.5 text-xs text-ink-secondary">
            {kpis.priorityCount} de {kpis.totalWild} taxones silvestres
          </p>
        </div>
      </section>

      {/* Dual Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-surface border border-border-hairline rounded-md p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-rie-espresso">
              Categorías de amenaza en la fauna registrada
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Comparación entre el Libro Rojo de Vertebrados de Bolivia (2026) y la Lista Roja global de la UICN.
            </p>
          </div>
          <div className="w-full h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" vertical={false} />
                <XAxis dataKey="categoria" tick={{ fontSize: 12, fill: '#ECF4F2' }} axisLine={{ stroke: '#1E3E42' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#A3BEB9' }} axisLine={{ stroke: '#1E3E42' }} />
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
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#A3BEB9' }} />
                <Bar dataKey="Bolivia 2026" fill="#F5A623" radius={[3, 3, 0, 0]} />
                <Bar dataKey="UICN" fill="#2AD4C5" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-surface border border-border-hairline rounded-md p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-rie-espresso">
              Especies del Jardín en el SD-MRV ({sdMrvChartData.length})
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Puntaje ponderado oficial (Anexo 3 Santa Cruz) de las especies detectadas en cámaras trampa.
            </p>
          </div>
          <div className="w-full h-[270px]">
            {sdMrvChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-ink-muted">
                Cargando índices SD-MRV...
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sdMrvChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 70]}
                    tick={{ fontSize: 11, fill: '#A3BEB9' }}
                    axisLine={{ stroke: '#1E3E42' }}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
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
                    formatter={(
                      val: unknown,
                      _name: unknown,
                      item: { payload?: { group?: string; rank?: number; groupTotal?: number } }
                    ) => [
                      `${Number(val).toFixed(2)}%`,
                      `${item.payload?.group ?? ''} (#${item.payload?.rank ?? '—'}/${item.payload?.groupTotal ?? '—'})`,
                    ]}
                  />
                  <Bar dataKey="puntaje" radius={[0, 4, 4, 0]}>
                    {sdMrvChartData.map((entry) => (
                      <Cell key={entry.cientifico} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      {/* Unified Evaluation Table */}
      <section className="bg-surface border border-border-hairline rounded-md p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-rie-espresso">
              Evaluación por especie (Bolivia 2026 · UICN · SD-MRV Santa Cruz)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Haz clic en cualquier fila para consultar las notas del volumen nacional, rol ecológico, posición SD-MRV y presiones principales.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1 p-0.5 bg-canvas border border-border-hairline rounded-md"
              role="group"
              aria-label="Filtro de prioridad"
            >
              <button
                onClick={() => setFilterPreset('priority')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors whitespace-nowrap ${
                  filterPreset === 'priority'
                    ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Prioritarias ({kpis.priorityCount})
              </button>
              <button
                onClick={() => setFilterPreset('sdmrv')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors whitespace-nowrap ${
                  filterPreset === 'sdmrv'
                    ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                SD-MRV ({kpis.sdMrvCount})
              </button>
              <button
                onClick={() => setFilterPreset('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer transition-colors whitespace-nowrap ${
                  filterPreset === 'all'
                    ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Todas ({kpis.totalWild})
              </button>
            </div>

            <select
              aria-label="Filtrar por taxón"
              value={taxonFilter}
              onChange={(e) => setTaxonFilter(e.target.value as 'Todos' | TaxonGroup)}
              className="px-2.5 py-1.5 text-xs font-medium bg-canvas border border-border-hairline rounded-md text-ink-primary cursor-pointer"
            >
              <option value="Todos">Todos los taxones</option>
              <option value="Mamíferos">Mamíferos</option>
              <option value="Aves">Aves</option>
              <option value="Reptiles">Reptiles</option>
            </select>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar especie o criterio..."
                className="pl-8 pr-3 py-1.5 text-xs border border-border-hairline rounded-md bg-canvas text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-rie-bark/30 w-48"
              />
            </div>

            <button
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rie-espresso bg-surface-subtle hover:bg-border-hairline/70 border border-border-hairline rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Exportar CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border-hairline text-ink-muted font-medium">
                <th className="py-2.5 pr-2 w-7" aria-label="Expandir" />
                <th className="py-2.5 pr-3">
                  <button
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                  >
                    Especie <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-2">Taxón</th>
                <th className="py-2.5 px-2">
                  <button
                    onClick={() => handleSort('severity')}
                    className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                  >
                    Bolivia 2026 <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-2">UICN</th>
                <th className="py-2.5 px-2">
                  <button
                    onClick={() => handleSort('sdmrv')}
                    className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                  >
                    SD-MRV SCZ <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-2">CITES</th>
                <th className="py-2.5 px-2 text-right">
                  <button
                    onClick={() => handleSort('records')}
                    className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                  >
                    Registros <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-2.5 px-2 text-right">H / S / D</th>
                <th className="py-2.5 pl-2 text-right">
                  <button
                    onClick={() => handleSort('stations')}
                    className="inline-flex items-center gap-1 hover:text-ink-primary cursor-pointer"
                  >
                    Estaciones <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline/70 tabular-nums">
              {filteredRows.map((row) => {
                const isOpen = expandedSci === row.species.cientifico;
                return (
                  <PortalSpeciesRow
                    key={row.species.cientifico}
                    row={row}
                    isOpen={isOpen}
                    onToggle={() =>
                      setExpandedSci(isOpen ? null : row.species.cientifico)
                    }
                  />
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pt-4 border-t border-border-hairline flex items-start gap-2.5 text-xs text-ink-secondary leading-relaxed">
          <Info className="w-4 h-4 text-rie-bark shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Cada especie se evalúa con tres referencias: <strong>Libro Rojo de Vertebrados de Bolivia (2026)</strong>, <strong>Lista Roja UICN</strong> y la columna <strong>SD-MRV SCZ</strong> (posición dentro del grupo y puntaje ponderado del <em>Sistema Departamental de Monitoreo, Reporte y Verificación de Santa Cruz — Anexo 3</em>, contrastado internamente contra sus {sdMrvIndex?.totalsByGroup.Aves ?? 21} aves, {sdMrvIndex?.totalsByGroup.Mamíferos ?? 30} mamíferos y {sdMrvIndex?.totalsByGroup['Anfibios y Reptiles'] ?? 35} anfibios/reptiles priorizados). El asterisco (<strong>*</strong>) marca fichas nacionales de referencia general por confirmar en el volumen impreso 2026.
          </p>
        </div>
      </section>
    </div>
  );
}

function PortalSpeciesRow({
  row,
  isOpen,
  onToggle,
}: {
  row: {
    species: SpeciesSummary;
    status: ConservationStatusEntry;
    sdMrv?: SdMrvPriorityEntry;
    totalRecords: number;
    humedaRecords: number;
    secaRecords: number;
    doselRecords: number;
    stationCount: number;
  };
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { species, status, sdMrv } = row;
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
        <td className="py-2.5 pr-3">
          <span className="italic font-semibold text-rie-espresso block">{species.cientifico}</span>
          <span className="text-[11px] text-ink-muted">{species.comun}</span>
        </td>
        <td className="py-2.5 px-2 text-ink-secondary whitespace-nowrap">{species.taxonGroup}</td>
        <td className="py-2.5 px-2">
          <StatusBadge
            code={status.bolivia2026}
            verified={status.bolivia2026Verified}
            title={status.boliviaNote ?? RED_LIST_META[status.bolivia2026].label}
          />
        </td>
        <td className="py-2.5 px-2">
          <StatusBadge code={status.iucn} title={status.iucnNote ?? RED_LIST_META[status.iucn].label} />
        </td>
        <td className="py-2.5 px-2">
          <SdMrvBadge entry={sdMrv} />
        </td>
        <td className="py-2.5 px-2 text-ink-secondary whitespace-nowrap">
          {status.cites ?? '—'}
        </td>
        <td className="py-2.5 px-2 text-right font-semibold text-ink-primary">
          {row.totalRecords}
        </td>
        <td className="py-2.5 px-2 text-right text-ink-secondary whitespace-nowrap">
          <span className="text-wet">{row.humedaRecords}</span> /{' '}
          <span className="text-dry">{row.secaRecords}</span> /{' '}
          <span className="text-canopy">{row.doselRecords}</span>
        </td>
        <td className="py-2.5 pl-2 text-right font-medium text-ink-primary">{row.stationCount}</td>
      </tr>

      {isOpen && (
        <tr className="bg-canvas/70">
          <td colSpan={10} className="px-4 py-3.5 border-b border-border-hairline text-xs">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <p className="font-semibold text-rie-espresso mb-1">
                  Libro Rojo de Bolivia (2026)
                </p>
                <p className="text-ink-secondary leading-relaxed">
                  {status.boliviaNote ??
                    `${RED_LIST_META[status.bolivia2026].label} (${status.bolivia2026}). Confirmar detalle de ficha en el volumen oficial 2026.`}
                </p>
              </div>
              <div>
                <p className="font-semibold text-rie-espresso mb-1">UICN y rol ecológico</p>
                <p className="text-ink-secondary leading-relaxed">
                  {status.iucnNote ?? `${RED_LIST_META[status.iucn].label} (${status.iucn}) a nivel global.`}
                  {status.priorityRole ? ` · ${status.priorityRole}.` : ''}
                  {status.keyThreats ? ` Presiones: ${status.keyThreats}` : ''}
                </p>
              </div>
              <div>
                <p className="font-semibold text-rie-espresso mb-1">
                  SD-MRV Santa Cruz (Anexo 3)
                </p>
                <p className="text-ink-secondary leading-relaxed">
                  {sdMrv ? (
                    <>
                      Especie priorizada en el grupo <strong>{sdMrv.group}</strong> (posición{' '}
                      <strong>#{sdMrv.rank} de {sdMrv.groupTotal}</strong>, N.º {sdMrv.sourceId}) con un puntaje ponderado de{' '}
                      <strong>{sdMrv.scorePct.toFixed(2)}%</strong>.
                    </>
                  ) : (
                    'No figura en la lista de 86 especies indicadoras priorizadas del SD-MRV Santa Cruz (Anexo 3).'
                  )}
                </p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
