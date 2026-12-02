import type { Model } from "../../shared/types";
import { date, money, NIL, num1, price } from "../table/format";

export const MAX_COMPARE = 5;
const DEFAULT_COMPARE = 2;

export type MarkerShape = "circle" | "square" | "diamond" | "triangle" | "cross";

export interface SlotStyle {
  letter: "A" | "B" | "C" | "D" | "E";
  dash: string;
  marker: MarkerShape;
}

export const SLOT_STYLES: readonly SlotStyle[] = [
  { letter: "A", dash: "", marker: "circle" },
  { letter: "B", dash: "6 3", marker: "square" },
  { letter: "C", dash: "2 3", marker: "diamond" },
  { letter: "D", dash: "10 3 2 3", marker: "triangle" },
  { letter: "E", dash: "4 2 1 2", marker: "cross" },
] as const;

export function canAddCompare(ids: readonly string[]): boolean {
  return ids.length < MAX_COMPARE;
}

/**
 * Picks the top DEFAULT_COMPARE scored models by Intelligence, preferring
 * distinct creators for the first two picks so the default view compares peers.
 */
export function defaultCompareIds(models: readonly Model[]): string[] {
  if (!models.length) return [];
  const sorted = [...models].sort((a, b) => b.iq - a.iq);
  const picked: Model[] = [sorted[0]];
  for (const m of sorted) {
    if (picked.length >= DEFAULT_COMPARE) break;
    if (!picked.some((p) => p.creator === m.creator)) picked.push(m);
  }
  for (const m of sorted) {
    if (picked.length >= DEFAULT_COMPARE) break;
    if (!picked.some((p) => p.id === m.id)) picked.push(m);
  }
  return picked.map((m) => m.id);
}

export function toggleCompareId(ids: readonly string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  if (ids.length >= MAX_COMPARE) return [...ids];
  return [...ids, id];
}

export function replaceCompareId(ids: readonly string[], index: number, id: string): string[] {
  if (index < 0 || index >= ids.length) return [...ids];
  const existingIndex = ids.indexOf(id);
  const next = [...ids];
  if (existingIndex !== -1 && existingIndex !== index) {
    // Swap positions so no duplicate IDs appear in the compare set.
    next[existingIndex] = next[index];
  }
  next[index] = id;
  return next;
}

export function resolveCompared(models: readonly Model[], compareIds: readonly string[]): Model[] {
  const byId = new Map(models.map((m) => [m.id, m]));
  const out: Model[] = [];
  const seen = new Set<string>();
  for (const id of compareIds) {
    if (seen.has(id)) continue;
    const m = byId.get(id);
    if (m) {
      out.push(m);
      seen.add(id);
      if (out.length >= MAX_COMPARE) break;
    }
  }
  return out;
}

function iqPerDollar(m: Model): number | null {
  if (m.costPerTask === null || m.costPerTask <= 0) return null;
  return m.iq / m.costPerTask;
}

const CAP_KEYS = ["finance", "strategy", "legal", "engineering", "economics", "healthcare"] as const;

function avgCapabilities(m: Model): number | null {
  let sum = 0;
  let count = 0;
  for (const k of CAP_KEYS) {
    const v = m[k];
    if (v !== null) {
      sum += v;
      count++;
    }
  }
  return count > 0 ? sum / count : null;
}

type BetterDir = "high" | "low" | "none";

interface CompareCell {
  modelId: string;
  raw: number | string | null;
  formatted: string;
  barPct: number;
  isBest: boolean;
  delta: string | null;
}

export interface CompareRow {
  key: string;
  label: string;
  group?: "caps";
  better: BetterDir;
  cells: CompareCell[];
}

interface MetricSpec {
  key: string;
  label: string;
  better: BetterDir;
  group?: "caps";
  get: (m: Model) => number | string | null;
  fmt: (v: any) => string;
}

const fmtRatioNum = (v: number | null): string => {
  if (v === null) return NIL;
  return v >= 100 ? Math.round(v).toString() : v.toFixed(1);
};

