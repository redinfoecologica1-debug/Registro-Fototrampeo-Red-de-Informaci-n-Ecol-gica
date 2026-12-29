import type {
  AccumulationPoint,
  CameraRecord,
  DiversityMetrics,
  EventFilterMode,
  KdeCurvePoint,
  OverlapStats,
  RankAbundancePoint,
  TaxonGroup,
} from '../types/wildlife';

export function filterWildlifeRecords(
  records: CameraRecord[],
  options: {
    includeHumans: boolean;
    eventMode: EventFilterMode;
    dataset?: 'general' | 'humeda' | 'seca' | 'dosel';
  }
): CameraRecord[] {
  return records.filter((r) => {
    if (!r.cientifico || !r.taxonGroup) return false;
    // When "Solo fauna silvestre" is active, exclude Homo sapiens and domestic dogs/cats
    if (!options.includeHumans && (r.isHuman || r.isDomestic)) return false;
    if (options.dataset && options.dataset !== 'general' && r.dataset !== options.dataset) return false;
    if (options.eventMode === '30m' && !r.isIndependent30m) return false;
    if (options.eventMode === '60m' && !r.isIndependent60m) return false;
    return true;
  });
}

export function computeDiversityMetrics(label: string, recs: CameraRecord[]): DiversityMetrics {
  const counts = new Map<string, { cientifico: string; comun: string; taxonGroup: TaxonGroup; count: number }>();
  let totalIndividuals = 0;

  for (const r of recs) {
    if (!r.cientifico || !r.taxonGroup) continue;
    totalIndividuals += r.individuos;
    const prev = counts.get(r.cientifico);
    if (prev) {
      prev.count += 1;
    } else {
      counts.set(r.cientifico, {
        cientifico: r.cientifico,
        comun: r.comun,
        taxonGroup: r.taxonGroup,
        count: 1,
      });
    }
  }

  const speciesCounts = [...counts.values()]
    .sort((a, b) => b.count - a.count || a.cientifico.localeCompare(b.cientifico))
    .map((s) => ({
      ...s,
      pct: recs.length > 0 ? (s.count / recs.length) * 100 : 0,
    }));

  const nRecords = speciesCounts.reduce((acc, s) => acc + s.count, 0);
  const S = speciesCounts.length;

  let shannonH = 0;
  let dominanceD = 0;
  let singletons = 0;
  let doubletons = 0;

  for (const s of speciesCounts) {
    const p = nRecords > 0 ? s.count / nRecords : 0;
    if (p > 0) shannonH -= p * Math.log(p);
    dominanceD += p * p;
    if (s.count === 1) singletons += 1;
    if (s.count === 2) doubletons += 1;
  }

  const simpson1MinusD = nRecords > 0 ? 1 - dominanceD : 0;
  const q1ShannonExp = S > 0 ? Math.exp(shannonH) : 0;
  const q2SimpsonInv = dominanceD > 0 ? 1 / dominanceD : 0;
  const pielouJ = S > 1 ? shannonH / Math.log(S) : S === 1 ? 1 : 0;

  let chao1 = S;
  let chao1Note = 'Estimador Chao1 clásico';
  if (nRecords > 1 && singletons > 0) {
    const corr = (nRecords - 1) / nRecords;
    if (doubletons > 0) {
      chao1 = S + corr * ((singletons * singletons) / (2 * doubletons));
    } else {
      chao1 = S + corr * ((singletons * (singletons - 1)) / 2);
      chao1Note = 'Chao1 corregido por sesgo (sin doubletons)';
    }
  }

  // Chao & Jost (2012) sample completeness / coverage C_hat
  let sampleCompleteness = nRecords > 0 ? 1 : 0;
  if (nRecords > 1 && singletons > 0) {
    const num = (nRecords - 1) * singletons;
    const den = num + 2 * doubletons;
    sampleCompleteness = Math.max(0, Math.min(1, 1 - (singletons / nRecords) * (num / den)));
  }

  return {
    label,
    nRecords,
    nIndividuals: totalIndividuals,
    q0Richness: S,
    q1ShannonExp,
    q2SimpsonInv,
    shannonH,
    simpson1MinusD,
    dominanceD,
    pielouJ,
    singletons,
    doubletons,
    chao1,
    chao1Note,
    sampleCompleteness,
    speciesCounts,
  };
}

export function buildRankAbundance(metrics: DiversityMetrics): RankAbundancePoint[] {
  return metrics.speciesCounts.map((s, idx) => ({
    rank: idx + 1,
    cientifico: s.cientifico,
    comun: s.comun,
    taxonGroup: s.taxonGroup,
    count: s.count,
    relAbundance: s.pct,
    logAbundance: Number(Math.log10(Math.max(0.01, s.pct)).toFixed(3)),
  }));
}

// Fast Lanczos approximation for ln(Gamma(z)) so Mao Tau rarefaction runs in O(1) per species even at N > 2,000
function logFactorialTable(maxN: number): Float64Array {
  const table = new Float64Array(maxN + 1);
  for (let i = 1; i <= maxN; i++) {
    table[i] = table[i - 1] + Math.log(i);
  }
  return table;
}

