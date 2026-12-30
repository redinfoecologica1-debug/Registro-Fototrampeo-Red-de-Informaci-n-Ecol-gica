import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import type { CameraRecord, EventFilterMode, ScopeKey } from '../types/wildlife';
import {
  buildRankAbundance,
  buildRarefactionCurve,
  buildTemporalAccumulation,
  computeDiversityMetrics,
  filterWildlifeRecords,
} from '../utils/ecology';

interface DiversityTabProps {
  records: CameraRecord[];
  includeHumans: boolean;
  eventMode: EventFilterMode;
}

const SCOPE_LABELS: Record<ScopeKey, string> = {
  general: 'General',
  humeda: 'Época Húmeda',
  seca: 'Época Seca',
  dosel: 'Dosel',
};

const SCOPE_COLORS: Record<ScopeKey, string> = {
  general: '#ECF4F2', // Crisp ivory
  humeda: '#2AD4C5', // Luminous aqua-teal
  seca: '#F5A623', // Glowing amber-gold
  dosel: '#60A5FA', // Sky-blue
};

export function DiversityTab({ records, includeHumans, eventMode }: DiversityTabProps) {
  const [activeScope, setActiveScope] = useState<ScopeKey>('general');
  const [rankScale, setRankScale] = useState<'log' | 'linear'>('log');
  const [accMode, setAccMode] = useState<'rarefaction' | 'temporal'>('rarefaction');

  const scopedData = useMemo(() => {
    const keys: ScopeKey[] = ['general', 'humeda', 'seca', 'dosel'];
    const map = {} as Record<
      ScopeKey,
      {
        recs: CameraRecord[];
        metrics: ReturnType<typeof computeDiversityMetrics>;
        rank: ReturnType<typeof buildRankAbundance>;
        rarefaction: ReturnType<typeof buildRarefactionCurve>;
        temporal: ReturnType<typeof buildTemporalAccumulation>;
      }
    >;

    for (const k of keys) {
      const recs = filterWildlifeRecords(records, {
        includeHumans,
        eventMode,
        dataset: k,
      });
      const metrics = computeDiversityMetrics(SCOPE_LABELS[k], recs);
      const rank = buildRankAbundance(metrics);
      const rarefaction = buildRarefactionCurve(metrics, 45);
      const temporal = buildTemporalAccumulation(
        k === 'dosel' ? [] : recs.filter((r) => r.timestampReliable)
      );
      map[k] = { recs, metrics, rank, rarefaction, temporal };
    }
    return map;
  }, [records, includeHumans, eventMode]);

  const current = scopedData[activeScope];

  const hillChartData = useMemo(
    () =>
      (['general', 'humeda', 'seca', 'dosel'] as ScopeKey[]).map((k) => ({
        estrato: SCOPE_LABELS[k],
        'q0 (Riqueza)': scopedData[k].metrics.q0Richness,
        'q1 (exp H′)': Number(scopedData[k].metrics.q1ShannonExp.toFixed(2)),
        'q2 (1/D)': Number(scopedData[k].metrics.q2SimpsonInv.toFixed(2)),
      })),
    [scopedData]
  );

  const combinedRankData = useMemo(() => {
    const maxRank = Math.max(
      scopedData.general.rank.length,
      scopedData.humeda.rank.length,
      scopedData.seca.rank.length,
      scopedData.dosel.rank.length
    );
    const rows: Record<string, number | string | null>[] = [];
    for (let r = 1; r <= maxRank; r++) {
      const g = scopedData.general.rank[r - 1];
      const h = scopedData.humeda.rank[r - 1];
      const s = scopedData.seca.rank[r - 1];
      const d = scopedData.dosel.rank[r - 1];
      rows.push({
        rank: r,
        generalVal: g ? (rankScale === 'log' ? g.logAbundance : Number(g.relAbundance.toFixed(2))) : null,
        humedaVal: h ? (rankScale === 'log' ? h.logAbundance : Number(h.relAbundance.toFixed(2))) : null,
        secaVal: s ? (rankScale === 'log' ? s.logAbundance : Number(s.relAbundance.toFixed(2))) : null,
        doselVal: d ? (rankScale === 'log' ? d.logAbundance : Number(d.relAbundance.toFixed(2))) : null,
      });
    }
    return rows;
  }, [scopedData, rankScale]);

  const activeRankChartData = useMemo(
    () =>
      current.rank.map((p) => ({
        rank: p.rank,
        especie: p.cientifico.charAt(0) + p.cientifico.slice(1).toLowerCase(),
        comun: p.comun,
        count: p.count,
        relAbundance: Number(p.relAbundance.toFixed(2)),
        value: rankScale === 'log' ? p.logAbundance : Number(p.relAbundance.toFixed(2)),
      })),
    [current, rankScale]
  );

  const accData = accMode === 'rarefaction' ? current.rarefaction : current.temporal;

  const eventLabel =
    eventMode === '30m'
      ? 'Eventos ind. (30 min)'
      : eventMode === '60m'
      ? 'Eventos ind. (60 min)'
      : 'Todos los registros';

  return (
    <div className="space-y-8">
      {/* Header + Scope Switcher */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-6 border-b border-border-hairline">
        <div className="max-w-3xl">
          <p className="text-xs font-mono text-ink-muted mb-1.5">
            {eventLabel} · {includeHumans ? 'Con humanos y domésticos' : 'Solo fauna silvestre'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-rie-espresso">
            Análisis de diversidad ecológica
          </h1>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Números de Hill (q0, q1, q2), índices de Shannon y Simpson, completitud de muestra (Chao–Jost), curva rango–abundancia y acumulación de especies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-subtle rounded-md shrink-0" role="group" aria-label="Seleccionar ámbito de análisis">
          {(['general', 'humeda', 'seca', 'dosel'] as ScopeKey[]).map((key) => (
            <button
              key={key}
              onClick={() => setActiveScope(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeScope === key
                  ? 'bg-[#2AD4C5] text-[#071416] font-semibold'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {SCOPE_LABELS[key]}
            </button>
          ))}
        </div>
      </section>

      {/* Active Scope Metrics — Hill Numbers + Shannon/Simpson + Completeness */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <div className="text-xs text-ink-muted font-medium">Hill q0 · Riqueza</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold tabular-nums text-rie-espresso">
              {current.metrics.q0Richness}
            </span>
            <span className="text-xs font-mono text-ink-muted">tax.</span>
          </div>
          <p className="mt-2 text-xs text-ink-muted tabular-nums">
            Chao1: {current.metrics.chao1.toFixed(1).replace('.', ',')}
          </p>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <div className="text-xs text-ink-muted font-medium">Hill q1 · exp(H′)</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold tabular-nums text-rie-espresso">
              {current.metrics.q1ShannonExp.toFixed(2).replace('.', ',')}
            </span>
            <span className="text-xs font-mono text-ink-muted">spp. eq.</span>
          </div>
          <p className="mt-2 text-xs text-ink-muted tabular-nums">
            Shannon H′: {current.metrics.shannonH.toFixed(3).replace('.', ',')}
          </p>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <div className="text-xs text-ink-muted font-medium">Hill q2 · 1/D</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold tabular-nums text-rie-espresso">
              {current.metrics.q2SimpsonInv.toFixed(2).replace('.', ',')}
            </span>
            <span className="text-xs font-mono text-ink-muted">spp. dom.</span>
          </div>
          <p className="mt-2 text-xs text-ink-muted tabular-nums">
            Simpson (1−D): {current.metrics.simpson1MinusD.toFixed(3).replace('.', ',')}
          </p>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <div className="text-xs text-ink-muted font-medium">Equitatividad J′</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold tabular-nums text-rie-espresso">
              {current.metrics.pielouJ.toFixed(3).replace('.', ',')}
            </span>
            <span className="text-xs font-mono text-ink-muted">/ 1,000</span>
          </div>
          <p className="mt-2 text-xs text-ink-muted tabular-nums">
            Dominancia D: {current.metrics.dominanceD.toFixed(3).replace('.', ',')}
          </p>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-5">
          <div className="text-xs text-ink-muted font-medium">Completitud (Ĉ)</div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-3xl font-mono font-semibold tabular-nums text-rie-espresso">
              {(current.metrics.sampleCompleteness * 100).toFixed(1).replace('.', ',')}
            </span>
            <span className="text-xs font-mono text-ink-muted">%</span>
          </div>
          <div className="mt-2 h-1.5 bg-surface-subtle rounded-sm overflow-hidden">
            <div
              className="h-full rounded-sm transition-all duration-300"
              style={{
                width: `${current.metrics.sampleCompleteness * 100}%`,
                backgroundColor: SCOPE_COLORS[activeScope],
              }}
            />
          </div>
          <p className="mt-1.5 text-xs text-ink-muted tabular-nums">
            f₁={current.metrics.singletons} · f₂={current.metrics.doubletons}
          </p>
        </div>
      </section>

      {/* Hill Numbers & Comparative Table */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-surface border border-border-hairline rounded-md p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold text-rie-espresso">
              Comparativa de números de Hill
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Perfiles q0 (riqueza), q1 (especies típicas) y q2 (especies dominantes).
            </p>
          </div>
          <div className="flex-1 min-h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hillChartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" vertical={false} />
                <XAxis
                  dataKey="estrato"
                  tick={{ fontSize: 11, fill: '#A3BEB9' }}
                  axisLine={{ stroke: '#1E3E42' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#6F918B' }}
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
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8, color: '#A3BEB9' }} iconType="square" />
                <Bar dataKey="q0 (Riqueza)" fill="#2AD4C5" radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Bar dataKey="q1 (exp H′)" fill="#F5A623" radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Bar dataKey="q2 (1/D)" fill="#A78BFA" radius={[3, 3, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-7 bg-surface border border-border-hairline rounded-md p-6">
          <div className="mb-4">
            <h2 className="font-display text-lg font-semibold text-rie-espresso">
              Tabla comparativa de índices y completitud
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Cobertura de muestra estimada mediante el estimador no paramétrico de Chao y Jost (2012).
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-border-hairline text-left text-xs font-medium text-ink-muted">
                  <th className="py-2.5 pr-3">Ámbito</th>
                  <th className="py-2.5 px-2 text-right">n</th>
                  <th className="py-2.5 px-2 text-right">q0 (S)</th>
                  <th className="py-2.5 px-2 text-right">q1</th>
                  <th className="py-2.5 px-2 text-right">q2</th>
                  <th className="py-2.5 px-2 text-right">H′</th>
                  <th className="py-2.5 px-2 text-right">1−D</th>
                  <th className="py-2.5 px-2 text-right">J′</th>
                  <th className="py-2.5 px-2 text-right">Chao1</th>
                  <th className="py-2.5 pl-2 text-right">Ĉ (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-hairline">
                {(['general', 'humeda', 'seca', 'dosel'] as ScopeKey[]).map((k) => {
                  const m = scopedData[k].metrics;
                  const isActive = k === activeScope;
                  return (
                    <tr
                      key={k}
                      onClick={() => setActiveScope(k)}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-surface-subtle font-medium' : 'hover:bg-surface-subtle/50'
                      }`}
                    >
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className="inline-block w-2 h-2 rounded-sm mr-2"
                          style={{ backgroundColor: SCOPE_COLORS[k] }}
                          aria-hidden="true"
                        />
                        {SCOPE_LABELS[k]}
                      </td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-secondary">{m.nRecords}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-rie-espresso">{m.q0Richness}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-primary">{m.q1ShannonExp.toFixed(2).replace('.', ',')}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-primary">{m.q2SimpsonInv.toFixed(2).replace('.', ',')}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-secondary">{m.shannonH.toFixed(3).replace('.', ',')}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-secondary">{m.simpson1MinusD.toFixed(3).replace('.', ',')}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-secondary">{m.pielouJ.toFixed(3).replace('.', ',')}</td>
                      <td className="py-3 px-2 text-right font-mono tabular-nums text-ink-secondary">{m.chao1.toFixed(1).replace('.', ',')}</td>
                      <td className="py-3 pl-2 text-right font-mono tabular-nums font-semibold text-rie-espresso">
                        {(m.sampleCompleteness * 100).toFixed(1).replace('.', ',')}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-4 border-t border-border-hairline flex items-start gap-2 text-xs text-ink-muted leading-relaxed">
            <Info className="w-4 h-4 text-rie-bark shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              Haz clic en una fila para enfocar las curvas inferiores. La muestra de dosel (BOT5, n={scopedData.dosel.metrics.nRecords}) corresponde a una sola cámara y período corto, por lo que su estimación de completitud es preliminar.
            </p>
          </div>
        </div>
      </section>

      {/* Rank-Abundance & Species Accumulation */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-surface border border-border-hairline rounded-md p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-rie-espresso">
                Curva rango–abundancia ({SCOPE_LABELS[activeScope]})
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Diagrama de Whittaker según abundancia relativa de registros.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-md shrink-0" role="group" aria-label="Escala abundancia">
              <button
                onClick={() => setRankScale('log')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  rankScale === 'log' ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Log₁₀ (%)
              </button>
              <button
                onClick={() => setRankScale('linear')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  rankScale === 'linear' ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Lineal (%)
              </button>
            </div>
          </div>

          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeRankChartData} margin={{ top: 10, right: 20, left: -6, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" />
                <XAxis
                  dataKey="rank"
                  label={{ value: 'Rango de especie', position: 'insideBottom', offset: -10, fontSize: 11, fill: '#6F918B' }}
                  tick={{ fontSize: 11, fill: '#A3BEB9' }}
                  axisLine={{ stroke: '#1E3E42' }}
                  tickLine={false}
                />
                <YAxis
                  label={{
                    value: rankScale === 'log' ? 'log₁₀(% abund.)' : 'Abundancia (%)',
                    angle: -90,
                    position: 'insideLeft',
                    offset: 16,
                    fontSize: 11,
                    fill: '#6F918B',
                  }}
                  tick={{ fontSize: 11, fill: '#6F918B' }}
                  axisLine={false}
                  tickLine={false}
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
                  formatter={(_val, _name, item) => {
                    const p = item.payload as { comun: string; especie: string; count: number; relAbundance: number };
                    return [`${p.count} reg. (${p.relAbundance.toFixed(1).replace('.', ',')}%)`, `${p.comun} · ${p.especie}`];
                  }}
                  labelFormatter={(r) => `Rango #${r}`}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke={SCOPE_COLORS[activeScope]}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: SCOPE_COLORS[activeScope], strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-surface border border-border-hairline rounded-md p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-rie-espresso">
                Curva de acumulación ({SCOPE_LABELS[activeScope]})
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                {accMode === 'rarefaction'
                  ? 'Rarefacción analítica (Mao Tau) por número de registros.'
                  : 'Riqueza acumulada por día con detecciones confiables.'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-surface-subtle rounded-md shrink-0" role="group" aria-label="Tipo de curva">
              <button
                onClick={() => setAccMode('rarefaction')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  accMode === 'rarefaction' ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Rarefacción
              </button>
              <button
                onClick={() => setAccMode('temporal')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  accMode === 'temporal' ? 'bg-[#2AD4C5] text-[#071416] font-semibold' : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Por fecha
              </button>
            </div>
          </div>

          {accData.length === 0 ? (
            <div className="h-[300px] flex items-center justify-center text-sm text-ink-muted text-center px-6">
              {activeScope === 'dosel' && accMode === 'temporal'
                ? 'BOT5 no cuenta con marcas de tiempo confiables de cámara para acumulación cronológica. Cambia a la vista de Rarefacción.'
                : 'Sin registros suficientes para construir la curva.'}
            </div>
          ) : (
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={accData} margin={{ top: 10, right: 20, left: -10, bottom: 16 }}>
                  <defs>
                    <linearGradient id="accGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={SCOPE_COLORS[activeScope]} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={SCOPE_COLORS[activeScope]} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" />
                  <XAxis
                    dataKey="step"
                    label={{
                      value: accMode === 'rarefaction' ? 'Registros muestreados (n)' : 'Días activos con registro',
                      position: 'insideBottom',
                      offset: -10,
                      fontSize: 11,
                      fill: '#6F918B',
                    }}
                    tick={{ fontSize: 11, fill: '#A3BEB9' }}
                    axisLine={{ stroke: '#1E3E42' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, Math.ceil(Math.max(current.metrics.chao1, current.metrics.q0Richness) * 1.08)]}
                    tick={{ fontSize: 11, fill: '#6F918B' }}
                    axisLine={false}
                    tickLine={false}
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
                    formatter={(val) => [`${Number(val).toFixed(2).replace('.', ',')} tax.`, 'Riqueza']}
                    labelFormatter={(step, payload) => {
                      const row = payload?.[0]?.payload as { observedDate?: string } | undefined;
                      if (accMode === 'temporal' && row?.observedDate) {
                        return `Día ${step} (${row.observedDate})`;
                      }
                      return `n = ${step} registros`;
                    }}
                  />
                  <ReferenceLine
                    y={Number(current.metrics.chao1.toFixed(1))}
                    stroke="#6F918B"
                    strokeDasharray="4 4"
                    label={{
                      value: `Chao1: ${current.metrics.chao1.toFixed(1).replace('.', ',')}`,
                      position: 'insideTopRight',
                      fontSize: 10,
                      fill: '#A3BEB9',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="expectedSpecies"
                    stroke={SCOPE_COLORS[activeScope]}
                    strokeWidth={2.5}
                    fill="url(#accGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Multi-epoch Whittaker Comparison */}
      <section className="bg-surface border border-border-hairline rounded-md p-6">
        <div className="mb-4">
          <h2 className="font-display text-lg font-semibold text-rie-espresso">
            Comparación rango–abundancia entre épocas y dosel
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Superposición de las curvas de Época Húmeda, Época Seca y Dosel para evaluar dominancia y equitatividad.
          </p>
        </div>

        <div className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={combinedRankData} margin={{ top: 8, right: 20, left: -8, bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E3E42" />
              <XAxis
                dataKey="rank"
                label={{ value: 'Rango de especie', position: 'insideBottom', offset: -10, fontSize: 11, fill: '#6F918B' }}
                tick={{ fontSize: 11, fill: '#A3BEB9' }}
                axisLine={{ stroke: '#1E3E42' }}
                tickLine={false}
              />
              <YAxis
                label={{
                  value: rankScale === 'log' ? 'log₁₀(% abund.)' : 'Abundancia (%)',
                  angle: -90,
                  position: 'insideLeft',
                  offset: 16,
                  fontSize: 11,
                  fill: '#6F918B',
                }}
                tick={{ fontSize: 11, fill: '#6F918B' }}
                axisLine={false}
                tickLine={false}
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
                labelFormatter={(r) => `Rango #${r}`}
              />
              <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10, color: '#A3BEB9' }} />
              <Line
                type="monotone"
                dataKey="humedaVal"
                name="Época Húmeda"
                stroke={SCOPE_COLORS.humeda}
                strokeWidth={2.2}
                dot={{ r: 2.5 }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="secaVal"
                name="Época Seca"
                stroke={SCOPE_COLORS.seca}
                strokeWidth={2.2}
                dot={{ r: 2 }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="doselVal"
                name="Dosel"
                stroke={SCOPE_COLORS.dosel}
                strokeWidth={2.2}
                dot={{ r: 3 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