const METRICS: readonly MetricSpec[] = [
  { key: "iq", label: "Intel", better: "high", get: (m) => m.iq, fmt: num1 },
  { key: "costPerTask", label: "Cost/task", better: "low", get: (m) => m.costPerTask, fmt: money },
  { key: "iqPerDollar", label: "IQ / $", better: "high", get: iqPerDollar, fmt: fmtRatioNum },
  { key: "priceIn", label: "In $/1M", better: "low", get: (m) => m.priceIn, fmt: price },
  { key: "priceOut", label: "Out $/1M", better: "low", get: (m) => m.priceOut, fmt: price },
  { key: "cachePrice", label: "Cache $/1M", better: "low", get: (m) => m.cachePrice, fmt: price },
  { key: "tps", label: "Tok/s", better: "high", get: (m) => m.tps, fmt: num1 },
  { key: "ttft", label: "TTFT s", better: "low", get: (m) => m.ttft, fmt: num1 },
  { key: "released", label: "Released", better: "none", get: (m) => m.released, fmt: date },
  { key: "finance", label: "Finance", better: "high", group: "caps", get: (m) => m.finance, fmt: num1 },
  { key: "strategy", label: "Strategy", better: "high", group: "caps", get: (m) => m.strategy, fmt: num1 },
  { key: "legal", label: "Legal", better: "high", group: "caps", get: (m) => m.legal, fmt: num1 },
  { key: "engineering", label: "Eng", better: "high", group: "caps", get: (m) => m.engineering, fmt: num1 },
  { key: "economics", label: "Econ", better: "high", group: "caps", get: (m) => m.economics, fmt: num1 },
  { key: "healthcare", label: "Health", better: "high", group: "caps", get: (m) => m.healthcare, fmt: num1 },
];

function formatMultiplier(ratio: number): string {
  if (ratio >= 10) return `${Math.round(ratio)}×`;
  return `${ratio.toFixed(1)}×`;
}

function formatDelta(spec: MetricSpec, val: number, bestVal: number): string | null {
  if (val === bestVal) return null;
  if (spec.better === "high") {
    if (spec.key === "iq" || spec.group === "caps") {
      return `−${(bestVal - val).toFixed(1)}`;
    }
    if (val > 0) {
      return formatMultiplier(val / bestVal);
    }
    return null;
  }
  if (spec.better === "low") {
    if (bestVal > 0) {
      return formatMultiplier(val / bestVal);
    }
    // Best value is 0 (free): show additive difference instead of Infinity×.
    const diff = val - bestVal;
    if (spec.key === "costPerTask") return `+${money(diff)}`;
    if (spec.key === "priceIn" || spec.key === "priceOut" || spec.key === "cachePrice") return `+${price(diff)}`;
    return `+${num1(diff)}`;
  }
  return null;
}

export function buildCompareRows(compared: readonly Model[]): CompareRow[] {
  if (!compared.length) return [];

  return METRICS.map((spec) => {
    const rawVals = compared.map((m) => spec.get(m));
    if (spec.better === "none") {
      return {
        key: spec.key,
        label: spec.label,
        group: spec.group,
        better: spec.better,
        cells: compared.map((m, i) => ({
          modelId: m.id,
          raw: rawVals[i],
          formatted: spec.fmt(rawVals[i]),
          barPct: 0,
          isBest: false,
          delta: null,
        })),
      };
    }

    const nums = rawVals.filter((v): v is number => typeof v === "number");
    const maxNum = nums.length ? Math.max(...nums) : 0;
    const minNum = nums.length ? Math.min(...nums) : 0;
    const hasSpread = nums.length >= 2 && maxNum !== minNum;
    const bestVal = spec.better === "high" ? maxNum : minNum;

    // For IQ and Capabilities, keep bars grounded to the 0–75 benchmark scale when solo,
    // or relative to max when comparing; using max(70, maxNum) aligns with main table bars.
    const scaleMax =
      spec.key === "iq" || spec.group === "caps" ? Math.max(70, maxNum) : maxNum;

    const cells: CompareCell[] = compared.map((m, i) => {
      const val = rawVals[i];
      if (typeof val !== "number") {
        return { modelId: m.id, raw: null, formatted: NIL, barPct: 0, isBest: false, delta: null };
      }
      const isBest = hasSpread && val === bestVal;
      const barPct = scaleMax > 0 ? Math.min(100, Math.max(val === 0 ? 0 : 4, (val / scaleMax) * 100)) : 0;
      const delta = hasSpread ? formatDelta(spec, val, bestVal) : null;
      return {
        modelId: m.id,
        raw: val,
        formatted: spec.fmt(val),
        barPct,
        isBest,
        delta,
      };
    });

    return {
      key: spec.key,
      label: spec.label,
      group: spec.group,
      better: spec.better,
      cells,
    };
  });
}