export function buildRarefactionCurve(metrics: DiversityMetrics, maxPoints = 45): AccumulationPoint[] {
  const N = metrics.nRecords;
  const S = metrics.q0Richness;
  if (N === 0 || S === 0) return [];

  const logFact = logFactorialTable(N);
  const counts = metrics.speciesCounts.map((s) => s.count);
  const steps = new Set<number>([1, N]);
  const stride = Math.max(1, Math.floor(N / maxPoints));
  for (let k = stride; k < N; k += stride) steps.add(k);
  const sortedSteps = [...steps].sort((a, b) => a - b);

  return sortedSteps.map((k) => {
    const logDenom = logFact[N] - logFact[N - k];
    let expected = 0;
    for (const ni of counts) {
      if (k > N - ni) {
        expected += 1;
      } else {
        const logNum = logFact[N - ni] - logFact[N - ni - k];
        expected += 1 - Math.exp(logNum - logDenom);
      }
    }
    return {
      step: k,
      expectedSpecies: Number(expected.toFixed(2)),
    };
  });
}

export function buildTemporalAccumulation(recs: CameraRecord[]): AccumulationPoint[] {
  const valid = recs
    .filter((r) => r.fecha && r.cientifico)
    .sort((a, b) => a.fecha!.getTime() - b.fecha!.getTime());
  if (valid.length === 0) return [];

  const byDay = new Map<string, string[]>();
  for (const r of valid) {
    const d = r.fecha!;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const list = byDay.get(key) ?? [];
    list.push(r.cientifico);
    byDay.set(key, list);
  }

  const seen = new Set<string>();
  const points: AccumulationPoint[] = [];
  let idx = 0;
  for (const [dayKey, spp] of byDay.entries()) {
    idx += 1;
    spp.forEach((sp) => seen.add(sp));
    const [y, m, d] = dayKey.split('-');
    points.push({
      step: idx,
      expectedSpecies: seen.size,
      observedDate: `${d}/${m}/${y}`,
    });
  }
  return points;
}

// Modified Bessel function I0(x) approximation (Abramowitz & Stegun) for von Mises circular KDE
function besselI0(x: number): number {
  const ax = Math.abs(x);
  if (ax < 3.75) {
    const y = (x / 3.75) ** 2;
    return (
      1 +
      y * (3.5156229 + y * (3.0899424 + y * (1.2067492 + y * (0.2659732 + y * (0.0360768 + y * 0.0045813)))))
    );
  }
  const y = 3.75 / ax;
  return (
    (Math.exp(ax) / Math.sqrt(ax)) *
    (0.39894228 +
      y *
        (0.01328592 +
          y *
            (0.00225319 +
              y *
                (-0.00157565 +
                  y * (0.00916281 + y * (-0.02057706 + y * (0.02635537 + y * (-0.01647633 + y * 0.00392377))))))))
  );
}

// Circular KDE evaluated on 24 hours (N_GRID bins) normalized so integral over [0, 24] = 1
export function computeCircularKDE(hours: number[], nGrid = 96, kappa = 4.0): number[] {
  if (hours.length === 0) return new Array(nGrid).fill(0);
  const effKappa = hours.length < 10 ? 3.0 : hours.length < 30 ? 4.2 : kappa;
  const normConst = 2 * Math.PI * besselI0(effKappa);
  const rads = hours.map((h) => (h / 24) * 2 * Math.PI);

  const vals: number[] = [];
  for (let i = 0; i < nGrid; i++) {
    const tHour = (i / nGrid) * 24;
    const theta = (tHour / 24) * 2 * Math.PI;
    let sum = 0;
    for (const r of rads) {
      sum += Math.exp(effKappa * Math.cos(theta - r)) / normConst;
    }
    const densityPerHour = (sum / rads.length) * ((2 * Math.PI) / 24);
    vals.push(densityPerHour);
  }

  const dx = 24 / nGrid;
  const area = vals.reduce((acc, v) => acc + v * dx, 0);
  return area > 0 ? vals.map((v) => v / area) : vals;
}

