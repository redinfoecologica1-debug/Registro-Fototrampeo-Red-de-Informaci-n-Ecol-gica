import { useMemo, useState } from 'react';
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
import { ChevronDown, ChevronUp, Info, Search, Users } from 'lucide-react';
import type {
  CameraRecord,
  CampaignSummary,
  EventFilterMode,
  KmlBoundary,
  SpeciesSummary,
  StationSummary,
  TaxonGroup,
} from '../types/wildlife';
import { LOGOS } from '../utils/dataLoader';

interface OverviewTabProps {
  records: CameraRecord[];
  stations: StationSummary[];
  campaigns: CampaignSummary[];
  speciesCatalog: SpeciesSummary[];
  kml: KmlBoundary;
  includeHumans: boolean;
  eventMode: EventFilterMode;
  skippedControlRows: number;
}

const TAXON_COLORS: Record<TaxonGroup, string> = {
  Mamíferos: '#2AD4C5', // Luminous aqua-teal (matching hero video)
  Aves: '#F5A623', // Glowing amber-gold
  Reptiles: '#A78BFA', // Soft violet
};

const DATASET_COLORS = {
  humeda: '#2AD4C5',
  seca: '#F5A623',
  dosel: '#60A5FA',
};

const HERO_VIDEO_URL =
  '/assets/aistudio/RIE_Curva_acumulacion_fototrampeo_propio_2026_e258ff27.mp4';

const PORTAL_AUTHORS =
  'Rosely Lijerón, Adalberto A. Rojas Llanos & Franco O. Echenique-Robles';

