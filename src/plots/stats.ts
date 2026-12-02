import type { Model } from "../../shared/types";

export type Direction = "min" | "max";
export type ScaleMode = "log" | "linear";

export interface PlotPoint {
  m: Model;
  x: number;
  y: number;
}

export interface AxisScale {
  mode: ScaleMode;
  domain: [number, number];
  range: [number, number];
  hasZeroLane: boolean;
  zeroX: number | null;
  dividerX: number | null;
  ticks: number[];
  map: (v: number) => number;
}

export interface Insights {
  topIq: Model | null;
  bestValue: Model | null;
  valueKnee: Model | null;
  fastestSmart: Model | null;
  peakSpeed: Model | null;
  speedKnee: Model | null;
  snappiest: Model | null;
  smartestFastTtft: Model | null;
  latencyKnee: Model | null;
}

export interface CreatorStat {
  creator: string;
  color: string;
  count: number;
  minIq: number;
  maxIq: number;
  medianIq: number;
  medianCost: number | null;
  peakModel: Model;
  models: Model[];
}

export interface CreatorInsights {
  topCreator: CreatorStat | null;
  bestValueCreator: CreatorStat | null;
  widestRangeCreator: CreatorStat | null;
}

const isNum = (v: number | null | undefined): v is number =>
  typeof v === "number" && Number.isFinite(v);

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/**
 * Computes the exact 2D Pareto-optimal frontier for arbitrary optimization directions.
 * Returns points ordered along the primary axis so a polyline connects them cleanly.
 */
export function computeParetoFrontier(
  models: Model[],
  getX: (m: Model) => number | null,
  getY: (m: Model) => number | null,
  xDir: Direction,
  yDir: Direction,
): PlotPoint[] {
  const pts: PlotPoint[] = [];
  for (const m of models) {
    const x = getX(m);
    const y = getY(m);
    if (isNum(x) && isNum(y)) pts.push({ m, x, y });
  }
  if (!pts.length) return [];

  pts.sort((a, b) => {
    const dx = xDir === "min" ? a.x - b.x : b.x - a.x;
    if (dx !== 0) return dx;
    return yDir === "max" ? b.y - a.y : a.y - b.y;
  });

  const frontier: PlotPoint[] = [];
  let bestY = yDir === "max" ? -Infinity : Infinity;
  let lastX = NaN;

  for (const p of pts) {
    const betterY = yDir === "max" ? p.y > bestY : p.y < bestY;
    const sameTie = p.x === lastX && p.y === bestY;
    if (betterY || sameTie) {
      frontier.push(p);
      bestY = p.y;
      lastX = p.x;
    }
  }
  return frontier;
}

/**
 * Picks the knee of a Pareto frontier as the point closest to the normalized utopia corner.
 * Uses log10 space when an axis is logarithmic so large outliers do not compress the trade-off.
 */
function computeParetoKnee(
  frontier: PlotPoint[],
  allPoints: PlotPoint[],
  xDir: Direction,
  yDir: Direction,
  xScale: ScaleMode = "linear",
  yScale: ScaleMode = "linear",
): Model | null {
  if (!frontier.length) return null;
  if (frontier.length === 1) return frontier[0].m;

  const tx = (v: number) => (xScale === "log" ? Math.log10(Math.max(v, 1e-6)) : v);
  const ty = (v: number) => (yScale === "log" ? Math.log10(Math.max(v, 1e-6)) : v);

  const xs = allPoints.map((p) => tx(p.x));
  const ys = allPoints.map((p) => ty(p.y));
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  // Exclude $0 points from log-knee calculation if positive points exist, otherwise $0 pins every knee
  const candidates =
    xScale === "log" && frontier.some((p) => p.x > 0)
      ? frontier.filter((p) => p.x > 0)
      : frontier;

  let best: Model | null = null;
  let bestDist = Infinity;

  for (const p of candidates) {
    const nxRaw = (tx(p.x) - minX) / spanX;
    const nyRaw = (ty(p.y) - minY) / spanY;
    const nx = xDir === "min" ? 1 - nxRaw : nxRaw;
    const ny = yDir === "min" ? 1 - nyRaw : nyRaw;
    const dist = Math.hypot(1 - nx, 1 - ny);
    if (dist < bestDist) {
      bestDist = dist;
      best = p.m;
    }
  }
  return best;
}

function niceLinearTicks(minVal: number, maxVal: number, targetCount = 5): {
  min: number;
  max: number;
  ticks: number[];
} {
  if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
    return { min: 0, max: 1, ticks: [0, 0.5, 1] };
  }
  if (minVal === maxVal) {
    const pad = minVal === 0 ? 1 : Math.abs(minVal) * 0.2;
    minVal -= pad;
    maxVal += pad;
  }
  const span = maxVal - minVal;
  const roughStep = span / Math.max(2, targetCount - 1);
  const pow = 10 ** Math.floor(Math.log10(roughStep));
  const frac = roughStep / pow;
  const niceFrac = frac <= 1.2 ? 1 : frac <= 2.2 ? 2 : frac <= 3 ? 2.5 : frac <= 5.5 ? 5 : 10;
  const step = niceFrac * pow;

  const min = Math.floor(minVal / step) * step;
  const max = Math.ceil(maxVal / step) * step;
  const ticks: number[] = [];
  for (let v = min; v <= max + step * 0.001; v += step) {
    ticks.push(Number(v.toPrecision(10)));
  }
  return { min, max, ticks };
}