export interface RadarAxis {
  key: string;
  label: string;
  scores: (number | null)[];
  rawLabels: string[];
}

function normInverseRatio(vals: (number | null)[], refVals: (number | null)[]): (number | null)[] {
  const pool = [...vals, ...refVals].filter((v): v is number => v !== null);
  if (!pool.length) return vals.map(() => null);
  const positives = pool.filter((v) => v > 0);
  const minPositive = positives.length ? Math.min(...positives) : 1;
  const hasZero = pool.some((v) => v === 0);

  return vals.map((v) => {
    if (v === null) return null;
    if (v <= 0) return 100;
    const ratio = (minPositive / v) * (hasZero ? 85 : 100);
    return Math.max(8, Math.min(100, ratio));
  });
}

function normDirectRatio(vals: (number | null)[], refVals: (number | null)[], floorMax = 0): (number | null)[] {
  const pool = [...vals, ...refVals].filter((v): v is number => v !== null);
  if (!pool.length) return vals.map(() => null);
  const maxVal = Math.max(floorMax, ...pool);
  if (maxVal <= 0) return vals.map((v) => (v === null ? null : 0));
  return vals.map((v) => (v === null ? null : Math.max(6, Math.min(100, (v / maxVal) * 100))));
}

/**
 * Computes 0–100 normalized radar profiles (100 = strongest / most efficient).
 * When 2+ models are compared, relative axes (Speed, TTFT, Cost, Input) scale
 * against the compared set for clear separation; IQ and Caps keep the 0–70+ scale.
 */
export function buildRadarAxes(compared: readonly Model[], allModels: readonly Model[] = []): RadarAxis[] {
  if (!compared.length) return [];
  const useAllRef = compared.length === 1 && allModels.length > 1;
  const ref = useAllRef ? allModels : compared;

  const iqs = compared.map((m) => m.iq);
  const iqRef = [...compared, ...allModels].map((m) => m.iq);
  const tpss = compared.map((m) => m.tps);
  const tpsRef = ref.map((m) => m.tps);
  const ttfts = compared.map((m) => m.ttft);
  const ttftRef = ref.map((m) => m.ttft);
  const costs = compared.map((m) => m.costPerTask);
  const costRef = ref.map((m) => m.costPerTask);
  const ins = compared.map((m) => m.priceIn);
  const inRef = ref.map((m) => m.priceIn);
  const caps = compared.map(avgCapabilities);
  const capRef = [...compared, ...allModels].map(avgCapabilities);

  const axes: RadarAxis[] = [
    {
      key: "iq",
      label: "Intel",
      scores: normDirectRatio(iqs, iqRef, 70),
      rawLabels: iqs.map(num1),
    },
    {
      key: "tps",
      label: "Speed",
      scores: normDirectRatio(tpss, tpsRef),
      rawLabels: tpss.map((v) => (v === null ? NIL : `${num1(v)}/s`)),
    },
    {
      key: "ttft",
      label: "Low TTFT",
      scores: normInverseRatio(ttfts, ttftRef),
      rawLabels: ttfts.map((v) => (v === null ? NIL : `${num1(v)}s`)),
    },
    {
      key: "costPerTask",
      label: "Cost eff.",
      scores: normInverseRatio(costs, costRef),
      rawLabels: costs.map(money),
    },
    {
      key: "priceIn",
      label: "In value",
      scores: normInverseRatio(ins, inRef),
      rawLabels: ins.map(price),
    },
    {
      key: "caps",
      label: "Caps",
      scores: normDirectRatio(caps, capRef, 70),
      rawLabels: caps.map(num1),
    },
  ];

  // Omit Capabilities axis only if none of the compared models have any capability scores.
  return axes.filter((a) => a.key !== "caps" || a.scores.some((s) => s !== null));
}

export interface VerdictItem {
  id: string;
  label: string;
  slotIndex: number;
  model: Model;
  stat: string;
  detail: string | null;
}