export function OverviewTab({
  records,
  stations,
  campaigns,
  speciesCatalog,
  kml,
  includeHumans,
  eventMode,
  skippedControlRows,
}: OverviewTabProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [taxonFilter, setTaxonFilter] = useState<'Todos' | TaxonGroup>('Todos');
  const [datasetFilter, setDatasetFilter] = useState<'Todos' | 'humeda' | 'seca' | 'dosel'>('Todos');
  const [showAllStations, setShowAllStations] = useState(false);

  const isIncluded = (r: CameraRecord) => includeHumans || (!r.isHuman && !r.isDomestic);

  const activeSpecies = useMemo(
    () => speciesCatalog.filter((s) => includeHumans || (!s.isHuman && !s.isDomestic)),
    [speciesCatalog, includeHumans]
  );

  const uniqueStationCount = useMemo(
    () => new Set(stations.map((s) => s.estacion)).size,
    [stations]
  );

  const totalTrapDays = useMemo(
    () => campaigns.reduce((acc, c) => acc + c.trapDays, 0),
    [campaigns]
  );
  const totalVideos = useMemo(
    () => campaigns.reduce((acc, c) => acc + c.totalVideos, 0),
    [campaigns]
  );
  const totalEvaluables = useMemo(
    () => campaigns.reduce((acc, c) => acc + c.evaluableVideos, 0),
    [campaigns]
  );
  const totalFaunaVideos = useMemo(
    () =>
      records.filter((r) => {
        if (!r.videoConFauna || !r.cientifico) return false;
        return isIncluded(r);
      }).length,
    [records, includeHumans]
  );

  const totalActiveDetections = useMemo(
    () =>
      activeSpecies.reduce((acc, s) => {
        if (eventMode === '30m') return acc + s.independent30m;
        if (eventMode === '60m') return acc + s.independent60m;
        return acc + s.totalRecords;
      }, 0),
    [activeSpecies, eventMode]
  );

  const taxonStats = useMemo(() => {
    const groups: TaxonGroup[] = ['Mamíferos', 'Aves', 'Reptiles'];
    return groups.map((group) => {
      const inGroup = activeSpecies.filter((s) => s.taxonGroup === group);
      return {
        grupo: group,
        total: inGroup.length,
        humeda: inGroup.filter((s) => s.humedaRecords > 0).length,
        seca: inGroup.filter((s) => s.secaRecords > 0).length,
        dosel: inGroup.filter((s) => s.doselRecords > 0).length,
        registros: inGroup.reduce((acc, s) => {
          if (eventMode === '30m') return acc + s.independent30m;
          if (eventMode === '60m') return acc + s.independent60m;
          return acc + s.totalRecords;
        }, 0),
        color: TAXON_COLORS[group],
      };
    });
  }, [activeSpecies, eventMode]);

  const speciesByScope = useMemo(() => {
    const humeda = activeSpecies.filter((s) => s.humedaRecords > 0);
    const seca = activeSpecies.filter((s) => s.secaRecords > 0);
    const dosel = activeSpecies.filter((s) => s.doselRecords > 0);
    const sotobosqueSet = new Set([...humeda, ...seca].map((s) => s.cientifico));
    const exclusiveDosel = dosel.filter((s) => !sotobosqueSet.has(s.cientifico)).length;
    const sharedHumedaSeca = humeda.filter((s) => s.secaRecords > 0).length;

    return {
      total: activeSpecies.length,
      humeda: humeda.length,
      seca: seca.length,
      dosel: dosel.length,
      exclusiveDosel,
      sharedHumedaSeca,
    };
  }, [activeSpecies]);

  const effortChartData = useMemo(
    () =>
      campaigns.map((c) => ({
        name: c.shortLabel,
        estaciones: c.stationCount,
        diasTrampa: Number(c.trapDays.toFixed(1)),
        color: c.color,
      })),
    [campaigns]
  );

  const speciesChartData = useMemo(
    () => [
      {
        estrato: 'General',
        Mamíferos: activeSpecies.filter((s) => s.taxonGroup === 'Mamíferos').length,
        Aves: activeSpecies.filter((s) => s.taxonGroup === 'Aves').length,
        Reptiles: activeSpecies.filter((s) => s.taxonGroup === 'Reptiles').length,
      },
      {
        estrato: 'Época Húmeda',
        Mamíferos: activeSpecies.filter((s) => s.taxonGroup === 'Mamíferos' && s.humedaRecords > 0).length,
        Aves: activeSpecies.filter((s) => s.taxonGroup === 'Aves' && s.humedaRecords > 0).length,
        Reptiles: activeSpecies.filter((s) => s.taxonGroup === 'Reptiles' && s.humedaRecords > 0).length,
      },
      {
        estrato: 'Época Seca',
        Mamíferos: activeSpecies.filter((s) => s.taxonGroup === 'Mamíferos' && s.secaRecords > 0).length,
        Aves: activeSpecies.filter((s) => s.taxonGroup === 'Aves' && s.secaRecords > 0).length,
        Reptiles: activeSpecies.filter((s) => s.taxonGroup === 'Reptiles' && s.secaRecords > 0).length,
      },
      {
        estrato: 'Dosel',
        Mamíferos: activeSpecies.filter((s) => s.taxonGroup === 'Mamíferos' && s.doselRecords > 0).length,
        Aves: activeSpecies.filter((s) => s.taxonGroup === 'Aves' && s.doselRecords > 0).length,
        Reptiles: activeSpecies.filter((s) => s.taxonGroup === 'Reptiles' && s.doselRecords > 0).length,
      },
    ],
    [activeSpecies]
  );

  const filteredSpecies = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeSpecies.filter((s) => {
      if (taxonFilter !== 'Todos' && s.taxonGroup !== taxonFilter) return false;
      if (datasetFilter === 'humeda' && s.humedaRecords === 0) return false;
      if (datasetFilter === 'seca' && s.secaRecords === 0) return false;
      if (datasetFilter === 'dosel' && s.doselRecords === 0) return false;
      if (
        q &&
        !s.cientifico.toLowerCase().includes(q) &&
        !s.comun.toLowerCase().includes(q) &&
        !s.familia.toLowerCase().includes(q) &&
        !s.orden.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeSpecies, searchTerm, taxonFilter, datasetFilter]);

  const threatSummary = useMemo(() => {
    const h = speciesCatalog.find((s) => s.threatType === 'human')?.totalRecords ?? 0;
    const d = speciesCatalog.find((s) => s.threatType === 'dog')?.totalRecords ?? 0;
    const c = speciesCatalog.find((s) => s.threatType === 'cat')?.totalRecords ?? 0;
    return { h, d, c };
  }, [speciesCatalog]);

  const eventLabel =
    eventMode === '30m'
      ? 'Eventos ind. (30 min)'
      : eventMode === '60m'
      ? 'Eventos ind. (60 min)'
      : 'Registros totales';

  return (
    <div className="space-y-8">
      {/* Hero showcase: larger institutional logos, authors panel, enlarged KPIs + autoplaying accumulation video */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch pb-6 border-b border-border-hairline">
        {/* Left column: Logos, Title, Authors & 2×2 Enlarged Initial KPIs */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            {/* Larger dual institutional logo lockup */}
            <div className="flex flex-wrap items-center gap-5 bg-surface border border-border-hairline rounded-md px-5 py-4">
              <div className="flex items-center gap-4 shrink-0">
                <img
                  src={LOGOS.jardinBotanico}
                  alt="Jardín Botánico Municipal Santa Cruz"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg object-cover border border-border-hairline shadow-xs shrink-0"
                />
                <div className="h-16 sm:h-20 w-px bg-border-hairline shrink-0" aria-hidden="true" />
                <img
                  src={LOGOS.rie}
                  alt="Red de Información Ecológica"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-contain bg-[#ECF4F2]/95 p-1.5 shrink-0"
                />
              </div>
              <div className="min-w-[200px] flex-1">
                <p className="text-xs font-mono text-ink-muted mb-1">
                  Santa Cruz de la Sierra, Bolivia · {kml.areaHa.toFixed(2).replace('.', ',')} ha · Sotobosque y dosel
                </p>
                <h1 className="font-display text-2xl sm:text-3xl xl:text-[2.15rem] font-bold tracking-tight text-rie-espresso leading-tight [text-wrap:balance]">
                  Portal de fauna del Jardín Botánico Municipal
                </h1>
              </div>
            </div>

            <p className="text-sm sm:text-[15px] text-ink-secondary leading-relaxed">
              Base de datos completa de monitoreo con cámaras trampa: {campaigns[0]?.stationCount ?? 11} estaciones en época húmeda, {campaigns[1]?.stationCount ?? 13} en época seca y 1 estación de dosel (BOT5).
            </p>

            {/* Authors credit window */}
            <div className="bg-surface border border-border-hairline border-l-4 border-l-rie-bark rounded-md px-4 py-3 flex items-start sm:items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-surface-subtle border border-border-hairline flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-rie-bark" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">
                  Autores
                </p>
                <p className="font-display text-sm sm:text-[15px] font-semibold text-rie-espresso leading-snug">
                  {PORTAL_AUTHORS}
                </p>
              </div>
            </div>
          </div>

          {/* Enlarged 2×2 Primary KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-surface border border-border-hairline rounded-md p-6">
              <div className="text-xs sm:text-sm text-ink-muted font-medium">
                Esfuerzo total de muestreo
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-4xl font-mono font-bold tabular-nums text-rie-espresso">
                  {totalTrapDays.toFixed(1).replace('.', ',')}
                </span>
                <span className="text-sm font-mono text-ink-muted">días-trampa</span>
              </div>
              <p className="mt-2 text-xs sm:text-sm text-ink-secondary tabular-nums">
                {uniqueStationCount} estaciones únicas · {stations.length} despliegues
              </p>
            </div>

            <div className="bg-surface border border-border-hairline rounded-md p-6">
              <div className="text-xs sm:text-sm text-ink-muted font-medium">
                Videos evaluables
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-4xl font-mono font-bold tabular-nums text-rie-espresso">
                  {totalEvaluables.toLocaleString('es-BO')}
                </span>
                <span className="text-sm font-mono text-ink-muted">
                  / {totalVideos.toLocaleString('es-BO')}
                </span>
              </div>
              <p className="mt-2 text-xs sm:text-sm text-ink-secondary tabular-nums">
                {totalFaunaVideos.toLocaleString('es-BO')} con fauna (
                {totalEvaluables > 0
                  ? ((totalFaunaVideos / totalEvaluables) * 100).toFixed(1).replace('.', ',')
                  : '0'}
                %)
              </p>
            </div>

            <div className="bg-surface border border-border-hairline rounded-md p-6">
              <div className="text-xs sm:text-sm text-ink-muted font-medium">
                Riqueza total de especies
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-4xl font-mono font-bold tabular-nums text-forest">
                  {speciesByScope.total}
                </span>
                <span className="text-sm font-mono text-ink-muted">
                  {includeHumans ? 'taxones totales' : 'taxones silvestres'}
                </span>
              </div>
              <p className="mt-2 text-xs sm:text-sm text-ink-secondary tabular-nums">
                Húmeda {speciesByScope.humeda} · Seca {speciesByScope.seca} · Dosel {speciesByScope.dosel}
              </p>
            </div>

            <div className="bg-surface border border-border-hairline rounded-md p-6">
              <div className="text-xs sm:text-sm text-ink-muted font-medium">
                Detecciones analizadas
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-4xl font-mono font-bold tabular-nums text-rie-bark">
                  {totalActiveDetections.toLocaleString('es-BO')}
                </span>
                <span className="text-sm font-mono text-ink-muted">
                  {eventLabel.toLowerCase()}
                </span>
              </div>
              <p className="mt-2 text-xs sm:text-sm text-ink-secondary tabular-nums">
                Amenazas: {threatSummary.h} hum. · {threatSummary.d} perros · {threatSummary.c} gatos
              </p>
            </div>
          </div>
        </div>

        {/* Right column: Autoplaying vertical species accumulation video */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col bg-surface border border-border-hairline rounded-md overflow-hidden">
          <div className="px-4 py-2.5 bg-surface-subtle/80 border-b border-border-hairline flex items-center justify-between gap-2">
            <span className="font-display text-xs font-semibold text-rie-espresso">
              Curva animada de acumulación · 2026
            </span>
            <span className="text-[11px] font-mono text-ink-muted">RIE</span>
          </div>
          <div className="flex-1 bg-[#071416] flex items-center justify-center p-2">
            <video
              src={HERO_VIDEO_URL}
              autoPlay
              loop
              muted
              playsInline
              controls
              preload="metadata"
              aria-label="Video animado de acumulación de especies en el Jardín Botánico 2026"
              className="w-full max-w-[330px] aspect-[9/16] max-h-[580px] object-contain rounded-sm"
            />
          </div>
          <p className="px-4 py-2.5 text-[11px] text-ink-muted bg-canvas/70 border-t border-border-hairline leading-snug">
            Reproducción automática en silencio. Usa los controles del reproductor para activar el audio o pausar.
          </p>
        </div>
      </section>

      {/* Sampling Effort Section */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-surface border border-border-hairline rounded-md p-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-rie-espresso">
                Esfuerzo de muestreo por época y estrato
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Resumen agregado por campaña y comparativa entre sotobosque y cámara de dosel.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-border-hairline text-left text-xs font-medium text-ink-muted">
                  <th className="py-2.5 pr-4">Campaña / Estrato</th>
                  <th className="py-2.5 px-2 text-right">Est.</th>
                  <th className="py-2.5 px-3">Periodo</th>
                  <th className="py-2.5 px-3 text-right">Días-trampa</th>
                  <th className="py-2.5 px-2 text-right">Evaluables</th>
                  <th className="py-2.5 px-2 text-right">Con fauna</th>
                  <th className="py-2.5 px-2 text-right">Taxones</th>
                  <th className="py-2.5 pl-2 text-right">Éxito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {campaigns.map((c) => {
                  const cFauna = records.filter(
                    (r) => r.dataset === c.key && r.videoConFauna && r.cientifico && isIncluded(r)
                  ).length;
                  const cSpecies = activeSpecies.filter((sp) => {
                    if (c.key === 'humeda') return sp.humedaRecords > 0;
                    if (c.key === 'seca') return sp.secaRecords > 0;
                    return sp.doselRecords > 0;
                  }).length;
                  const successPct = c.evaluableVideos > 0 ? (cFauna / c.evaluableVideos) * 100 : 0;

                  return (
                    <tr key={c.key} className="hover:bg-surface-subtle/60 transition-colors">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-ink-primary flex items-center gap-2 whitespace-nowrap">
                          <span
                            className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: c.color }}
                            aria-hidden="true"
                          />
                          {c.shortLabel}
                        </div>
                        <div className="text-xs text-ink-muted font-mono mt-0.5 pl-4">
                          {c.stratum}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-primary font-medium">
                        {c.stationCount}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono text-ink-secondary whitespace-nowrap">
                        {c.dateStart} — {c.dateEnd}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-ink-primary">
                        {c.trapDays.toFixed(1).replace('.', ',')}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-secondary">
                        {c.evaluableVideos.toLocaleString('es-BO')}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-primary font-medium">
                        {cFauna.toLocaleString('es-BO')}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-primary font-medium">
                        {cSpecies}
                      </td>
                      <td className="py-3 pl-2 text-right font-mono tabular-nums text-ink-secondary">
                        {successPct.toFixed(1).replace('.', ',')}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border-hairline font-medium bg-surface-subtle/60">
                  <td className="py-3 pr-4 text-rie-espresso">Total general</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-rie-espresso">
                    {uniqueStationCount}
                  </td>
                  <td className="py-3 px-3 text-xs font-mono text-ink-muted">Ene — Dic 2026</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-rie-espresso">
                    {totalTrapDays.toFixed(1).replace('.', ',')}
                  </td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-rie-espresso">
                    {totalEvaluables.toLocaleString('es-BO')}
                  </td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-rie-espresso">
                    {totalFaunaVideos.toLocaleString('es-BO')}
                  </td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-rie-espresso">
                    {speciesByScope.total}
                  </td>
                  <td className="py-3 pl-2 text-right font-mono tabular-nums text-rie-espresso">
                    {totalEvaluables > 0
                      ? `${((totalFaunaVideos / totalEvaluables) * 100).toFixed(1).replace('.', ',')}%`
                      : '0%'}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-4 pt-4 border-t border-border-hairline flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-ink-secondary leading-relaxed">
              <Info className="w-4 h-4 text-rie-bark shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Los días-trampa fusionan revisiones solapadas y excluyen relojes reiniciados (registros de 2026 sin día/hora exactos) y fechas estimadas. Se omitieron {skippedControlRows} filas de resumen de la hoja Control de época seca y se corrigió la latitud/longitud invertida de CHA2 (época húmeda).
              </p>
            </div>
            <button
              onClick={() => setShowAllStations((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-rie-bark hover:text-rie-espresso whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showAllStations ? 'Ocultar detalle por estación' : `Ver las ${stations.length} estaciones`}
              {showAllStations ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="xl:col-span-5 bg-surface border border-border-hairline rounded-md p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold text-rie-espresso">
              Esfuerzo activo (días-trampa)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Días efectivos acumulados por campaña y estrato.
            </p>
          </div>
          <div className="flex-1 min-h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={effortChartData} margin={{ top: 8, right: 16, left: -8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: '#A3BEB9' }}
                  axisLine={{ stroke: '#1E3E42' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: '#6F918B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#132B2E' }}
                  contentStyle={{
                    backgroundColor: '#0D1F22',
                    borderColor: '#1E3E42',
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#ECF4F2',
                  }}
                  itemStyle={{ color: '#ECF4F2' }}
                  labelStyle={{ color: '#A3BEB9' }}
                  formatter={(value) => [`${Number(value).toFixed(1).replace('.', ',')} días`, 'Esfuerzo']}
                />
                <Bar dataKey="diasTrampa" radius={[4, 4, 0, 0]} maxBarSize={64}>
                  {effortChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Expandable station-by-station effort table */}
      {showAllStations && (
        <section className="bg-surface border border-border-hairline rounded-md p-6">
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold text-rie-espresso">
              Detalle de esfuerzo por estación ({stations.length} despliegues)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Estaciones normalizadas por hoja de origen, ambiente, días-trampa efectivos y éxito de captura.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-border-hairline text-left font-medium text-ink-muted">
                  <th className="py-2 pr-3">Estación</th>
                  <th className="py-2 px-2">Campaña</th>
                  <th className="py-2 px-2">Ambiente</th>
                  <th className="py-2 px-2">Periodo</th>
                  <th className="py-2 px-2 text-right">Días-trampa</th>
                  <th className="py-2 px-2 text-right">Evaluables</th>
                  <th className="py-2 px-2 text-right">Con fauna</th>
                  <th className="py-2 px-2 text-right">Taxones</th>
                  <th className="py-2 pl-2 text-right">Éxito</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {stations.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="py-2.5 pr-3 font-mono font-medium text-rie-espresso whitespace-nowrap">
                      {s.estacion}
                      {s.coordsCorrected && (
                        <span className="ml-1.5 font-sans text-[10px] text-rie-bark">coord. corregida</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 whitespace-nowrap">
                      <span
                        className="inline-block w-2 h-2 rounded-sm mr-1.5 align-middle"
                        style={{ backgroundColor: s.color }}
                        aria-hidden="true"
                      />
                      {s.shortLabel}
                    </td>
                    <td className="py-2.5 px-2 text-ink-secondary">{s.habitat}</td>
                    <td className="py-2.5 px-2 font-mono text-ink-muted whitespace-nowrap">
                      {s.dateStart} — {s.dateEnd}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink-primary">
                      {s.trapDays.toFixed(1).replace('.', ',')}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink-secondary">
                      {s.evaluableVideos}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink-primary font-medium">
                      {s.faunaVideos}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink-primary">
                      {s.speciesList.length}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-ink-secondary">
                      {s.captureSuccessPct.toFixed(1).replace('.', ',')}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Richness by Season & Taxon */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-surface border border-border-hairline rounded-md p-6">
          <h2 className="font-display text-lg font-semibold text-rie-espresso">
            Riqueza por taxón
          </h2>
          <p className="text-xs text-ink-muted mt-0.5 mb-5">
            Número de especies y taxones registrados según clase taxonómica.
          </p>

          <div className="space-y-4">
            {taxonStats.map((t) => {
              const pct = speciesByScope.total > 0 ? (t.total / speciesByScope.total) * 100 : 0;
              return (
                <div key={t.grupo} className="pb-4 border-b border-border-hairline last:border-b-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: t.color }}
                        aria-hidden="true"
                      />
                      <span className="font-medium text-ink-primary">{t.grupo}</span>
                    </div>
                    <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                      <span className="text-xl font-semibold text-rie-espresso">{t.total}</span>
                      <span className="text-xs text-ink-muted">
                        ({pct.toFixed(1).replace('.', ',')}%)
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-2 bg-surface-subtle rounded-sm overflow-hidden">
                    <div
                      className="h-full rounded-sm transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: t.color }}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums text-ink-muted">
                    <span>Húmeda: {t.humeda}</span>
                    <span aria-hidden="true">·</span>
                    <span>Seca: {t.seca}</span>
                    <span aria-hidden="true">·</span>
                    <span>Dosel: {t.dosel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{t.registros.toLocaleString('es-BO')} reg.</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-border-hairline text-xs text-ink-muted leading-relaxed">
            Se agrupan <em>Aramides cajaneus</em>, <em>Ortalis guttata</em> y <em>Trochilidae</em> (familia) en Aves; <em>Chelonoidis carbonaria</em> y <em>Salvator merianae</em> en Reptiles; y <em>Subulo gouazoubira</em>, <em>Philander canus</em> y <em>Rodentia</em> (orden) en Mamíferos. Se unificaron los duplicados de punto final en <em>Marmosa sp.</em> y <em>Sylvilagus sp.</em>
          </div>
        </div>

        <div className="xl:col-span-7 bg-surface border border-border-hairline rounded-md p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold text-rie-espresso">
              Composición de especies por época y dosel
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Distribución de riqueza entre Mamíferos, Aves y Reptiles. {speciesByScope.sharedHumedaSeca} taxones compartidos entre época húmeda y seca.
            </p>
          </div>
          <div className="flex-1 min-h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={speciesChartData} margin={{ top: 8, right: 16, left: -8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" vertical={false} />
                <XAxis
                  dataKey="estrato"
                  tick={{ fontSize: 12, fill: '#A3BEB9' }}
                  axisLine={{ stroke: '#1E3E42' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: '#6F918B' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#132B2E' }}
                  contentStyle={{
                    backgroundColor: '#0D1F22',
                    borderColor: '#1E3E42',
                    borderRadius: 6,
                    fontSize: 12,
                    color: '#ECF4F2',
                  }}
                  itemStyle={{ color: '#ECF4F2' }}
                  labelStyle={{ color: '#A3BEB9' }}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10, color: '#A3BEB9' }} iconType="square" />
                <Bar dataKey="Mamíferos" stackId="a" fill={TAXON_COLORS['Mamíferos']} maxBarSize={58} />
                <Bar dataKey="Aves" stackId="a" fill={TAXON_COLORS['Aves']} maxBarSize={58} />
                <Bar
                  dataKey="Reptiles"
                  stackId="a"
                  fill={TAXON_COLORS['Reptiles']}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={58}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Complete Species Inventory Table */}
      <section className="bg-surface border border-border-hairline rounded-md p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-rie-espresso">
              Listado completo de especies registradas
            </h2>
            <p className="text-xs text-ink-muted mt-0.5 tabular-nums">
              Mostrando {filteredSpecies.length} de {activeSpecies.length}{' '}
              {includeHumans ? 'taxones totales' : 'taxones silvestres'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar especie o familia..."
                className="pl-9 pr-3 py-1.5 text-sm border border-border-hairline rounded-md bg-canvas text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-rie-bark/30 w-56"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-md" role="group" aria-label="Filtrar por taxón">
              {(['Todos', 'Mamíferos', 'Aves', 'Reptiles'] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setTaxonFilter(g)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    taxonFilter === g
                      ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                      : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <select
              value={datasetFilter}
              onChange={(e) => setDatasetFilter(e.target.value as typeof datasetFilter)}
              aria-label="Filtrar por campaña"
              className="px-3 py-1.5 text-xs font-medium border border-border-hairline rounded-md bg-surface text-ink-primary focus:outline-none focus:ring-2 focus:ring-rie-bark/30"
            >
              <option value="Todos">Todas las campañas</option>
              <option value="humeda">Solo Época Húmeda</option>
              <option value="seca">Solo Época Seca</option>
              <option value="dosel">Solo Dosel</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border-hairline text-left text-xs font-medium text-ink-muted">
                <th className="py-2.5 pr-4">Especie (nombre científico)</th>
                <th className="py-2.5 px-3">Nombre común</th>
                <th className="py-2.5 px-3">Taxón / Familia</th>
                <th className="py-2.5 px-2 text-right">Est.</th>
                <th className="py-2.5 px-2 text-right">Húmeda</th>
                <th className="py-2.5 px-2 text-right">Seca</th>
                <th className="py-2.5 px-2 text-right">Dosel</th>
                <th className="py-2.5 px-2 text-right">Total</th>
                <th className="py-2.5 pl-2 text-right">Ind.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-hairline">
              {filteredSpecies.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-ink-muted">
                    No se encontraron especies con los filtros actuales.
                  </td>
                </tr>
              ) : (
                filteredSpecies.map((s) => (
                  <tr key={s.cientifico} className="hover:bg-surface-subtle/50 transition-colors">
                    <td className="py-2.5 pr-4">
                      <span className="italic font-medium text-ink-primary">
                        {s.cientifico.charAt(0) + s.cientifico.slice(1).toLowerCase()}
                      </span>
                      {s.isHuman && (
                        <span className="ml-2 text-xs text-threat font-medium">
                          · Antrópico
                        </span>
                      )}
                      {s.isDomestic && (
                        <span className="ml-2 text-xs text-threat font-medium">
                          · Doméstico
                        </span>
                      )}
                      {s.taxonomiaPendiente && (
                        <span className="ml-2 text-xs text-rie-amber">
                          · Revisar taxón
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-ink-secondary">{s.comun}</td>
                    <td className="py-2.5 px-3 text-xs text-ink-muted whitespace-nowrap">
                      <span className="text-ink-secondary font-medium">{s.taxonGroup}</span>
                      {' · '}
                      <span>{s.familia}</span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-ink-muted">
                      {s.stationCount}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono tabular-nums"
                      style={{ color: s.humedaRecords > 0 ? DATASET_COLORS.humeda : '#355457' }}
                    >
                      {s.humedaRecords}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono tabular-nums"
                      style={{ color: s.secaRecords > 0 ? DATASET_COLORS.seca : '#355457' }}
                    >
                      {s.secaRecords}
                    </td>
                    <td
                      className="py-2.5 px-2 text-right font-mono tabular-nums"
                      style={{ color: s.doselRecords > 0 ? DATASET_COLORS.dosel : '#355457' }}
                    >
                      {s.doselRecords}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-rie-espresso">
                      {s.totalRecords}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-ink-secondary">
                      {s.totalIndividuals}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