function niceLogTicks(minPos: number, maxPos: number, compact = false): {
  min: number;
  max: number;
  ticks: number[];
} {
  const safeMin = Math.max(minPos, 1e-6);
  const safeMax = Math.max(maxPos, safeMin * 2);

  // Snap domain bounds to {1, 2, 5} * 10^k with breathing room so edge dots stay inside
  const snapDown = (v: number) => {
    const e = Math.floor(Math.log10(v));
    const base = 10 ** e;
    const f = v / base;
    if (f >= 5) return 5 * base;
    if (f >= 2) return 2 * base;
    return base;
  };
  const snapUp = (v: number) => {
    const e = Math.floor(Math.log10(v));
    const base = 10 ** e;
    const f = v / base;
    if (f <= 1) return base;
    if (f <= 2) return 2 * base;
    if (f <= 5) return 5 * base;
    return 10 * base;
  };

  const min = snapDown(safeMin * 0.78);
  const max = snapUp(safeMax * 1.18);
  const expMin = Math.floor(Math.log10(min));
  const expMax = Math.ceil(Math.log10(max));
  const decades = expMax - expMin;

  const ticks: number[] = [];
  const mults = decades <= 1 ? [1, 2, 5] : decades <= 2 && !compact ? [1, 2, 5] : decades <= 3 && !compact ? [1, 3] : [1];

  for (let e = expMin; e <= expMax; e++) {
    for (const m of mults) {
      const v = Number((m * 10 ** e).toPrecision(6));
      if (v >= min * 0.999 && v <= max * 1.001) {
        ticks.push(v);
      }
    }
  }
  return { min, max, ticks };
}

/**
 * Builds a linear or log10 axis scale. In log mode, optional zero-valued points
 * receive a dedicated left lane so $0 models remain visible without breaking log10.
 */
export function buildAxisScale(opts: {
  values: number[];
  range: [number, number];
  mode: ScaleMode;
  includeZero?: boolean;
  fixedMin?: number;
  fixedMax?: number;
  targetTicks?: number;
  compact?: boolean;
}): AxisScale {
  const { values, range, mode, includeZero = false, fixedMin, fixedMax, targetTicks = 5, compact = false } = opts;
  const [r0, r1] = range;
  const ascending = r1 >= r0;

  if (mode === "linear") {
    const rawMin = fixedMin ?? (values.length ? Math.min(...values) : 0);
    const rawMax = fixedMax ?? (values.length ? Math.max(...values) : 1);
    const nice = niceLinearTicks(
      fixedMin !== undefined ? Math.min(fixedMin, rawMin) : rawMin,
      fixedMax !== undefined ? Math.max(fixedMax, rawMax) : rawMax,
      targetTicks,
    );
    const domMin = fixedMin ?? nice.min;
    const domMax = fixedMax ?? nice.max;
    const span = domMax - domMin || 1;
    const map = (v: number) => r0 + ((v - domMin) / span) * (r1 - r0);
    return {
      mode,
      domain: [domMin, domMax],
      range,
      hasZeroLane: false,
      zeroX: null,
      dividerX: null,
      ticks: nice.ticks.filter((t) => t >= domMin - 1e-9 && t <= domMax + 1e-9),
      map,
    };
  }

  // Log mode
  const pos = values.filter((v) => v > 0);
  const hasZero = includeZero && values.some((v) => v === 0);
  const minPos = pos.length ? Math.min(...pos) : 0.01;
  const maxPos = pos.length ? Math.max(...pos) : 10;
  const nice = niceLogTicks(minPos, maxPos, compact);

  const laneW = hasZero && ascending ? (compact ? 30 : 38) : 0;
  const logStart = ascending ? r0 + laneW : r0;
  const logSpan = r1 - logStart || 1;
  const logMin = Math.log10(nice.min);
  const logMax = Math.log10(nice.max);
  const logDomSpan = logMax - logMin || 1;

  const zeroX = hasZero && ascending ? r0 + Math.round(laneW * 0.42) : null;
  const dividerX = hasZero && ascending ? r0 + laneW - 6 : null;

  const map = (v: number) => {
    if (v <= 0) return zeroX ?? logStart;
    const lv = Math.log10(v);
    return logStart + ((lv - logMin) / logDomSpan) * logSpan;
  };

  return {
    mode,
    domain: [nice.min, nice.max],
    range,
    hasZeroLane: hasZero && ascending,
    zeroX,
    dividerX,
    ticks: nice.ticks,
    map,
  };
}