export function formatHourLabel(hourFloat: number): string {
  const h = Math.floor(hourFloat) % 24;
  const m = Math.round((hourFloat - Math.floor(hourFloat)) * 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function computeOverlapCurves(
  hoursA: number[],
  hoursB: number[],
  threats?: { human?: number[]; dog?: number[]; cat?: number[] },
  nGrid = 96
): { points: KdeCurvePoint[]; stats: OverlapStats } {
  const kdeA = computeCircularKDE(hoursA, nGrid);
  const kdeB = computeCircularKDE(hoursB, nGrid);
  const kdeHuman = threats?.human && threats.human.length > 0 ? computeCircularKDE(threats.human, nGrid) : null;
  const kdeDog = threats?.dog && threats.dog.length > 0 ? computeCircularKDE(threats.dog, nGrid) : null;
  const kdeCat = threats?.cat && threats.cat.length > 0 ? computeCircularKDE(threats.cat, nGrid) : null;

  const dx = 24 / nGrid;
  let overlapSum = 0;
  let peakIdxA = -1;
  let peakValA = -1;
  let peakIdxB = -1;
  let peakValB = -1;

  const points: KdeCurvePoint[] = [];
  for (let i = 0; i < nGrid; i++) {
    const hour = (i / nGrid) * 24;
    const dA = kdeA[i];
    const dB = kdeB[i];
    const ov = hoursA.length > 0 && hoursB.length > 0 ? Math.min(dA, dB) : 0;
    overlapSum += ov * dx;
    if (hoursA.length > 0 && dA > peakValA) {
      peakValA = dA;
      peakIdxA = i;
    }
    if (hoursB.length > 0 && dB > peakValB) {
      peakValB = dB;
      peakIdxB = i;
    }
    points.push({
      hour: Number(hour.toFixed(2)),
      label: formatHourLabel(hour),
      densityA: Number(dA.toFixed(4)),
      densityB: Number(dB.toFixed(4)),
      overlap: Number(ov.toFixed(4)),
      threatHuman: kdeHuman ? Number(kdeHuman[i].toFixed(4)) : undefined,
      threatDog: kdeDog ? Number(kdeDog[i].toFixed(4)) : undefined,
      threatCat: kdeCat ? Number(kdeCat[i].toFixed(4)) : undefined,
    });
  }

  points.push({
    ...points[0],
    hour: 24,
    label: '24:00',
  });

  const delta = Math.max(0, Math.min(1, overlapSum));
  const minN = Math.min(hoursA.length, hoursB.length);
  const deltaType = minN >= 50 ? 'Δ4' : 'Δ1';

  let interpretation = 'Datos insuficientes';
  if (hoursA.length > 0 && hoursB.length > 0) {
    if (delta >= 0.75) interpretation = 'Solapamiento alto';
    else if (delta >= 0.5) interpretation = 'Solapamiento moderado';
    else if (delta >= 0.25) interpretation = 'Solapamiento bajo';
    else interpretation = 'Segregación temporal marcada';
  }

  return {
    points,
    stats: {
      delta,
      deltaType,
      nA: hoursA.length,
      nB: hoursB.length,
      peakHourA: peakIdxA >= 0 ? (peakIdxA / nGrid) * 24 : null,
      peakHourB: peakIdxB >= 0 ? (peakIdxB / nGrid) * 24 : null,
      interpretation,
    },
  };
}

export function computeSingleOverlap(hoursA: number[], hoursB: number[], nGrid = 96): number {
  if (hoursA.length === 0 || hoursB.length === 0) return 0;
  const kdeA = computeCircularKDE(hoursA, nGrid);
  const kdeB = computeCircularKDE(hoursB, nGrid);
  const dx = 24 / nGrid;
  let sum = 0;
  for (let i = 0; i < nGrid; i++) sum += Math.min(kdeA[i], kdeB[i]) * dx;
  return Math.max(0, Math.min(1, sum));
}

export function classifyPeriodCounts(hours: number[]): {
  nocturno: number;
  crepuscular: number;
  diurno: number;
} {
  let nocturno = 0;
  let crepuscular = 0;
  let diurno = 0;
  for (const h of hours) {
    if ((h >= 5 && h < 7) || (h >= 17 && h < 19)) crepuscular++;
    else if (h >= 7 && h < 17) diurno++;
    else nocturno++;
  }
  return { nocturno, crepuscular, diurno };
}

export function exportCleanedCsv(records: CameraRecord[]): void {
  const headers = [
    'dataset',
    'estacion',
    'habitat',
    'estrato',
    'revision',
    'latitud',
    'longitud',
    'coordenadas_corregidas',
    'elevacion_msnm',
    'fecha_hora',
    'estado',
    'video_evaluable',
    'video_con_fauna',
    'cientifico',
    'comun',
    'grupo_taxonomico',
    'orden',
    'familia',
    'individuos',
    'amenaza_tipo',
    'taxonomia_estado',
    'independiente_30min',
    'independiente_60min',
    'hora_confiable',
    'observaciones',
  ];

  const esc = (v: string | number | boolean | null) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (s.includes(';') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [headers.join(';')];
  for (const r of records) {
    lines.push(
      [
        r.datasetLabel,
        r.estacion,
        r.habitat,
        r.dataset === 'dosel' ? 'Dosel' : 'Sotobosque',
        r.revision,
        r.lat,
        r.lon,
        r.coordsCorrected ? 1 : 0,
        r.elevacion ?? '',
        r.fecha ? r.fecha.toISOString().replace('T', ' ').slice(0, 19) : r.fechaRaw,
        r.estado,
        r.videoEvaluable ? 1 : 0,
        r.videoConFauna ? 1 : 0,
        r.cientifico,
        r.comun,
        r.taxonGroup ?? '',
        r.orden,
        r.familia,
        r.individuos,
        r.threatType ?? '',
        r.taxonomiaEstado,
        r.isIndependent30m ? 1 : 0,
        r.isIndependent60m ? 1 : 0,
        r.timestampReliable ? 1 : 0,
        r.observaciones,
      ]
        .map(esc)
        .join(';')
    );
  }

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'jardin_botanico_fauna_completa_rie.csv';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
