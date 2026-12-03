import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import type { Model } from "../../shared/types";
import { CreatorLogo } from "../components/CreatorLogo";
import { NIL, date, money, num1 } from "../table/format";
import { splitName } from "../table/group";
import type { PlotProps } from "./registry";
import {
  DOMAIN_COLS,
  buildAxisScale,
  computeCreatorStats,
  computeDomainMatrix,
  computeInsights,
  computeParetoFrontier,
  computeSotaTimeline,
  median,
  releaseTimestamp,
  responseTime,
  type Direction,
  type DomainKey,
  type PlotPoint,
  type ScaleMode,
} from "./stats";

type ChartMode = "value" | "response" | "domains" | "timeline" | "creators";
type ScatterMode = "value" | "response" | "timeline";
type ResponseMetric = 200 | 500 | 2000 | "tps";

const MODES: { id: ChartMode; label: string; short: string }[] = [
  { id: "value", label: "Value Frontier", short: "Value" },
  { id: "response", label: "Response Time", short: "Time" },
  { id: "domains", label: "Domain Matrix", short: "Domains" },
  { id: "timeline", label: "Timeline", short: "Timeline" },
  { id: "creators", label: "Creator Landscape", short: "Creators" },
];

const RESPONSE_METRICS: { id: ResponseMetric; label: string }[] = [
  { id: 200, label: "200 tok" },
  { id: 500, label: "500 tok" },
  { id: 2000, label: "2k tok" },
  { id: "tps", label: "TPS" },
];

const DEFAULT_SCALE: Record<ScatterMode, ScaleMode> = {
  value: "log",
  response: "log",
  timeline: "linear",
};

const fmtCostTick = (v: number): string => {
  if (v === 0) return "$0";
  if (v < 0.01) return `$${Number(v.toFixed(4))}`;
  if (v < 1) return `$${Number(v.toFixed(2))}`;
  if (v < 10 && !Number.isInteger(v)) return `$${Number(v.toFixed(1))}`;
  return `$${Math.round(v)}`;
};

const fmtSecTick = (v: number): string => {
  if (v < 1) return `${Number(v.toFixed(2))}s`;
  if (v < 10 && !Number.isInteger(v)) return `${Number(v.toFixed(1))}s`;
  return `${Math.round(v)}s`;
};

const fmtIntTick = (v: number): string => `${Math.round(v)}`;

const shortDateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYearFmt = new Intl.DateTimeFormat("en-GB", { month: "short", year: "2-digit", timeZone: "UTC" });
const fmtDateTick = (spanDays: number) => (v: number): string => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : spanDays <= 140 ? shortDateFmt.format(d) : monthYearFmt.format(d);
};

const shortName = (name: string, max = 24): string =>
  name.length <= max ? name : `${name.slice(0, max - 1)}…`;

interface ScatterSpec {
  xLabel: string;
  yLabel: string;
  xDir: Direction;
  yDir: Direction;
  includeZeroX: boolean;
  allowZeroX: boolean;
  allowLogX: boolean;
  getX: (m: Model) => number | null;
  getY: (m: Model) => number | null;
  fmtX: (v: number) => string;
  fmtY: (v: number) => string;
  fixedYMin?: number;
}

function buildScatterSpec(mode: ScatterMode, responseMetric: ResponseMetric, spanDays: number): ScatterSpec {
  if (mode === "value") {
    return {
      xLabel: "COST / TASK (USD)",
      yLabel: "INTEL (v5)",
      xDir: "min",
      yDir: "max",
      includeZeroX: true,
      allowZeroX: true,
      allowLogX: true,
      getX: (m) => m.costPerTask,
      getY: (m) => m.iq,
      fmtX: fmtCostTick,
      fmtY: fmtIntTick,
      fixedYMin: 0,
    };
  }
  if (mode === "response") {
    if (responseMetric === "tps") {
      return {
        xLabel: "OUTPUT TOKENS / SEC",
        yLabel: "INTEL (v5)",
        xDir: "max",
        yDir: "max",
        includeZeroX: false,
        allowZeroX: false,
        allowLogX: true,
        getX: (m) => m.tps,
        getY: (m) => m.iq,
        fmtX: fmtIntTick,
        fmtY: fmtIntTick,
        fixedYMin: 0,
      };
    }
    return {
      xLabel: `RESPONSE TIME (${responseMetric} TOK)`,
      yLabel: "INTEL (v5)",
      xDir: "min",
      yDir: "max",
      includeZeroX: false,
      allowZeroX: false,
      allowLogX: true,
      getX: (m) => responseTime(m, responseMetric),
      getY: (m) => m.iq,
      fmtX: fmtSecTick,
      fmtY: fmtIntTick,
      fixedYMin: 0,
    };
  }
  return {
    xLabel: "RELEASE DATE",
    yLabel: "INTEL (v5)",
    xDir: "max",
    yDir: "max",
    includeZeroX: false,
    allowZeroX: false,
    allowLogX: false,
    getX: releaseTimestamp,
    getY: (m) => m.iq,
    fmtX: fmtDateTick(spanDays),
    fmtY: fmtIntTick,
    fixedYMin: 0,
  };
}

