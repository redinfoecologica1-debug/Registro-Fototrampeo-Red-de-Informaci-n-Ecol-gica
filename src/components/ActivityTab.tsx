import { useMemo, useState } from 'react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle } from 'lucide-react';
import type { CameraRecord, EventFilterMode, SpeciesSummary } from '../types/wildlife';
import {
  classifyPeriodCounts,
  computeOverlapCurves,
  computeSingleOverlap,
  formatHourLabel,
} from '../utils/ecology';

interface ActivityTabProps {
  records: CameraRecord[];
  speciesCatalog: SpeciesSummary[];
  eventMode: EventFilterMode;
}

type ActivityMode = 'general' | 'species_pair' | 'species_season';

const HOUR_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

const COLORS = {
  espresso: '#ECF4F2',
  wet: '#2AD4C5',
  dry: '#F5A623',
  canopy: '#60A5FA',
  human: '#F87171', // Coral red
  dog: '#FB923C',   // Warm orange
  cat: '#C084FC',   // Soft violet
};

export function ActivityTab({ records, speciesCatalog, eventMode }: ActivityTabProps) {
  const [mode, setMode] = useState<ActivityMode>('species_pair');
  const [includeUnreliableTimestamps, setIncludeUnreliableTimestamps] = useState(false);

  // Threat overlay toggles — ALL THREE now have real records in the complete datasets
  const [overlayHuman, setOverlayHuman] = useState(false);
  const [overlayDog, setOverlayDog] = useState(false);
  const [overlayCat, setOverlayCat] = useState(false);

  const unreliableCount = useMemo(
    () => records.filter((r) => r.cientifico && !r.timestampReliable).length,
    [records]
  );

  const usableRecords = useMemo(() => {
    return records.filter((r) => {
      if (!r.cientifico || !r.fecha) return false;
      if (!includeUnreliableTimestamps && !r.timestampReliable) return false;
      if (eventMode === '30m' && !r.isIndependent30m) return false;
      if (eventMode === '60m' && !r.isIndependent60m) return false;
      return true;
    });
  }, [records, eventMode, includeUnreliableTimestamps]);

  const toHour = (d: Date) => d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;

  // Real threat hour arrays from complete CSVs
  const threatHours = useMemo(() => {
    const human = usableRecords
      .filter((r) => r.threatType === 'human')
      .map((r) => toHour(r.fecha!));
    const dog = usableRecords
      .filter((r) => r.threatType === 'dog')
      .map((r) => toHour(r.fecha!));
    const cat = usableRecords
      .filter((r) => r.threatType === 'cat')
      .map((r) => toHour(r.fecha!));
    return { human, dog, cat };
  }, [usableRecords]);

  // Wild species options (exclude humans & domestic threats from primary curve selectors)
  const wildSpeciesOptions = useMemo(() => {
    const counts = new Map<string, { sci: string; comun: string; n: number; h: number; s: number }>();
    for (const r of usableRecords) {
      if (r.isHuman || r.isDomestic) continue;
      const prev = counts.get(r.cientifico) ?? {
        sci: r.cientifico,
        comun: r.comun,
        n: 0,
        h: 0,
        s: 0,
      };
      prev.n += 1;
      if (r.dataset === 'humeda') prev.h += 1;
      if (r.dataset === 'seca') prev.s += 1;
      counts.set(r.cientifico, prev);
    }
    return [...counts.values()].sort((a, b) => b.n - a.n || a.sci.localeCompare(b.sci));
  }, [usableRecords]);

  const [speciesA, setSpeciesA] = useState<string>('NASUA NASUA');
  const [speciesB, setSpeciesB] = useState<string>('CUNICULUS PACA');
  const [seasonSpecies, setSeasonSpecies] = useState<string>('DASYPROCTA VARIEGATA');

  const effectiveSpA = wildSpeciesOptions.some((o) => o.sci === speciesA)
    ? speciesA
    : wildSpeciesOptions[0]?.sci ?? '';
  const effectiveSpB = wildSpeciesOptions.some((o) => o.sci === speciesB)
    ? speciesB
    : wildSpeciesOptions[1]?.sci ?? wildSpeciesOptions[0]?.sci ?? '';
  const effectiveSeasonSp = wildSpeciesOptions.some((o) => o.sci === seasonSpecies)
    ? seasonSpecies
    : wildSpeciesOptions.find((o) => o.h > 0 && o.s > 0)?.sci ?? wildSpeciesOptions[0]?.sci ?? '';

  const sharedSpecies = useMemo(
    () => wildSpeciesOptions.filter((o) => o.h > 0 && o.s > 0),
    [wildSpeciesOptions]
  );

  const labelForSci = (sci: string) => {
    const found = speciesCatalog.find((s) => s.cientifico === sci);
    if (!found) return sci;
    return `${found.comun} (${sci.charAt(0) + sci.slice(1).toLowerCase()})`;
  };

  const series = useMemo(() => {
    const wildOnly = usableRecords.filter((r) => !r.isHuman && !r.isDomestic);
    if (mode === 'general') {
      const humeda = wildOnly.filter((r) => r.dataset === 'humeda').map((r) => toHour(r.fecha!));
      const seca = wildOnly.filter((r) => r.dataset === 'seca').map((r) => toHour(r.fecha!));
      return {
        labelA: 'Época Húmeda (11 est.)',
        labelB: 'Época Seca (13 est.)',
        colorA: COLORS.wet,
        colorB: COLORS.dry,
        hoursA: humeda,
        hoursB: seca,
      };
    }

    if (mode === 'species_season') {
      const humeda = wildOnly
        .filter((r) => r.cientifico === effectiveSeasonSp && r.dataset === 'humeda')
        .map((r) => toHour(r.fecha!));
      const seca = wildOnly
        .filter((r) => r.cientifico === effectiveSeasonSp && r.dataset === 'seca')
        .map((r) => toHour(r.fecha!));
      return {
        labelA: `${labelForSci(effectiveSeasonSp)} · Húmeda`,
        labelB: `${labelForSci(effectiveSeasonSp)} · Seca`,
        colorA: COLORS.wet,
        colorB: COLORS.dry,
        hoursA: humeda,
        hoursB: seca,
      };
    }

    const hoursA = wildOnly.filter((r) => r.cientifico === effectiveSpA).map((r) => toHour(r.fecha!));
    const hoursB = wildOnly.filter((r) => r.cientifico === effectiveSpB).map((r) => toHour(r.fecha!));
    return {
      labelA: labelForSci(effectiveSpA),
      labelB: labelForSci(effectiveSpB),
      colorA: COLORS.wet,
      colorB: COLORS.canopy,
      hoursA,
      hoursB,
    };
  }, [mode, usableRecords, effectiveSpA, effectiveSpB, effectiveSeasonSp, speciesCatalog]);

  const overlapData = useMemo(
    () =>
      computeOverlapCurves(series.hoursA, series.hoursB, {
        human: overlayHuman && threatHours.human.length > 0 ? threatHours.human : undefined,
        dog: overlayDog && threatHours.dog.length > 0 ? threatHours.dog : undefined,
        cat: overlayCat && threatHours.cat.length > 0 ? threatHours.cat : undefined,
      }),
    [series.hoursA, series.hoursB, overlayHuman, overlayDog, overlayCat, threatHours]
  );

  // Direct overlap coefficients with every active threat
  const threatOverlaps = useMemo(() => {
    const items: { key: string; label: string; color: string; deltaA: number | null; deltaB: number | null }[] = [];
    if (overlayHuman && threatHours.human.length > 0) {
      items.push({
        key: 'human',
        label: 'Humanos',
        color: COLORS.human,
        deltaA: series.hoursA.length > 0 ? computeSingleOverlap(series.hoursA, threatHours.human) : null,
        deltaB: series.hoursB.length > 0 ? computeSingleOverlap(series.hoursB, threatHours.human) : null,
      });
    }
    if (overlayDog && threatHours.dog.length > 0) {
      items.push({
        key: 'dog',
        label: 'Perros dom.',
        color: COLORS.dog,
        deltaA: series.hoursA.length > 0 ? computeSingleOverlap(series.hoursA, threatHours.dog) : null,
        deltaB: series.hoursB.length > 0 ? computeSingleOverlap(series.hoursB, threatHours.dog) : null,
      });
    }
    if (overlayCat && threatHours.cat.length > 0) {
      items.push({
        key: 'cat',
        label: 'Gatos dom.',
        color: COLORS.cat,
        deltaA: series.hoursA.length > 0 ? computeSingleOverlap(series.hoursA, threatHours.cat) : null,
        deltaB: series.hoursB.length > 0 ? computeSingleOverlap(series.hoursB, threatHours.cat) : null,
      });
    }
    return items;
  }, [overlayHuman, overlayDog, overlayCat, threatHours, series.hoursA, series.hoursB]);

  const periodA = useMemo(() => classifyPeriodCounts(series.hoursA), [series.hoursA]);
  const periodB = useMemo(() => classifyPeriodCounts(series.hoursB), [series.hoursB]);

  const generalAllHours = useMemo(
    () => usableRecords.filter((r) => !r.isHuman && !r.isDomestic).map((r) => toHour(r.fecha!)),
    [usableRecords]
  );
  const generalPeriod = useMemo(() => classifyPeriodCounts(generalAllHours), [generalAllHours]);

  const eventLabel =
    eventMode === '30m'
      ? 'Eventos ind. (30 min)'
      : eventMode === '60m'
      ? 'Eventos ind. (60 min)'
      : 'Todos los registros';

  return (
    <div className="space-y-7">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-border-hairline">
        <div className="max-w-3xl">
          <p className="text-xs font-mono text-ink-muted mb-1.5">
            Densidad circular von Mises (KDE) · {eventLabel}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-rie-espresso">
            Actividad horaria y solapamiento temporal
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Explora la actividad circadiana general, las variaciones entre época húmeda y seca, el solapamiento entre dos especies y la superposición con humanos, perros domésticos y gatos domésticos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-subtle rounded-md shrink-0" role="group" aria-label="Modo de actividad">
          <button
            onClick={() => setMode('general')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'general' ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Por época
          </button>
          <button
            onClick={() => setMode('species_pair')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'species_pair' ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Comparar 2 especies
          </button>
          <button
            onClick={() => setMode('species_season')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'species_season' ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
            }`}
          >
            Especie × época
          </button>
        </div>
      </section>

      {/* Data Quality Note */}
      <section className="bg-surface border border-border-hairline rounded-md px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-ink-secondary leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-rie-amber shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            Todos los registros corresponden a 2026; se excluyen por defecto {unreliableCount} detecciones sin marca horaria confiable (archivos copiados de BOT5, relojes reiniciados sin hora exacta en CHA4/CHI1/CHI7 y fotos estimadas de CHI7).
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-ink-primary whitespace-nowrap shrink-0 cursor-pointer">
          <input
            type="checkbox"
            checked={includeUnreliableTimestamps}
            onChange={(e) => setIncludeUnreliableTimestamps(e.target.checked)}
            className="accent-rie-bark w-4 h-4"
          />
          Incluir fechas no confiables
        </label>
      </section>

      {/* Interactive Controls Panel */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-5">
          {/* Primary selectors */}
          <div className="bg-surface border border-border-hairline rounded-md p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-rie-espresso">
              Configuración de curvas
            </h2>

            {mode === 'general' && (
              <div className="space-y-3 text-xs text-ink-secondary leading-relaxed">
                <p>
                  Superposición de toda la fauna silvestre registrada entre <strong className="text-ink-primary">Época Húmeda (11 est.)</strong> y <strong className="text-ink-primary">Época Seca (13 est.)</strong>.
                </p>
                <div className="pt-2 border-t border-border-hairline font-mono tabular-nums space-y-1">
                  <div>Total fauna confiable: {generalAllHours.length} registros</div>
                  <div>Diurno (07–17 h): {generalPeriod.diurno}</div>
                  <div>Crepuscular (05–07 / 17–19 h): {generalPeriod.crepuscular}</div>
                  <div>Nocturno (19–05 h): {generalPeriod.nocturno}</div>
                </div>
              </div>
            )}

            {mode === 'species_pair' && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="select-sp-a" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm bg-wet mr-1.5" aria-hidden="true" />
                    Especie A
                  </label>
                  <select
                    id="select-sp-a"
                    value={effectiveSpA}
                    onChange={(e) => setSpeciesA(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border-hairline rounded-md bg-canvas text-ink-primary focus:outline-none focus:ring-2 focus:ring-wet/30"
                  >
                    {wildSpeciesOptions.map((o) => (
                      <option key={o.sci} value={o.sci}>
                        {o.comun} ({o.sci.charAt(0) + o.sci.slice(1).toLowerCase()}) — n={o.n}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="select-sp-b" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-sm bg-canopy mr-1.5" aria-hidden="true" />
                    Especie B
                  </label>
                  <select
                    id="select-sp-b"
                    value={effectiveSpB}
                    onChange={(e) => setSpeciesB(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border-hairline rounded-md bg-canvas text-ink-primary focus:outline-none focus:ring-2 focus:ring-canopy/30"
                  >
                    {wildSpeciesOptions.map((o) => (
                      <option key={o.sci} value={o.sci}>
                        {o.comun} ({o.sci.charAt(0) + o.sci.slice(1).toLowerCase()}) — n={o.n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {mode === 'species_season' && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="select-sp-season" className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Seleccionar especie
                  </label>
                  <select
                    id="select-sp-season"
                    value={effectiveSeasonSp}
                    onChange={(e) => setSeasonSpecies(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-border-hairline rounded-md bg-canvas text-ink-primary focus:outline-none focus:ring-2 focus:ring-rie-bark/30"
                  >
                    {wildSpeciesOptions.map((o) => (
                      <option key={o.sci} value={o.sci}>
                        {o.comun} — Húmeda: {o.h} · Seca: {o.s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 border-t border-border-hairline">
                  <div className="text-xs text-ink-muted mb-2">
                    Especies con registros en ambas épocas ({sharedSpecies.length}):
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                    {sharedSpecies.map((o) => (
                      <button
                        key={o.sci}
                        onClick={() => setSeasonSpecies(o.sci)}
                        className={`px-2.5 py-1 text-xs rounded border transition-colors cursor-pointer ${
                          effectiveSeasonSp === o.sci
                            ? 'bg-[#2AD4C5] text-[#071416] border-[#2AD4C5] font-semibold'
                            : 'bg-canvas text-ink-secondary border-border-hairline hover:text-ink-primary'
                        }`}
                      >
                        {o.comun}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Real Threat Overlays */}
          <div className="bg-surface border border-border-hairline rounded-md p-5">
            <h2 className="font-display text-sm font-semibold text-rie-espresso mb-1">
              Superponer amenazas
            </h2>
            <p className="text-xs text-ink-muted mb-4">
              Activa una o más amenazas reales detectadas para contrastar su actividad frente a la fauna silvestre.
            </p>

            <div className="space-y-3 text-sm">
              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <span className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={overlayHuman}
                    onChange={(e) => setOverlayHuman(e.target.checked)}
                    disabled={threatHours.human.length === 0}
                    className="accent-threat w-4 h-4 mt-0.5 disabled:opacity-40"
                  />
                  <span>
                    <span className="font-medium text-ink-primary block">Humanos</span>
                    <span className="text-xs text-ink-muted italic">Homo sapiens</span>
                  </span>
                </span>
                <span className="text-xs font-mono tabular-nums font-medium shrink-0" style={{ color: COLORS.human }}>
                  n={threatHours.human.length}
                </span>
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <span className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={overlayDog}
                    onChange={(e) => setOverlayDog(e.target.checked)}
                    disabled={threatHours.dog.length === 0}
                    className="accent-dog w-4 h-4 mt-0.5 disabled:opacity-40"
                  />
                  <span>
                    <span className="font-medium text-ink-primary block">Perros domésticos</span>
                    <span className="text-xs text-ink-muted italic">Canis lupus familiaris</span>
                  </span>
                </span>
                <span className="text-xs font-mono tabular-nums font-medium shrink-0" style={{ color: COLORS.dog }}>
                  n={threatHours.dog.length}
                </span>
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <span className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={overlayCat}
                    onChange={(e) => setOverlayCat(e.target.checked)}
                    disabled={threatHours.cat.length === 0}
                    className="accent-cat w-4 h-4 mt-0.5 disabled:opacity-40"
                  />
                  <span>
                    <span className="font-medium text-ink-primary block">Gatos domésticos</span>
                    <span className="text-xs text-ink-muted italic">Felis catus</span>
                  </span>
                </span>
                <span className="text-xs font-mono tabular-nums font-medium shrink-0" style={{ color: COLORS.cat }}>
                  n={threatHours.cat.length}
                </span>
              </label>
            </div>

            {threatOverlaps.length > 0 && (
              <div className="mt-4 pt-3 border-t border-border-hairline text-xs font-mono tabular-nums space-y-2">
                {threatOverlaps.map((t) => (
                  <div key={t.key} className="space-y-0.5" style={{ color: t.color }}>
                    <div className="font-sans font-medium">{t.label}</div>
                    <div className="flex gap-3 text-[11px]">
                      {t.deltaA !== null && <span>Δ con A: {t.deltaA.toFixed(2).replace('.', ',')}</span>}
                      {t.deltaB !== null && <span>Δ con B: {t.deltaB.toFixed(2).replace('.', ',')}</span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main KDE Overlap Visualization */}
        <div className="lg:col-span-8 space-y-5">
          {/* Overlap KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-surface border border-border-hairline rounded-md p-4">
              <div className="text-xs text-ink-muted">
                Coeficiente de solapamiento ({overlapData.stats.deltaType})
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-mono font-semibold tabular-nums text-rie-espresso">
                  {overlapData.stats.nA > 0 && overlapData.stats.nB > 0
                    ? overlapData.stats.delta.toFixed(2).replace('.', ',')
                    : '—'}
                </span>
                <span className="text-xs text-ink-secondary">{overlapData.stats.interpretation}</span>
              </div>
            </div>

            <div className="bg-surface border border-border-hairline rounded-md p-4">
              <div className="text-xs text-ink-muted truncate" title={series.labelA}>
                Pico A · {series.labelA}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-rie-espresso">
                  {overlapData.stats.peakHourA !== null ? formatHourLabel(overlapData.stats.peakHourA) : '—'}
                </span>
                <span className="text-xs text-ink-muted">n={overlapData.stats.nA}</span>
              </div>
            </div>

            <div className="bg-surface border border-border-hairline rounded-md p-4">
              <div className="text-xs text-ink-muted truncate" title={series.labelB}>
                Pico B · {series.labelB}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-semibold text-rie-espresso">
                  {overlapData.stats.peakHourB !== null ? formatHourLabel(overlapData.stats.peakHourB) : '—'}
                </span>
                <span className="text-xs text-ink-muted">n={overlapData.stats.nB}</span>
              </div>
            </div>
          </div>

          {/* Chart container */}
          <div className="bg-surface border border-border-hairline rounded-md p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="inline-flex items-center gap-1.5 text-ink-primary font-medium">
                  <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: series.colorA }} aria-hidden="true" />
                  {series.labelA}
                </span>
                <span className="inline-flex items-center gap-1.5 text-ink-primary font-medium">
                  <span className="w-3 h-0.5 inline-block" style={{ backgroundColor: series.colorB }} aria-hidden="true" />
                  {series.labelB}
                </span>
                <span className="inline-flex items-center gap-1.5 text-ink-muted">
                  <span className="w-3 h-2.5 bg-[#2AD4C5]/20 border border-[#2AD4C5]/50 inline-block rounded-[1px]" aria-hidden="true" />
                  Solapamiento
                </span>
                {overlayHuman && threatHours.human.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: COLORS.human }}>
                    <span className="w-3 border-t-2 border-dashed inline-block" style={{ borderColor: COLORS.human }} aria-hidden="true" />
                    Humanos
                  </span>
                )}
                {overlayDog && threatHours.dog.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: COLORS.dog }}>
                    <span className="w-3 border-t-2 border-dashed inline-block" style={{ borderColor: COLORS.dog }} aria-hidden="true" />
                    Perros
                  </span>
                )}
                {overlayCat && threatHours.cat.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: COLORS.cat }}>
                    <span className="w-3 border-t-2 border-dashed inline-block" style={{ borderColor: COLORS.cat }} aria-hidden="true" />
                    Gatos
                  </span>
                )}
              </div>
              <span className="text-[11px] font-mono text-ink-muted">
                Franjas sombreadas: noche (00–06 h, 18–24 h)
              </span>
            </div>

            <div className="h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={overlapData.points} margin={{ top: 10, right: 16, left: -12, bottom: 16 }}>
                  <ReferenceArea x1={0} x2={6} fill="#020809" fillOpacity={0.55} />
                  <ReferenceArea x1={18} x2={24} fill="#020809" fillOpacity={0.55} />
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" />
                  <XAxis
                    dataKey="hour"
                    type="number"
                    domain={[0, 24]}
                    ticks={HOUR_TICKS}
                    tickFormatter={(v) => `${String(v).padStart(2, '0')}:00`}
                    tick={{ fontSize: 11, fill: '#A3BEB9' }}
                    axisLine={{ stroke: '#1E3E42' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#6F918B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => Number(v).toFixed(2)}
                    label={{
                      value: 'Densidad',
                      angle: -90,
                      position: 'insideLeft',
                      offset: 20,
                      fontSize: 11,
                      fill: '#6F918B',
                    }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0D1F22',
                      borderColor: '#1E3E42',
                      borderRadius: 6,
                      fontSize: 12,
                      color: '#ECF4F2',
                    }}
                    itemStyle={{ color: '#ECF4F2' }}
                    labelStyle={{ color: '#A3BEB9' }}
                    labelFormatter={(h) => `Hora: ${formatHourLabel(Number(h))}`}
                    formatter={(val, name) => [Number(val).toFixed(4), String(name)]}
                  />
                  <Area
                    type="monotone"
                    dataKey="overlap"
                    name="Solapamiento"
                    stroke="none"
                    fill="#2AD4C5"
                    fillOpacity={0.18}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="densityA"
                    name={series.labelA}
                    stroke={series.colorA}
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="densityB"
                    name={series.labelB}
                    stroke={series.colorB}
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  {overlayHuman && threatHours.human.length > 0 && (
                    <Line
                      type="monotone"
                      dataKey="threatHuman"
                      name="Humanos (Homo sapiens)"
                      stroke={COLORS.human}
                      strokeWidth={2}
                      strokeDasharray="6 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                  {overlayDog && threatHours.dog.length > 0 && (
                    <Line
                      type="monotone"
                      dataKey="threatDog"
                      name="Perros domésticos (Canis lupus)"
                      stroke={COLORS.dog}
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                  {overlayCat && threatHours.cat.length > 0 && (
                    <Line
                      type="monotone"
                      dataKey="threatCat"
                      name="Gatos domésticos (Felis catus)"
                      stroke={COLORS.cat}
                      strokeWidth={2}
                      strokeDasharray="2 3"
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* 24-hour raw detection rug plot */}
            <div className="mt-4 pt-4 border-t border-border-hairline space-y-2">
              <div className="text-[11px] font-mono text-ink-muted">
                Distribución puntual de detecciones (00:00 — 24:00)
              </div>
              <div className="space-y-1.5">
                <div className="relative h-4 bg-surface-subtle rounded-[3px] overflow-hidden">
                  {series.hoursA.map((h, i) => (
                    <span
                      key={`a-${i}`}
                      className="absolute top-0 bottom-0 w-[2px] opacity-75"
                      style={{ left: `${(h / 24) * 100}%`, backgroundColor: series.colorA }}
                      title={`${series.labelA} — ${formatHourLabel(h)}`}
                    />
                  ))}
                </div>
                <div className="relative h-4 bg-surface-subtle rounded-[3px] overflow-hidden">
                  {series.hoursB.map((h, i) => (
                    <span
                      key={`b-${i}`}
                      className="absolute top-0 bottom-0 w-[2px] opacity-75"
                      style={{ left: `${(h / 24) * 100}%`, backgroundColor: series.colorB }}
                      title={`${series.labelB} — ${formatHourLabel(h)}`}
                    />
                  ))}
                </div>
                {overlayHuman && threatHours.human.length > 0 && (
                  <div className="relative h-4 rounded-[3px] overflow-hidden" style={{ backgroundColor: 'rgba(248, 113, 113, 0.14)' }}>
                    {threatHours.human.map((h, i) => (
                      <span
                        key={`h-${i}`}
                        className="absolute top-0 bottom-0 w-[2px] opacity-85"
                        style={{ left: `${(h / 24) * 100}%`, backgroundColor: COLORS.human }}
                        title={`Humano — ${formatHourLabel(h)}`}
                      />
                    ))}
                  </div>
                )}
                {overlayDog && threatHours.dog.length > 0 && (
                  <div className="relative h-4 rounded-[3px] overflow-hidden" style={{ backgroundColor: 'rgba(251, 146, 60, 0.14)' }}>
                    {threatHours.dog.map((h, i) => (
                      <span
                        key={`d-${i}`}
                        className="absolute top-0 bottom-0 w-[2.5px] opacity-90"
                        style={{ left: `${(h / 24) * 100}%`, backgroundColor: COLORS.dog }}
                        title={`Perro doméstico — ${formatHourLabel(h)}`}
                      />
                    ))}
                  </div>
                )}
                {overlayCat && threatHours.cat.length > 0 && (
                  <div className="relative h-4 rounded-[3px] overflow-hidden" style={{ backgroundColor: 'rgba(192, 132, 252, 0.14)' }}>
                    {threatHours.cat.map((h, i) => (
                      <span
                        key={`c-${i}`}
                        className="absolute top-0 bottom-0 w-[3px] opacity-95"
                        style={{ left: `${(h / 24) * 100}%`, backgroundColor: COLORS.cat }}
                        title={`Gato doméstico — ${formatHourLabel(h)}`}
                      />
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-between text-[10px] font-mono text-ink-muted">
                <span>00:00</span>
                <span>06:00</span>
                <span>12:00</span>
                <span>18:00</span>
                <span>24:00</span>
              </div>
            </div>
          </div>

          {/* Circadian period breakdown */}
          <div className="bg-surface border border-border-hairline rounded-md p-5">
            <h3 className="font-display text-sm font-semibold text-rie-espresso mb-3">
              Distribución por periodo del día
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border-hairline text-left text-ink-muted">
                    <th className="py-2 pr-3">Serie</th>
                    <th className="py-2 px-2 text-right">n</th>
                    <th className="py-2 px-2 text-right">Diurno (07–17 h)</th>
                    <th className="py-2 px-2 text-right">Crepuscular (05–07 / 17–19 h)</th>
                    <th className="py-2 pl-2 text-right">Nocturno (19–05 h)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-hairline font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 pr-3 font-sans text-ink-primary font-medium">{series.labelA}</td>
                    <td className="py-2.5 px-2 text-right">{series.hoursA.length}</td>
                    <td className="py-2.5 px-2 text-right">{periodA.diurno}</td>
                    <td className="py-2.5 px-2 text-right">{periodA.crepuscular}</td>
                    <td className="py-2.5 pl-2 text-right">{periodA.nocturno}</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-3 font-sans text-ink-primary font-medium">{series.labelB}</td>
                    <td className="py-2.5 px-2 text-right">{series.hoursB.length}</td>
                    <td className="py-2.5 px-2 text-right">{periodB.diurno}</td>
                    <td className="py-2.5 px-2 text-right">{periodB.crepuscular}</td>
                    <td className="py-2.5 pl-2 text-right">{periodB.nocturno}</td>
                  </tr>
                  {overlayHuman && threatHours.human.length > 0 && (() => {
                    const p = classifyPeriodCounts(threatHours.human);
                    return (
                      <tr style={{ color: COLORS.human }}>
                        <td className="py-2.5 pr-3 font-sans font-medium">Humanos (Homo sapiens)</td>
                        <td className="py-2.5 px-2 text-right">{threatHours.human.length}</td>
                        <td className="py-2.5 px-2 text-right">{p.diurno}</td>
                        <td className="py-2.5 px-2 text-right">{p.crepuscular}</td>
                        <td className="py-2.5 pl-2 text-right">{p.nocturno}</td>
                      </tr>
                    );
                  })()}
                  {overlayDog && threatHours.dog.length > 0 && (() => {
                    const p = classifyPeriodCounts(threatHours.dog);
                    return (
                      <tr style={{ color: COLORS.dog }}>
                        <td className="py-2.5 pr-3 font-sans font-medium">Perros domésticos</td>
                        <td className="py-2.5 px-2 text-right">{threatHours.dog.length}</td>
                        <td className="py-2.5 px-2 text-right">{p.diurno}</td>
                        <td className="py-2.5 px-2 text-right">{p.crepuscular}</td>
                        <td className="py-2.5 pl-2 text-right">{p.nocturno}</td>
                      </tr>
                    );
                  })()}
                  {overlayCat && threatHours.cat.length > 0 && (() => {
                    const p = classifyPeriodCounts(threatHours.cat);
                    return (
                      <tr style={{ color: COLORS.cat }}>
                        <td className="py-2.5 pr-3 font-sans font-medium">Gatos domésticos</td>
                        <td className="py-2.5 px-2 text-right">{threatHours.cat.length}</td>
                        <td className="py-2.5 px-2 text-right">{p.diurno}</td>
                        <td className="py-2.5 px-2 text-right">{p.crepuscular}</td>
                        <td className="py-2.5 pl-2 text-right">{p.nocturno}</td>
                      </tr>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