export function buildVerdict(compared: readonly Model[]): VerdictItem[] {
  if (compared.length < 2) return [];
  const items: VerdictItem[] = [];

  // 1. Highest Intelligence
  const iqSorted = compared.map((m, i) => ({ m, i, v: m.iq })).sort((a, b) => b.v - a.v);
  if (iqSorted[0].v > iqSorted[iqSorted.length - 1].v) {
    const lead = iqSorted[0].v - iqSorted[1].v;
    items.push({
      id: "iq",
      label: "Highest IQ",
      slotIndex: iqSorted[0].i,
      model: iqSorted[0].m,
      stat: num1(iqSorted[0].v),
      detail: lead > 0 ? `+${lead.toFixed(1)} ahead` : "Tied lead",
    });
  }

  // 2. Lowest Cost/task
  const costPairs = compared
    .map((m, i) => ({ m, i, v: m.costPerTask }))
    .filter((x): x is { m: Model; i: number; v: number } => x.v !== null)
    .sort((a, b) => a.v - b.v);
  if (costPairs.length >= 2 && costPairs[0].v < costPairs[costPairs.length - 1].v) {
    const cheapest = costPairs[0];
    const priciest = costPairs[costPairs.length - 1];
    const detail =
      cheapest.v > 0
        ? `${formatMultiplier(priciest.v / cheapest.v)} cheaper vs ${SLOT_STYLES[priciest.i].letter}`
        : `Free vs ${money(priciest.v)}`;
    items.push({
      id: "cost",
      label: "Lowest cost/task",
      slotIndex: cheapest.i,
      model: cheapest.m,
      stat: money(cheapest.v),
      detail,
    });
  }

  // 3. Fastest Tok/s
  const tpsPairs = compared
    .map((m, i) => ({ m, i, v: m.tps }))
    .filter((x): x is { m: Model; i: number; v: number } => x.v !== null)
    .sort((a, b) => b.v - a.v);
  if (tpsPairs.length >= 2 && tpsPairs[0].v > tpsPairs[tpsPairs.length - 1].v) {
    const fastest = tpsPairs[0];
    const slowest = tpsPairs[tpsPairs.length - 1];
    const detail =
      slowest.v > 0
        ? `${formatMultiplier(fastest.v / slowest.v)} faster vs ${SLOT_STYLES[slowest.i].letter}`
        : null;
    items.push({
      id: "tps",
      label: "Fastest output",
      slotIndex: fastest.i,
      model: fastest.m,
      stat: `${num1(fastest.v)} tok/s`,
      detail,
    });
  }

  // 4. Best IQ / $ (or Lowest TTFT fallback if costs missing)
  const valPairs = compared
    .map((m, i) => ({ m, i, v: iqPerDollar(m) }))
    .filter((x): x is { m: Model; i: number; v: number } => x.v !== null)
    .sort((a, b) => b.v - a.v);
  if (valPairs.length >= 2 && valPairs[0].v > valPairs[valPairs.length - 1].v) {
    const bestVal = valPairs[0];
    const nextVal = valPairs[1];
    const ratio = nextVal.v > 0 ? bestVal.v / nextVal.v : 0;
    items.push({
      id: "value",
      label: "Best IQ / $",
      slotIndex: bestVal.i,
      model: bestVal.m,
      stat: `${fmtRatioNum(bestVal.v)} IQ/$`,
      detail: ratio >= 1.05 ? `${formatMultiplier(ratio)} value vs ${SLOT_STYLES[nextVal.i].letter}` : "Tied value",
    });
  } else {
    const ttftPairs = compared
      .map((m, i) => ({ m, i, v: m.ttft }))
      .filter((x): x is { m: Model; i: number; v: number } => x.v !== null)
      .sort((a, b) => a.v - b.v);
    if (ttftPairs.length >= 2 && ttftPairs[0].v < ttftPairs[ttftPairs.length - 1].v) {
      const quick = ttftPairs[0];
      const slow = ttftPairs[ttftPairs.length - 1];
      items.push({
        id: "ttft",
        label: "Lowest TTFT",
        slotIndex: quick.i,
        model: quick.m,
        stat: `${num1(quick.v)} s`,
        detail: quick.v > 0 ? `${formatMultiplier(slow.v / quick.v)} quicker vs ${SLOT_STYLES[slow.i].letter}` : null,
      });
    }
  }

  return items;
}