export function FrontierPlot({
  models,
  selectedId,
  onSelect,
  compareIds = [],
  onToggleCompare,
}: PlotProps) {
  const uid = useId();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [boxWidth, setBoxWidth] = useState(760);
  const [viewportH, setViewportH] = useState(() =>
    typeof window !== "undefined" ? window.innerHeight : 900,
  );
  const [mode, setMode] = useState<ChartMode>("value");
  const [scales, setScales] = useState<Record<ScatterMode, ScaleMode>>(DEFAULT_SCALE);
  const [responseMetric, setResponseMetric] = useState<ResponseMetric>(500);
  const [domainSort, setDomainSort] = useState<DomainKey>("iq");
  const [domainLimit, setDomainLimit] = useState<15 | 30>(15);
  const [frontierOnly, setFrontierOnly] = useState(false);
  const [showAllCreators, setShowAllCreators] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);

  useEffect(() => {
    const el = canvasRef.current;
    const measure = () => {
      if (el) {
        const w = Math.floor(el.clientWidth);
        if (w > 0) setBoxWidth(w);
      }
      if (typeof window !== "undefined") {
        setViewportH(window.innerHeight);
      }
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" && el ? new ResizeObserver(measure) : null;
    if (ro && el) ro.observe(el);
    window.addEventListener("resize", measure, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  const byId = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const compareSet = useMemo(() => new Set(compareIds), [compareIds]);
  const insights = useMemo(() => computeInsights(models), [models]);
  const creatorData = useMemo(() => computeCreatorStats(models), [models]);

  // Clear stale hover/pin if filter changes remove that model
  const hoveredModel = hoveredId ? byId.get(hoveredId) ?? null : null;
  const pinnedModel = pinnedId ? byId.get(pinnedId) ?? null : null;
  const selectedModel = selectedId ? byId.get(selectedId) ?? null : null;
  const inspected = hoveredModel ?? pinnedModel ?? selectedModel;

  const isCompact = boxWidth < 540;
  const w = Math.max(300, boxWidth);

  const scatterMode: ScatterMode | null =
    mode === "value" || mode === "response" || mode === "timeline" ? mode : null;
  const scaleMode: ScaleMode =
    scatterMode === "response" && responseMetric === "tps"
      ? scales.response === "log"
        ? "log"
        : "linear"
      : scatterMode
        ? scales[scatterMode]
        : "linear";

  const domainData = useMemo(
    () => (mode === "domains" ? computeDomainMatrix(models, domainSort, domainLimit) : null),
    [mode, models, domainSort, domainLimit],
  );

  const scatterData = useMemo(() => {
    if (!scatterMode) return null;
    const dates = scatterMode === "timeline" ? models.map(releaseTimestamp).filter((v): v is number => v !== null) : [];
    const spanDays = dates.length >= 2 ? (Math.max(...dates) - Math.min(...dates)) / 86_400_000 : 365;
    const spec = buildScatterSpec(scatterMode, responseMetric, spanDays);
    const points: PlotPoint[] = [];
    let zeroCount = 0;

    for (const m of models) {
      const x = spec.getX(m);
      const y = spec.getY(m);
      if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (!spec.allowZeroX && x <= 0) continue;
      if (x === 0) zeroCount++;
      points.push({ m, x, y });
    }

    const frontier =
      scatterMode === "timeline"
        ? computeSotaTimeline(points.map((p) => p.m))
        : computeParetoFrontier(
            points.map((p) => p.m),
            spec.getX,
            spec.getY,
            spec.xDir,
            spec.yDir,
          );
    const frontierIds = new Set(frontier.map((p) => p.m.id));
    const missingCount = models.length - points.length;

    return { spec, points, frontier, frontierIds, zeroCount, missingCount };
  }, [models, scatterMode, responseMetric]);

  // Insight chips per mode
  const chips = useMemo(() => {
    const out: { label: string; model: Model }[] = [];
    const seen = new Set<string>();
    const push = (label: string, m: Model | null) => {
      if (!m || seen.has(`${label}:${m.id}`)) return;
      seen.add(`${label}:${m.id}`);
      out.push({ label, model: m });
    };

    if (mode === "value") {
      push("Sweet spot", insights.valueKnee);
      push("Best IQ/$", insights.bestValue);
      push("Peak IQ", insights.topIq);
    } else if (mode === "response") {
      if (responseMetric === "tps") {
        push("Sweet spot", insights.speedKnee);
        push("Fastest smart", insights.fastestSmart);
        push("Peak speed", insights.peakSpeed);
      } else {
        push("Sweet spot", insights.responseKnee);
        push("Smart ≤10s", insights.smartestFastResponse);
        push("Fastest 500t", insights.fastestResponse500);
      }
    } else if (mode === "domains" && domainData) {
      push("Peak IQ", domainData.bestByDomain.iq);
      push("Top Eng", domainData.bestByDomain.engineering);
      push("Top Finance", domainData.bestByDomain.finance);
    } else if (mode === "timeline") {
      push("Latest SOTA", insights.latestSota);
      push("Peak IQ", insights.topIq);
      push("Best IQ/$", insights.bestValue);
    } else {
      push("Peak creator", creatorData.insights.topCreator?.peakModel ?? null);
      push("Best value", creatorData.insights.bestValueCreator?.peakModel ?? null);
      push("Widest lineup", creatorData.insights.widestRangeCreator?.peakModel ?? null);
    }
    return out;
  }, [mode, responseMetric, insights, creatorData, domainData]);

  const toggleScale = () => {
    if (!scatterMode) return;
    setScales((s) => ({
      ...s,
      [scatterMode]: s[scatterMode] === "log" ? "linear" : "log",
    }));
  };

  const handleDotActivate = (m: Model) => {
    setPinnedId((prev) => (prev === m.id && !onSelect ? null : m.id));
    onSelect?.(m.id);
  };

  const inspectChip = (m: Model) => {
    setPinnedId(m.id);
    setHoveredId(null);
  };

  // --- Geometry & Scales for Scatter Views ---
  const scatterRender = useMemo(() => {
    if (!scatterData || !scatterMode) return null;
    const { spec, points, frontier, frontierIds } = scatterData;
    const h = isCompact
      ? Math.max(360, Math.min(460, Math.round(viewportH * 0.52)))
      : Math.max(520, Math.min(720, Math.round(viewportH - 290)));
    const pad = {
      top: 22,
      right: isCompact ? 14 : 24,
      bottom: isCompact ? 42 : 46,
      left: isCompact ? 42 : 54,
    };

    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const xScale = buildAxisScale({
      values: xs,
      range: [pad.left, w - pad.right],
      mode: scaleMode,
      includeZero: spec.includeZeroX,
      fixedMin: scaleMode === "linear" && spec.includeZeroX ? 0 : undefined,
      targetTicks: isCompact ? 4 : 6,
      compact: isCompact,
    });
    const yScale = buildAxisScale({
      values: ys,
      range: [h - pad.bottom, pad.top],
      mode: "linear",
      fixedMin: spec.fixedYMin,
      targetTicks: isCompact ? 4 : 6,
      compact: isCompact,
    });

    const visiblePoints = frontierOnly
      ? points.filter((p) => frontierIds.has(p.m.id) || p.m.id === selectedId || compareSet.has(p.m.id))
      : points;

    // Sort dots so highlighted dots render last (on top)
    const ranked = [...visiblePoints].sort((a, b) => {
      const rank = (id: string) =>
        id === hoveredId ? 4 : id === pinnedId ? 3 : id === selectedId ? 2 : compareSet.has(id) ? 1 : frontierIds.has(id) ? 0.5 : 0;
      return rank(a.m.id) - rank(b.m.id);
    });

    // Quadrant / Sweet-spot zone
    let zone: { x: number; y: number; width: number; height: number; label: string } | null = null;
    let refX: number | null = null;
    let refY: number | null = null;
    let altLabel: { x: number; y: number; text: string } | null = null;

    if (points.length >= 4) {
      const medY = median(ys) ?? 0;
      const medX = median(xs) ?? 0;
      if (scatterMode === "value") {
        const iqCut = ys.some((y) => y >= 45) ? 45 : medY;
        const costCut = xScale.domain[0] < 1 && xScale.domain[1] > 1 ? 1 : medX;
        const zx0 = xScale.range[0];
        const zx1 = Math.max(zx0 + 24, Math.min(xScale.range[1], xScale.map(costCut)));
        const zy0 = pad.top;
        const zy1 = Math.max(zy0 + 18, yScale.map(iqCut));
        zone = { x: zx0, y: zy0, width: zx1 - zx0, height: zy1 - zy0, label: "SWEET SPOT" };
        refX = zx1;
        refY = zy1;
      } else if (scatterMode === "response") {
        const iqCut = ys.some((y) => y >= 45) ? 45 : medY;
        if (responseMetric === "tps") {
          const zx0 = xScale.map(medX);
          const zx1 = xScale.range[1];
          const zy0 = pad.top;
          const zy1 = yScale.map(iqCut);
          if (zx1 > zx0 + 16 && zy1 > zy0 + 16) {
            zone = { x: zx0, y: zy0, width: zx1 - zx0, height: zy1 - zy0, label: "FAST & SMART" };
          }
          refX = zx0;
          refY = zy1;
          altLabel = { x: pad.left + 8, y: pad.top + 14, text: "DEEP REASONERS" };
        } else {
          const timeCut = xScale.domain[0] < 10 && xScale.domain[1] > 10 ? 10 : medX;
          const zx0 = xScale.range[0];
          const zx1 = Math.max(zx0 + 24, Math.min(xScale.range[1], xScale.map(timeCut)));
          const zy0 = pad.top;
          const zy1 = Math.max(zy0 + 18, yScale.map(iqCut));
          zone = { x: zx0, y: zy0, width: zx1 - zx0, height: zy1 - zy0, label: "FAST & SMART" };
          refX = zx1;
          refY = zy1;
          altLabel = { x: w - pad.right - 8, y: pad.top + 14, text: "DEEP THINKING" };
        }
      }
    }

    // Effort-sibling path for the inspected model on Value Frontier
    let siblingPath: { pts: { x: number; y: number; m: Model }[]; line: string } | null = null;
    const activeInspect = hoveredModel ?? pinnedModel;
    if (scatterMode === "value" && activeInspect) {
      const { base } = splitName(activeInspect.name);
      const sibs = visiblePoints
        .filter((p) => p.m.creator === activeInspect.creator && splitName(p.m.name).base === base)
        .sort((a, b) => a.x - b.x || a.y - b.y);
      if (sibs.length >= 2) {
        const pts = sibs.map((s) => ({ x: xScale.map(s.x), y: yScale.map(s.y), m: s.m }));
        siblingPath = { pts, line: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ") };
      }
    }

    // Polyline for frontier: skip duplicate consecutive coordinates
    const frontierCoords = frontier.map((p) => ({
      px: xScale.map(p.x),
      py: yScale.map(p.y),
    }));
    const polylinePoints = frontierCoords.map((c) => `${c.px.toFixed(1)},${c.py.toFixed(1)}`).join(" ");

    // Keep X tick labels spaced by >=38px so adjacent labels never collide on narrow viewports
    const minGap = isCompact ? 38 : 44;
    let lastTickX = xScale.zeroX !== null ? xScale.zeroX : -Infinity;
    const xTicksVisible = xScale.ticks.filter((t) => {
      const x = xScale.map(t);
      if (x - lastTickX < minGap) return false;
      lastTickX = x;
      return true;
    });

    return { h, pad, xScale, yScale, xTicksVisible, ranked, zone, refX, refY, altLabel, polylinePoints, siblingPath };
  }, [scatterData, scatterMode, responseMetric, isCompact, w, viewportH, scaleMode, frontierOnly, selectedId, compareSet, hoveredId, pinnedId, hoveredModel, pinnedModel]);

  // --- Geometry for Creator Landscape ---
  const creatorRender = useMemo(() => {
    if (mode !== "creators") return null;
    const allStats = creatorData.stats;
    const limit = showAllCreators ? allStats.length : Math.min(14, allStats.length);
    const rows = allStats.slice(0, limit);
    const rowH = isCompact ? 30 : 34;
    const pad = {
      top: 22,
      right: isCompact ? 42 : 102,
      bottom: 36,
      left: isCompact ? 96 : 138,
    };
    const h = pad.top + Math.max(1, rows.length) * rowH + pad.bottom;
    const xScale = buildAxisScale({
      values: models.map((m) => m.iq),
      range: [pad.left, w - pad.right],
      mode: "linear",
      fixedMin: 0,
      fixedMax: Math.max(70, Math.ceil((models[0]?.iq ?? 65) / 10) * 10),
      targetTicks: isCompact ? 4 : 7,
      compact: isCompact,
    });
    return { allCount: allStats.length, rows, rowH, pad, h, xScale };
  }, [mode, creatorData, showAllCreators, isCompact, w, models]);

  // Active point coordinates for floating SVG callout
  const activeCallout = useMemo(() => {
    const target = hoveredModel ?? (pinnedModel && !hoveredModel ? pinnedModel : null);
    if (!target) return null;

    if (scatterRender && scatterData && scatterMode) {
      const x = scatterData.spec.getX(target);
      const y = scatterData.spec.getY(target);
      if (x === null || y === null) return null;
      if (!scatterData.spec.allowZeroX && x <= 0) return null;
      const cx = scatterRender.xScale.map(x);
      const cy = scatterRender.yScale.map(y);
      const valText =
        scatterMode === "value"
          ? `IQ ${num1(target.iq)} · ${money(target.costPerTask)}`
          : scatterMode === "response"
            ? responseMetric === "tps"
              ? `IQ ${num1(target.iq)} · ${num1(target.tps)} t/s`
              : `IQ ${num1(target.iq)} · ${fmtSecTick(x)}`
            : `IQ ${num1(target.iq)} · ${date(target.released)}`;
      return {
        m: target,
        cx,
        cy,
        valText,
        bounds: {
          minX: scatterRender.pad.left + 4,
          maxX: w - scatterRender.pad.right - 4,
          minY: scatterRender.pad.top + 4,
          maxY: scatterRender.h - scatterRender.pad.bottom - 4,
        },
      };
    }

    if (creatorRender) {
      const rowIdx = creatorRender.rows.findIndex((r) => r.creator === target.creator);
      if (rowIdx < 0) return null;
      const cx = creatorRender.xScale.map(target.iq);
      const cy = creatorRender.pad.top + rowIdx * creatorRender.rowH + creatorRender.rowH / 2;
      return {
        m: target,
        cx,
        cy,
        valText: `IQ ${num1(target.iq)}${target.costPerTask !== null ? ` · ${money(target.costPerTask)}` : ""}`,
        bounds: {
          minX: creatorRender.pad.left + 4,
          maxX: w - creatorRender.pad.right - 4,
          minY: creatorRender.pad.top + 4,
          maxY: creatorRender.h - creatorRender.pad.bottom - 4,
        },
      };
    }

    return null;
  }, [hoveredModel, pinnedModel, scatterRender, scatterData, scatterMode, responseMetric, creatorRender, w]);

  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;

  const statusNote = useMemo(() => {
    if (mode === "domains" && domainData) {
      return `top ${domainData.rows.length} of ${domainData.total} · sorted by ${DOMAIN_COLS.find((c) => c.key === domainSort)?.label}`;
    }
    if (!scatterData) {
      return `${creatorData.stats.length} creators · ${models.length} models`;
    }
    const { points, frontier, zeroCount, missingCount } = scatterData;
    const parts = [`${points.length}/${models.length} plotted`, `${frontier.length} ${scatterMode === "timeline" ? "SOTA" : "frontier"}`];
    if (zeroCount > 0 && scatterMode === "value") parts.push(`${zeroCount} at $0`);
    if (missingCount > 0) parts.push(`${missingCount} unmeasured`);
    return parts.join(" · ");
  }, [mode, domainData, domainSort, scatterData, scatterMode, creatorData.stats.length, models.length]);

  const isParetoActive =
    inspected && scatterData ? scatterData.frontierIds.has(inspected.id) : false;

  return (
    <div class="plot-card">
      {/* Header: Mode tabs + scale/frontier controls */}
      <div class="plot-head">
        <div class="plot-tabs" role="tablist" aria-label="Chart views">
          {MODES.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={mode === tab.id}
              class="plot-tab"
              onClick={() => setMode(tab.id)}
            >
              {isCompact ? tab.short : tab.label}
            </button>
          ))}
        </div>

        <div class="plot-controls">
          {mode === "response" &&
            RESPONSE_METRICS.map((rm) => (
              <button
                key={String(rm.id)}
                type="button"
                class="plot-ctrl mono"
                aria-pressed={responseMetric === rm.id}
                onClick={() => setResponseMetric(rm.id)}
              >
                {rm.label}
              </button>
            ))}
          {scatterMode && (
            <>
              <button
                type="button"
                class="plot-ctrl"
                aria-pressed={frontierOnly}
                onClick={() => setFrontierOnly((v) => !v)}
                title={scatterMode === "timeline" ? "Show only SOTA timeline models" : "Show only Pareto-optimal models"}
              >
                {scatterMode === "timeline" ? "SOTA only" : "Frontier only"}
              </button>
              {scatterData?.spec.allowLogX && (
                <button
                  type="button"
                  class="plot-ctrl mono"
                  aria-pressed={scaleMode === "log"}
                  onClick={toggleScale}
                  title="Toggle logarithmic or linear X axis"
                >
                  {scaleMode === "log" ? "Log X" : "Linear X"}
                </button>
              )}
            </>
          )}
          {mode === "domains" && models.length > 15 && (
            <button
              type="button"
              class="plot-ctrl mono"
              aria-pressed={domainLimit === 30}
              onClick={() => setDomainLimit((v) => (v === 15 ? 30 : 15))}
            >
              {domainLimit === 30 ? "Top 15" : "Top 30"}
            </button>
          )}
          {mode === "creators" && creatorRender && creatorRender.allCount > 14 && (
            <button
              type="button"
              class="plot-ctrl mono"
              aria-pressed={showAllCreators}
              onClick={() => setShowAllCreators((v) => !v)}
            >
              {showAllCreators ? `Top 14` : `All (${creatorRender.allCount})`}
            </button>
          )}
        </div>
      </div>

      {/* Chart box: Insight chips + SVG Canvas + Inspector */}
      <div class="plot-box">
        <div class="plot-insights">
        <div class="plot-chips">
          {chips.map((c) => {
            const active = inspected?.id === c.model.id;
            return (
              <button
                key={`${c.label}-${c.model.id}`}
                type="button"
                class="plot-chip"
                aria-pressed={active}
                onClick={() => inspectChip(c.model)}
              >
                <span class="chip-k">{c.label}</span>
                <span class="chip-dot" style={{ background: c.model.color }} aria-hidden="true" />
                <span class="chip-v">{shortName(c.model.name, isCompact ? 18 : 26)}</span>
              </button>
            );
          })}
        </div>
        <span class="plot-note mono">{statusNote}</span>
      </div>

      {/* SVG Canvas */}
      <div class="plot-canvas" ref={canvasRef}>
        {scatterRender && scatterData && scatterMode && (
          <svg
            class="plot-svg"
            viewBox={`0 0 ${w} ${scatterRender.h}`}
            width={w}
            height={scatterRender.h}
            role="img"
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <title id={titleId}>{MODES.find((m) => m.id === mode)?.label}</title>
            <desc id={descId}>
              Scatter plot of {scatterData.points.length} models with {scatterData.frontier.length} Pareto-optimal points.
            </desc>

            {/* Sweet-spot / Quadrant highlight */}
            {scatterRender.zone && (
              <g class="plot-zone">
                <rect
                  x={scatterRender.zone.x}
                  y={scatterRender.zone.y}
                  width={scatterRender.zone.width}
                  height={scatterRender.zone.height}
                  rx="6"
                />
                <text
                  x={scatterRender.zone.x + 8}
                  y={scatterRender.zone.y + 14}
                  class="plot-zone-lbl mono"
                >
                  {scatterRender.zone.label}
                </text>
              </g>
            )}

            {scatterRender.altLabel && (
              <text
                x={scatterRender.altLabel.x}
                y={scatterRender.altLabel.y}
                text-anchor={scatterMode === "response" && responseMetric !== "tps" ? "end" : "start"}
                class="plot-zone-lbl mono"
              >
                {scatterRender.altLabel.text}
              </text>
            )}

            {/* Gridlines */}
            <g class="plot-grid">
              {scatterRender.yScale.ticks.map((t) => {
                const y = scatterRender.yScale.map(t);
                return (
                  <g key={`y-${t}`}>
                    <line x1={scatterRender.pad.left} y1={y} x2={w - scatterRender.pad.right} y2={y} />
                    <text
                      x={scatterRender.pad.left - 8}
                      y={y + 3.5}
                      text-anchor="end"
                      class="plot-tick mono"
                    >
                      {scatterData.spec.fmtY(t)}
                    </text>
                  </g>
                );
              })}

              {scatterRender.xScale.hasZeroLane && scatterRender.xScale.zeroX !== null && (
                <g>
                  {scatterRender.xScale.dividerX !== null && (
                    <line
                      x1={scatterRender.xScale.dividerX}
                      y1={scatterRender.pad.top}
                      x2={scatterRender.xScale.dividerX}
                      y2={scatterRender.h - scatterRender.pad.bottom}
                      class="plot-divider"
                    />
                  )}
                  <text
                    x={scatterRender.xScale.zeroX}
                    y={scatterRender.h - scatterRender.pad.bottom + 16}
                    text-anchor="middle"
                    class="plot-tick mono"
                  >
                    $0
                  </text>
                </g>
              )}

              {scatterRender.xTicksVisible.map((t) => {
                const x = scatterRender.xScale.map(t);
                return (
                  <g key={`x-${t}`}>
                    <line x1={x} y1={scatterRender.pad.top} x2={x} y2={scatterRender.h - scatterRender.pad.bottom} />
                    <text
                      x={x}
                      y={scatterRender.h - scatterRender.pad.bottom + 16}
                      text-anchor="middle"
                      class="plot-tick mono"
                    >
                      {scatterData.spec.fmtX(t)}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Reference threshold lines */}
            {scatterRender.refX !== null && (
              <line
                x1={scatterRender.refX}
                y1={scatterRender.pad.top}
                x2={scatterRender.refX}
                y2={scatterRender.h - scatterRender.pad.bottom}
                class="plot-ref"
              />
            )}
            {scatterRender.refY !== null && (
              <line
                x1={scatterRender.pad.left}
                y1={scatterRender.refY}
                x2={w - scatterRender.pad.right}
                y2={scatterRender.refY}
                class="plot-ref"
              />
            )}

            {/* Axes */}
            <g class="plot-axes">
              <line
                x1={scatterRender.pad.left}
                y1={scatterRender.h - scatterRender.pad.bottom}
                x2={w - scatterRender.pad.right}
                y2={scatterRender.h - scatterRender.pad.bottom}
              />
              <line
                x1={scatterRender.pad.left}
                y1={scatterRender.pad.top}
                x2={scatterRender.pad.left}
                y2={scatterRender.h - scatterRender.pad.bottom}
              />
              <text
                x={(scatterRender.pad.left + (w - scatterRender.pad.right)) / 2}
                y={scatterRender.h - 6}
                text-anchor="middle"
                class="plot-ax-lbl mono"
              >
                {scatterData.spec.xLabel}
                {scaleMode === "log" ? " · LOG" : ""}
              </text>
              <text
                x={14}
                y={(scatterRender.pad.top + (scatterRender.h - scatterRender.pad.bottom)) / 2}
                text-anchor="middle"
                transform={`rotate(-90 14 ${(scatterRender.pad.top + (scatterRender.h - scatterRender.pad.bottom)) / 2})`}
                class="plot-ax-lbl mono"
              >
                {scatterData.spec.yLabel}
              </text>
            </g>

            {/* Pareto Frontier Polyline */}
            {scatterData.frontier.length > 1 && (
              <polyline points={scatterRender.polylinePoints} class="plot-frontier" />
            )}

            {/* Effort-sibling path for hovered/pinned family */}
            {scatterRender.siblingPath && (
              <g class="plot-siblings" pointer-events="none">
                <polyline points={scatterRender.siblingPath.line} class="plot-sibling-line" />
                {scatterRender.siblingPath.pts.map((pt) => (
                  <circle key={`sib-${pt.m.id}`} cx={pt.x} cy={pt.y} r={8.5} class="plot-sibling-ring" />
                ))}
              </g>
            )}

            {/* Scatter Dots */}
            <g class="plot-dots">
              {scatterRender.ranked.map(({ m, x, y }) => {
                const cx = scatterRender.xScale.map(x);
                const cy = scatterRender.yScale.map(y);
                const isFrontier = scatterData.frontierIds.has(m.id);
                const isSelected = selectedId === m.id;
                const isCompared = compareSet.has(m.id);
                const isActive = hoveredId === m.id || pinnedId === m.id;
                const baseR = isCompact ? (isFrontier ? 5.2 : 4.2) : isFrontier ? 6.2 : 5;
                const r = isActive ? baseR + 2 : baseR;

                return (
                  <g
                    key={m.id}
                    class="plot-pt"
                    tabIndex={0}
                    role="button"
                    aria-label={`${m.name} (${m.creator}), IQ ${num1(m.iq)}, Cost ${money(m.costPerTask)}, ${num1(m.tps)} tok/s`}
                    onMouseEnter={() => setHoveredId(m.id)}
                    onMouseLeave={() => setHoveredId((prev) => (prev === m.id ? null : prev))}
                    onFocus={() => setHoveredId(m.id)}
                    onBlur={() => setHoveredId((prev) => (prev === m.id ? null : prev))}
                    onClick={() => handleDotActivate(m)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleDotActivate(m);
                      }
                    }}
                  >
                    {/* Invisible generous hit target for touch */}
                    <circle cx={cx} cy={cy} r={isCompact ? 13 : 10} fill="transparent" />
                    {isSelected && (
                      <circle cx={cx} cy={cy} r={r + 5} class="ring-select" />
                    )}
                    {isCompared && (
                      <circle cx={cx} cy={cy} r={r + 3.2} class="ring-compare" />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill={m.color}
                      class={isFrontier ? "dot-frontier" : "dot-base"}
                    />
                    {isActive && <circle cx={cx} cy={cy} r={r + 2.5} class="ring-active" />}
                  </g>
                );
              })}
            </g>

            {/* Floating callout inside SVG bounds */}
            {activeCallout && (
              <PlotCallout
                name={shortName(activeCallout.m.name, isCompact ? 18 : 26)}
                val={activeCallout.valText}
                cx={activeCallout.cx}
                cy={activeCallout.cy}
                bounds={activeCallout.bounds}
              />
            )}
          </svg>
        )}

        {/* Domain Matrix View */}
        {mode === "domains" && domainData && (
          <div class="dm-wrap" role="region" aria-label="Domain capability matrix" tabIndex={0}>
            <table class="dm-table">
              <thead>
                <tr>
                  <th scope="col" class="dm-model-col">Model</th>
                  <th scope="col" class="dm-num">Cost</th>
                  {DOMAIN_COLS.map((col) => {
                    const sorted = domainSort === col.key;
                    return (
                      <th key={col.key} scope="col" class="dm-num" aria-sort={sorted ? "descending" : undefined}>
                        <button
                          type="button"
                          class={`dm-sort${sorted ? " is-sorted" : ""}`}
                          onClick={() => setDomainSort(col.key)}
                        >
                          {isCompact ? col.short : col.label}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {domainData.rows.map((m) => {
                  const isActive = inspected?.id === m.id;
                  const isSelected = selectedId === m.id;
                  return (
                    <tr
                      key={m.id}
                      class={`dm-row${isActive ? " is-active" : ""}${isSelected ? " is-selected" : ""}`}
                      onMouseEnter={() => setHoveredId(m.id)}
                      onMouseLeave={() => setHoveredId((prev) => (prev === m.id ? null : prev))}
                      onClick={() => handleDotActivate(m)}
                    >
                      <td class="dm-model">
                        <span class="dm-bar" style={{ background: m.color }} aria-hidden="true" />
                        <span class="dm-logo">
                          <CreatorLogo name={m.creator} />
                        </span>
                        <span class="dm-name">{shortName(m.name, isCompact ? 22 : 34)}</span>
                      </td>
                      <td class={`dm-num mono${m.costPerTask === null ? " nil" : ""}`}>{money(m.costPerTask)}</td>
                      {DOMAIN_COLS.map((col) => {
                        const v = m[col.key];
                        const max = domainData.maxByDomain[col.key] || 100;
                        const pct = v === null ? 0 : Math.max(0, Math.min(100, (v / max) * 100));
                        const alpha = v === null ? 0 : Math.round(4 + (pct / 100) * 24);
                        return (
                          <td
                            key={col.key}
                            class={`dm-num dm-cell mono${v === null ? " nil" : ""}${domainSort === col.key ? " is-col" : ""}`}
                            style={v !== null ? { background: `color-mix(in srgb, ${m.color} ${alpha}%, transparent)` } : undefined}
                          >
                            {num1(v)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Creator Landscape Dumbbell View */}
        {creatorRender && (
          <svg
            class="plot-svg"
            viewBox={`0 0 ${w} ${creatorRender.h}`}
            width={w}
            height={creatorRender.h}
            role="img"
            aria-labelledby={titleId}
            aria-describedby={descId}
          >
            <title id={titleId}>Creator Landscape</title>
            <desc id={descId}>
              Intelligence score range across {creatorRender.rows.length} model creators sorted by peak score.
            </desc>

            {/* Vertical gridlines */}
            <g class="plot-grid">
              {creatorRender.xScale.ticks.map((t) => {
                const x = creatorRender.xScale.map(t);
                return (
                  <g key={`cx-${t}`}>
                    <line
                      x1={x}
                      y1={creatorRender.pad.top}
                      x2={x}
                      y2={creatorRender.h - creatorRender.pad.bottom}
                    />
                    <text
                      x={x}
                      y={creatorRender.h - creatorRender.pad.bottom + 16}
                      text-anchor="middle"
                      class="plot-tick mono"
                    >
                      {fmtIntTick(t)}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Axis label */}
            <text
              x={(creatorRender.pad.left + (w - creatorRender.pad.right)) / 2}
              y={creatorRender.h - 4}
              text-anchor="middle"
              class="plot-ax-lbl mono"
            >
              INTELLIGENCE INDEX (v5) · MIN TO PEAK
            </text>

            {/* Creator Rows */}
            {creatorRender.rows.map((row, idx) => {
              const y = creatorRender.pad.top + idx * creatorRender.rowH + creatorRender.rowH / 2;
              const xMin = creatorRender.xScale.map(row.minIq);
              const xMax = creatorRender.xScale.map(row.maxIq);

              // Sort ascending IQ so we can slightly stagger dense dots in the same row
              const ascModels = [...row.models].sort((a, b) => a.iq - b.iq);
              let lastPx = -Infinity;
              let staggerIdx = 0;

              return (
                <g key={row.creator} class="cr-row">
                  {/* Subtle zebra band on alternating rows */}
                  {idx % 2 === 0 && (
                    <rect
                      x={4}
                      y={y - creatorRender.rowH / 2 + 1}
                      width={w - 8}
                      height={creatorRender.rowH - 2}
                      rx="6"
                      class="cr-band"
                    />
                  )}

                  {/* Creator name + color swatch */}
                  <rect
                    x={8}
                    y={y - 6}
                    width="4"
                    height="12"
                    rx="2"
                    fill={row.color}
                  />
                  <text
                    x={18}
                    y={y + 4}
                    class="cr-name"
                  >
                    {shortName(row.creator, isCompact ? 12 : 17)}
                  </text>

                  {/* Spread track */}
                  {row.count > 1 && (
                    <line
                      x1={xMin}
                      y1={y}
                      x2={xMax}
                      y2={y}
                      stroke={row.color}
                      class="cr-track"
                    />
                  )}

                  {/* Individual model dots along creator's track */}
                  {ascModels.map((m) => {
                    const cx = creatorRender.xScale.map(m.iq);
                    if (Math.abs(cx - lastPx) < 7) {
                      staggerIdx = (staggerIdx + 1) % 3;
                    } else {
                      staggerIdx = 0;
                    }
                    lastPx = cx;
                    const dy = staggerIdx === 0 ? 0 : staggerIdx === 1 ? -3 : 3;
                    const cy = y + dy;
                    const isSelected = selectedId === m.id;
                    const isCompared = compareSet.has(m.id);
                    const isActive = hoveredId === m.id || pinnedId === m.id;
                    const isPeak = m.id === row.peakModel.id;
                    const r = isActive ? 6.5 : isPeak ? 5.2 : 4;

                    return (
                      <g
                        key={m.id}
                        class="plot-pt"
                        tabIndex={0}
                        role="button"
                        aria-label={`${m.name} (${m.creator}), IQ ${num1(m.iq)}, Cost ${money(m.costPerTask)}`}
                        onMouseEnter={() => setHoveredId(m.id)}
                        onMouseLeave={() => setHoveredId((prev) => (prev === m.id ? null : prev))}
                        onFocus={() => setHoveredId(m.id)}
                        onBlur={() => setHoveredId((prev) => (prev === m.id ? null : prev))}
                        onClick={() => handleDotActivate(m)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleDotActivate(m);
                          }
                        }}
                      >
                        <circle cx={cx} cy={cy} r={10} fill="transparent" />
                        {isSelected && <circle cx={cx} cy={cy} r={r + 4.5} class="ring-select" />}
                        {isCompared && <circle cx={cx} cy={cy} r={r + 3} class="ring-compare" />}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={m.color}
                          class={isPeak ? "dot-frontier" : "dot-base"}
                        />
                        {isActive && <circle cx={cx} cy={cy} r={r + 2.5} class="ring-active" />}
                      </g>
                    );
                  })}

                  {/* Right summary: Peak IQ + median cost on desktop */}
                  <text
                    x={w - 8}
                    y={y + 4}
                    text-anchor="end"
                    class="cr-stat mono"
                  >
                    {isCompact
                      ? num1(row.maxIq)
                      : `${num1(row.maxIq)} · ${row.medianCost !== null ? money(row.medianCost) : NIL}`}
                  </text>
                </g>
              );
            })}

            {activeCallout && (
              <PlotCallout
                name={shortName(activeCallout.m.name, isCompact ? 18 : 26)}
                val={activeCallout.valText}
                cx={activeCallout.cx}
                cy={activeCallout.cy}
                bounds={activeCallout.bounds}
              />
            )}
          </svg>
        )}
      </div>

      {/* Pinned Inspector Bar */}
      <div class="plot-inspector" aria-live="polite">
        {inspected ? (
          <>
            <div class="insp-who">
              <span class="insp-logo">
                <CreatorLogo name={inspected.creator} />
              </span>
              <div class="insp-titles">
                <span class="insp-name">{inspected.name}</span>
                <span class="insp-sub">
                  {inspected.creator}
                  {isParetoActive && <span class="insp-badge">Pareto</span>}
                </span>
              </div>
            </div>

            <dl class="insp-metrics mono">
              <div>
                <dt>Intel</dt>
                <dd>{num1(inspected.iq)}</dd>
              </div>
              <div>
                <dt>Cost/task</dt>
                <dd class={inspected.costPerTask === null ? "nil" : undefined}>{money(inspected.costPerTask)}</dd>
              </div>
              <div>
                <dt>Tok/s</dt>
                <dd class={inspected.tps === null ? "nil" : undefined}>{num1(inspected.tps)}</dd>
              </div>
              <div>
                <dt>TTFT</dt>
                <dd class={inspected.ttft === null ? "nil" : undefined}>
                  {inspected.ttft === null ? NIL : `${num1(inspected.ttft)}s`}
                </dd>
              </div>
            </dl>

            <div class="insp-actions">
              {onSelect && (
                <button
                  type="button"
                  class="plot-act"
                  aria-pressed={selectedId === inspected.id}
                  onClick={() => onSelect(inspected.id)}
                >
                  {selectedId === inspected.id ? "Selected" : "Select"}
                </button>
              )}
              {onToggleCompare && (
                <button
                  type="button"
                  class="plot-act"
                  aria-pressed={compareSet.has(inspected.id)}
                  onClick={() => onToggleCompare(inspected.id)}
                >
                  {compareSet.has(inspected.id) ? "In compare" : "+ Compare"}
                </button>
              )}
              {pinnedId === inspected.id && !hoveredModel && (
                <button
                  type="button"
                  class="plot-dismiss"
                  aria-label="Clear pinned model"
                  onClick={() => setPinnedId(null)}
                >
                  ×
                </button>
              )}
            </div>
          </>
        ) : (
          <p class="insp-empty">
            Hover, focus, or tap any point to inspect metrics{onSelect || onToggleCompare ? " and select or compare" : ""}.
          </p>
        )}
      </div>
      </div>
    </div>
  );
}

function PlotCallout({
  name,
  val,
  cx,
  cy,
  bounds,
}: {
  name: string;
  val: string;
  cx: number;
  cy: number;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}) {
  const boxW = Math.max(124, Math.max(name.length, val.length) * 7.2 + 20);
  const boxH = 38;
  const rawX = cx + 10 + boxW > bounds.maxX ? cx - boxW - 10 : cx + 10;
  const x = Math.max(bounds.minX, Math.min(bounds.maxX - boxW, rawX));
  const rawY = cy - boxH - 8 < bounds.minY ? cy + 10 : cy - boxH - 8;
  const y = Math.max(bounds.minY, Math.min(bounds.maxY - boxH, rawY));

  return (
    <g class="plot-tip" pointer-events="none">
      <rect x={x} y={y} width={boxW} height={boxH} rx="8" />
      <text x={x + 10} y={y + 15} class="tip-name">
        {name}
      </text>
      <text x={x + 10} y={y + 30} class="tip-val mono">
        {val}
      </text>
    </g>
  );
}