export function computeInsights(models: Model[]): Insights {
  if (!models.length) {
    return {
      topIq: null,
      bestValue: null,
      valueKnee: null,
      fastestSmart: null,
      peakSpeed: null,
      speedKnee: null,
      snappiest: null,
      smartestFastTtft: null,
      latencyKnee: null,
    };
  }

  let topIq: Model | null = null;
  let bestValue: Model | null = null;
  let bestValueRatio = -Infinity;
  let peakSpeed: Model | null = null;
  let snappiest: Model | null = null;

  const iqList = models.map((m) => m.iq);
  const medIq = median(iqList) ?? 0;
  const smartThreshold = models.some((m) => m.iq >= 45) ? 45 : medIq;

  let fastestSmart: Model | null = null;
  let smartestFastTtft: Model | null = null;

  for (const m of models) {
    if (!topIq || m.iq > topIq.iq) topIq = m;
    if (isNum(m.costPerTask) && m.costPerTask > 0) {
      const ratio = m.iq / m.costPerTask;
      if (ratio > bestValueRatio) {
        bestValueRatio = ratio;
        bestValue = m;
      }
    }
    if (isNum(m.tps)) {
      if (!peakSpeed || m.tps > (peakSpeed.tps ?? -Infinity)) peakSpeed = m;
      if (m.iq >= smartThreshold && (!fastestSmart || m.tps > (fastestSmart.tps ?? -Infinity))) {
        fastestSmart = m;
      }
    }
    if (isNum(m.ttft) && m.ttft > 0) {
      if (!snappiest || m.ttft < (snappiest.ttft ?? Infinity)) snappiest = m;
      if (m.ttft <= 2 && (!smartestFastTtft || m.iq > smartestFastTtft.iq)) {
        smartestFastTtft = m;
      }
    }
  }

  const valuePts = models
    .filter((m) => isNum(m.costPerTask))
    .map((m) => ({ m, x: m.costPerTask!, y: m.iq }));
  const valueFrontier = computeParetoFrontier(models, (m) => m.costPerTask, (m) => m.iq, "min", "max");
  const valueKnee = computeParetoKnee(valueFrontier, valuePts, "min", "max", "log", "linear");

  const speedPts = models
    .filter((m) => isNum(m.tps))
    .map((m) => ({ m, x: m.tps!, y: m.iq }));
  const speedFrontier = computeParetoFrontier(models, (m) => m.tps, (m) => m.iq, "max", "max");
  const speedKnee = computeParetoKnee(speedFrontier, speedPts, "max", "max", "linear", "linear");

  const latencyPts = models
    .filter((m) => isNum(m.ttft) && m.ttft! > 0 && isNum(m.tps))
    .map((m) => ({ m, x: m.ttft!, y: m.tps! }));
  const latencyFrontier = computeParetoFrontier(
    models.filter((m) => isNum(m.ttft) && m.ttft! > 0),
    (m) => m.ttft,
    (m) => m.tps,
    "min",
    "max",
  );
  const latencyKnee = computeParetoKnee(latencyFrontier, latencyPts, "min", "max", "log", "linear");

  return {
    topIq,
    bestValue,
    valueKnee,
    fastestSmart,
    peakSpeed,
    speedKnee,
    snappiest,
    smartestFastTtft,
    latencyKnee,
  };
}

export function computeCreatorStats(models: Model[]): {
  stats: CreatorStat[];
  insights: CreatorInsights;
} {
  const byCreator = new Map<string, Model[]>();
  for (const m of models) {
    const arr = byCreator.get(m.creator) ?? [];
    arr.push(m);
    byCreator.set(m.creator, arr);
  }

  const stats: CreatorStat[] = [];
  for (const [creator, list] of byCreator) {
    const sorted = [...list].sort((a, b) => b.iq - a.iq);
    const iqs = sorted.map((m) => m.iq);
    const costs = sorted.map((m) => m.costPerTask).filter(isNum);
    stats.push({
      creator,
      color: sorted[0].color,
      count: sorted.length,
      minIq: Math.min(...iqs),
      maxIq: Math.max(...iqs),
      medianIq: median(iqs) ?? sorted[0].iq,
      medianCost: median(costs),
      peakModel: sorted[0],
      models: sorted,
    });
  }

  stats.sort((a, b) => b.maxIq - a.maxIq || b.medianIq - a.medianIq);

  const topCreator = stats[0] ?? null;

  let bestValueCreator: CreatorStat | null = null;
  let bestValScore = -Infinity;
  let widestRangeCreator: CreatorStat | null = null;
  let widestSpan = -1;

  for (const c of stats) {
    const span = c.maxIq - c.minIq;
    if (span > widestSpan || (span === widestSpan && c.count > (widestRangeCreator?.count ?? 0))) {
      widestSpan = span;
      widestRangeCreator = c;
    }
    if (c.medianCost !== null && c.medianCost > 0 && c.maxIq >= 35) {
      const score = c.medianIq / c.medianCost;
      if (score > bestValScore) {
        bestValScore = score;
        bestValueCreator = c;
      }
    }
  }

  return {
    stats,
    insights: { topCreator, bestValueCreator, widestRangeCreator },
  };
}
