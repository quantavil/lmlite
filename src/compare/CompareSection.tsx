import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import type { Model } from "../../shared/types";
import { CreatorLogo } from "../components/CreatorLogo";
import { num1 } from "../table/format";
import "../styles/compare.css";
import {
  buildCompareRows,
  buildRadarAxes,
  buildVerdict,
  canAddCompare,
  MAX_COMPARE,
  resolveCompared,
  SLOT_STYLES,
  type MarkerShape,
  type RadarAxis,
} from "./compare";

export interface CompareSectionProps {
  models: Model[];
  compareIds: string[];
  onToggle: (id: string) => void;
  onReplace: (index: number, id: string) => void;
  onReset: () => void;
  onClear: () => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function Marker({
  shape,
  cx,
  cy,
  color,
  r = 4.2,
  stroke = "#fbf8ef",
}: {
  shape: MarkerShape;
  cx: number;
  cy: number;
  color: string;
  r?: number;
  stroke?: string;
}) {
  if (shape === "circle") {
    return <circle cx={cx} cy={cy} r={r} fill={color} stroke={stroke} stroke-width="1.5" />;
  }
  if (shape === "square") {
    const s = r * 1.65;
    return (
      <rect
        x={cx - s / 2}
        y={cy - s / 2}
        width={s}
        height={s}
        rx="1.2"
        fill={color}
        stroke={stroke}
        stroke-width="1.5"
      />
    );
  }
  if (shape === "diamond") {
    const d = r * 1.25;
    const pts = `${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}`;
    return <polygon points={pts} fill={color} stroke={stroke} stroke-width="1.5" />;
  }
  if (shape === "triangle") {
    const h = r * 1.3;
    const pts = `${cx},${cy - h} ${cx + h * 0.95},${cy + h * 0.78} ${cx - h * 0.95},${cy + h * 0.78}`;
    return <polygon points={pts} fill={color} stroke={stroke} stroke-width="1.5" />;
  }
  const arm = r * 1.15;
  return (
    <g>
      <circle cx={cx} cy={cy} r={arm + 1.2} fill={stroke} />
      <path
        d={`M${cx - arm} ${cy}H${cx + arm}M${cx} ${cy - arm}V${cy + arm}`}
        stroke={color}
        stroke-width="2.4"
        stroke-linecap="round"
      />
    </g>
  );
}

function AddCombobox({
  models,
  compareIds,
  disabled,
  onSelect,
}: {
  models: Model[];
  compareIds: string[];
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [popPos, setPopPos] = useState<{ fixedTop?: number; alignRight?: boolean }>({});
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedSet = useMemo(() => new Set(compareIds), [compareIds]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...models].sort((a, b) => b.iq - a.iq);
    const filtered = q
      ? sorted.filter((m) => m.name.toLowerCase().includes(q) || m.creator.toLowerCase().includes(q))
      : sorted;
    return filtered.slice(0, 40);
  }, [models, query]);

  useEffect(() => {
    if (!menuOpen) return;
    inputRef.current?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [menuOpen]);

  useLayoutEffect(() => {
    if (!menuOpen) return;
    const place = () => {
      const el = wrapRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (window.innerWidth <= 640) {
        const top = Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 280));
        setPopPos({ fixedTop: Math.round(top), alignRight: false });
      } else {
        setPopPos({
          fixedTop: undefined,
          alignRight: r.left + 340 > window.innerWidth - 16,
        });
      }
    };
    place();
    window.addEventListener("resize", place, { passive: true });
    window.addEventListener("scroll", place, { passive: true, capture: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, { capture: true });
    };
  }, [menuOpen]);

  useEffect(() => {
    if (disabled && menuOpen) setMenuOpen(false);
  }, [disabled, menuOpen]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, menuOpen]);

  const pick = (id: string) => {
    onSelect(id);
    if (!selectedSet.has(id) && compareIds.length + 1 >= MAX_COMPARE) {
      setMenuOpen(false);
    }
    setQuery("");
  };

  const onInputKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setMenuOpen(false);
      return;
    }
    if (!matches.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % matches.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + matches.length) % matches.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const hit = matches[activeIdx];
      if (hit) pick(hit.id);
    }
  };

  return (
    <div class="cmp-add" ref={wrapRef}>
      <button
        type="button"
        class="cmp-add-btn"
        disabled={disabled}
        aria-expanded={menuOpen}
        aria-haspopup="listbox"
        title={disabled ? `Maximum ${MAX_COMPARE} models selected` : "Add a model to compare"}
        onClick={() => setMenuOpen((o) => !o)}
      >
        {disabled ? `Max ${MAX_COMPARE}/${MAX_COMPARE}` : "+ Add model"}
      </button>
      {menuOpen && !disabled && (
        <div
          class={`cmp-pop${popPos.alignRight ? " right" : ""}`}
          style={popPos.fixedTop !== undefined ? { top: `${popPos.fixedTop}px` } : undefined}
          role="dialog"
          aria-label="Add model to compare"
        >
          <div class="cmp-pop-search">
            <input
              ref={inputRef}
              type="search"
              placeholder="Search model or creator…"
              aria-label="Search models to add"
              value={query}
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
              onKeyDown={onInputKeyDown}
            />
          </div>
          <ul class="cmp-pop-list" role="listbox" aria-label="Models">
            {matches.length === 0 ? (
              <li class="cmp-pop-empty">No matching models</li>
            ) : (
              matches.map((m, idx) => {
                const isSelected = selectedSet.has(m.id);
                return (
                  <li key={m.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      class={`cmp-pop-opt${idx === activeIdx ? " active" : ""}${isSelected ? " picked" : ""}`}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => pick(m.id)}
                    >
                      <span class="cmp-dot" style={{ "--c": m.color }} aria-hidden="true" />
                      <span class="cmp-pop-meta">
                        <span class="cmp-pop-name">{m.name}</span>
                        <span class="cmp-pop-sub">{m.creator}</span>
                      </span>
                      <span class="cmp-pop-iq mono">{num1(m.iq)}</span>
                      <span class="cmp-pop-mark" aria-hidden="true">{isSelected ? "✓" : "+"}</span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

function RadarChart({
  compared,
  axes,
  hoverSlot,
  onHoverSlot,
}: {
  compared: Model[];
  axes: RadarAxis[];
  hoverSlot: number | null;
  onHoverSlot: (slot: number | null) => void;
}) {
  const cx = 170;
  const cy = 160;
  const radius = 100;
  const rings = [25, 50, 75, 100];
  const n = axes.length;

  const pointAt = (axisIdx: number, pct: number) => {
    const angle = -Math.PI / 2 + (axisIdx * 2 * Math.PI) / n;
    const r = (pct / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      cos: Math.cos(angle),
      sin: Math.sin(angle),
    };
  };

  return (
    <div class="cmp-radar-card">
      <div class="cmp-panel-head">
        <h3>Profile</h3>
        <div class="cmp-legend" aria-label="Compared model styles">
          {compared.map((m, i) => {
            const style = SLOT_STYLES[i];
            const active = hoverSlot === i;
            const dimmed = hoverSlot !== null && hoverSlot !== i;
            return (
              <button
                key={m.id}
                type="button"
                class={`cmp-leg-item${active ? " active" : ""}${dimmed ? " dim" : ""}`}
                onMouseEnter={() => onHoverSlot(i)}
                onMouseLeave={() => onHoverSlot(null)}
                onFocus={() => onHoverSlot(i)}
                onBlur={() => onHoverSlot(null)}
                title={`${style.letter}: ${m.name} (${m.creator})`}
              >
                <svg width="26" height="14" viewBox="0 0 26 14" aria-hidden="true">
                  <line
                    x1="2"
                    y1="7"
                    x2="24"
                    y2="7"
                    stroke={m.color}
                    stroke-width="2.4"
                    stroke-dasharray={style.dash || undefined}
                  />
                  <Marker shape={style.marker} cx={13} cy={7} color={m.color} r={3.4} />
                </svg>
                <span class="cmp-slot mono">{style.letter}</span>
                <span class="cmp-leg-name">{m.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <svg
        class="cmp-radar-svg"
        viewBox="0 0 340 322"
        role="img"
        aria-label={`Radar profile comparing ${compared.map((m) => m.name).join(", ")}`}
      >
        {/* Concentric grid rings */}
        {rings.map((pct) => {
          const pts = axes
            .map((_, ai) => {
              const p = pointAt(ai, pct);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(" ");
          return <polygon key={pct} points={pts} class="cmp-ring" />;
        })}

        {/* Radial spokes */}
        {axes.map((ax, ai) => {
          const outer = pointAt(ai, 100);
          return <line key={ax.key} x1={cx} y1={cy} x2={outer.x} y2={outer.y} class="cmp-spoke" />;
        })}

        {/* Subtle ring scale cues on the vertical spoke */}
        <text x={cx + 4} y={cy - radius * 0.5 + 3} class="cmp-ring-num mono">50</text>
        <text x={cx + 4} y={cy - radius + 11} class="cmp-ring-num mono">100</text>

        {/* Model polygons + vertex markers */}
        {compared.map((m, mi) => {
          const style = SLOT_STYLES[mi];
          const isActive = hoverSlot === mi;
          const isDim = hoverSlot !== null && hoverSlot !== mi;
          const pts = axes.map((ax, ai) => {
            const score = ax.scores[mi];
            const p = pointAt(ai, score ?? 0);
            return { x: p.x, y: p.y, score, raw: ax.rawLabels[mi], label: ax.label };
          });
          const polyPoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

          return (
            <g
              key={m.id}
              class={`cmp-poly-group${isActive ? " active" : ""}${isDim ? " dim" : ""}`}
              onMouseEnter={() => onHoverSlot(mi)}
              onMouseLeave={() => onHoverSlot(null)}
            >
              <polygon
                points={polyPoints}
                fill={m.color}
                fill-opacity={isActive ? 0.2 : 0.09}
                stroke={m.color}
                stroke-width={isActive ? 3 : 2.1}
                stroke-dasharray={style.dash || undefined}
                stroke-linejoin="round"
              >
                <title>
                  {`${style.letter} · ${m.name}: ${pts.map((p) => `${p.label} ${p.raw}`).join(", ")}`}
                </title>
              </polygon>
              {pts.map((p, ai) =>
                p.score === null ? null : (
                  <g key={axes[ai].key}>
                    <Marker
                      shape={style.marker}
                      cx={p.x}
                      cy={p.y}
                      color={m.color}
                      r={isActive ? 5 : 4}
                    />
                    <title>{`${m.name} — ${p.label}: ${p.raw}`}</title>
                  </g>
                ),
              )}
            </g>
          );
        })}

        {/* Axis labels (rendered last so they stay crisp above polygons) */}
        {axes.map((ax, ai) => {
          const p = pointAt(ai, 121);
          const anchor = Math.abs(p.cos) < 0.2 ? "middle" : p.cos > 0 ? "start" : "end";
          const dy = p.sin > 0.7 ? 10 : p.sin < -0.7 ? -2 : 4;
          const activeVal = hoverSlot !== null ? ax.rawLabels[hoverSlot] : null;
          return (
            <g key={ax.key}>
              <text x={p.x} y={p.y + dy} text-anchor={anchor} class="cmp-axis-lbl">
                {ax.label}
              </text>
              {activeVal !== null && (
                <text x={p.x} y={p.y + dy + 13} text-anchor={anchor} class="cmp-axis-val mono">
                  {activeVal}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <p class="cmp-radar-note">
        {compared.length > 1
          ? "Outer edge = stronger or cheaper within compared set (Intel & Caps on 0–70+ scale)."
          : "Outer edge = stronger or cheaper across scored models."}
      </p>
    </div>
  );
}

export function CompareSection(p: CompareSectionProps) {
  const [showCaps, setShowCaps] = useState(false);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);

  const compared = useMemo(() => resolveCompared(p.models, p.compareIds), [p.models, p.compareIds]);
  const rows = useMemo(() => buildCompareRows(compared), [compared]);
  const axes = useMemo(() => buildRadarAxes(compared, p.models), [compared, p.models]);
  const verdict = useMemo(() => buildVerdict(compared), [compared]);
  const sortedModels = useMemo(() => [...p.models].sort((a, b) => b.iq - a.iq), [p.models]);

  const coreRows = rows.filter((r) => !r.group);
  const capRows = rows.filter((r) => r.group === "caps");
  const visibleRows = showCaps ? [...coreRows, ...capRows] : coreRows;
  const canAdd = canAddCompare(compared.map((m) => m.id));

  return (
    <section id="compare" class="compare" aria-label="Compare models">
      <div class="cmp-head">
        <div class="cmp-title-row">
          <h2>Compare</h2>
          <span class="cmp-count mono" aria-label={`${compared.length} of ${MAX_COMPARE} models selected`}>
            {compared.length} / {MAX_COMPARE}
          </span>
        </div>

        <div class="cmp-chips" role="list" aria-label="Selected models for comparison">
          {compared.map((m, i) => {
            const style = SLOT_STYLES[i];
            return (
              <div
                key={m.id}
                role="listitem"
                class={`cmp-chip${hoverSlot === i ? " active" : ""}`}
                style={{ "--c": m.color }}
                onMouseEnter={() => setHoverSlot(i)}
                onMouseLeave={() => setHoverSlot(null)}
              >
                <span class="cmp-chip-bar" aria-hidden="true" />
                <span class="cmp-slot mono">{style.letter}</span>
                <CreatorLogo name={m.creator} />
                <span class="cmp-chip-name" title={`${m.name} · ${m.creator}`}>
                  {m.name}
                </span>
                <button
                  type="button"
                  class="cmp-chip-x"
                  aria-label={`Remove ${m.name} from comparison`}
                  onClick={() => p.onToggle(m.id)}
                >
                  <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true">
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </div>
            );
          })}

          <AddCombobox
            models={p.models}
            compareIds={compared.map((m) => m.id)}
            disabled={!canAdd || !p.models.length}
            onSelect={p.onToggle}
          />
        </div>

        <div class="cmp-actions">
          <button
            type="button"
            class="cmp-btn"
            disabled={!p.models.length}
            onClick={p.onReset}
            title="Reset comparison to top 2 models by Intelligence"
          >
            Top 2
          </button>
          {compared.length > 0 && (
            <button type="button" class="cmp-btn" onClick={p.onClear}>
              Clear
            </button>
          )}
          {p.onOpenChange && (
            <button
              type="button"
              class="cmp-toggle"
              aria-expanded={p.open ?? true}
              aria-controls="compare-body"
              aria-label={(p.open ?? true) ? "Collapse comparison" : "Expand comparison"}
              onClick={() => p.onOpenChange!(!(p.open ?? true))}
            >
              <span>{(p.open ?? true) ? "Hide" : "Show"}</span>
              <i class="cmp-chev" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {(p.open ?? true) && (
        <div id="compare-body" class="cmp-body">
          {compared.length === 0 ? (
            <div class="cmp-empty">
              <p>Pick 2 to {MAX_COMPARE} models with “+ Add model” or directly from the table to compare Intelligence, cost, and speed.</p>
              <button type="button" class="pill" disabled={!p.models.length} onClick={p.onReset}>
                Load top 2
              </button>
            </div>
          ) : (
            <>
              {verdict.length > 0 && (
                <div class="cmp-verdict" aria-label="Comparison highlights">
                  {verdict.map((v) => {
                    const style = SLOT_STYLES[v.slotIndex];
                    return (
                      <div
                        key={v.id}
                        class={`cmp-vcard${hoverSlot === v.slotIndex ? " active" : ""}`}
                        style={{ "--c": v.model.color }}
                        onMouseEnter={() => setHoverSlot(v.slotIndex)}
                        onMouseLeave={() => setHoverSlot(null)}
                      >
                        <div class="cmp-vcard-top">
                          <span class="cmp-vcard-lbl">{v.label}</span>
                          <span class="cmp-slot mono">{style.letter}</span>
                        </div>
                        <div class="cmp-vcard-val mono">{v.stat}</div>
                        <div class="cmp-vcard-model">
                          <span class="cmp-vcard-name">{v.model.name}</span>
                          {v.detail && <span class="cmp-vcard-det mono">{v.detail}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div class="cmp-grid">
                <RadarChart
                  compared={compared}
                  axes={axes}
                  hoverSlot={hoverSlot}
                  onHoverSlot={setHoverSlot}
                />

                <div class="cmp-matrix-card">
                  <div class="cmp-panel-head">
                    <h3>Head-to-head</h3>
                    <button
                      type="button"
                      class="cmp-caps-btn"
                      aria-expanded={showCaps}
                      onClick={() => setShowCaps((s) => !s)}
                    >
                      {showCaps ? "Hide capabilities" : `Capabilities (${capRows.length})`}
                    </button>
                  </div>

                  <div class="cmp-scroll" role="region" aria-label="Model comparison matrix" tabindex={0}>
                    <table class="cmp-table">
                      <caption class="sr">Side-by-side comparison of selected models</caption>
                      <thead>
                        <tr>
                          <th scope="col" class="cmp-mcol">Metric</th>
                          {compared.map((m, i) => {
                            const style = SLOT_STYLES[i];
                            return (
                              <th
                                key={m.id}
                                scope="col"
                                class={`cmp-hcol${hoverSlot === i ? " active" : ""}`}
                                style={{ "--c": m.color }}
                                onMouseEnter={() => setHoverSlot(i)}
                                onMouseLeave={() => setHoverSlot(null)}
                              >
                                <div class="cmp-th-top">
                                  <span class="cmp-slot mono">{style.letter}</span>
                                  <span class="cmp-th-logo"><CreatorLogo name={m.creator} /></span>
                                  <label class="cmp-swap-wrap" title={`Swap model in slot ${style.letter}`}>
                                    <span class="sr">Replace {m.name} in slot {style.letter}</span>
                                    <span class="cmp-swap-icon" aria-hidden="true">⇄</span>
                                    <select
                                      class="cmp-swap"
                                      value={m.id}
                                      onChange={(e) => p.onReplace(i, (e.target as HTMLSelectElement).value)}
                                    >
                                      {sortedModels.map((opt) => (
                                        <option key={opt.id} value={opt.id}>
                                          {opt.name} ({num1(opt.iq)})
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                </div>
                                <div class="cmp-th-name" title={`${m.name} · ${m.creator}`}>{m.name}</div>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRows.map((row) => (
                          <tr key={row.key} class={row.group === "caps" ? "cmp-cap-row" : undefined}>
                            <th scope="row" class="cmp-mlbl">{row.label}</th>
                            {row.cells.map((cell, ci) => {
                              const m = compared[ci];
                              return (
                                <td
                                  key={cell.modelId}
                                  class={`cmp-cell${cell.isBest ? " best" : ""}${cell.raw === null ? " nil" : ""}${hoverSlot === ci ? " hover" : ""}`}
                                  style={{ "--c": m.color }}
                                  onMouseEnter={() => setHoverSlot(ci)}
                                  onMouseLeave={() => setHoverSlot(null)}
                                >
                                  {cell.barPct > 0 && (
                                    <span class="cmp-bar" style={{ width: `${cell.barPct}%` }} aria-hidden="true" />
                                  )}
                                  <span class="cmp-cell-in">
                                    <span class="cmp-val mono">
                                      {cell.isBest && <span class="cmp-star" aria-label="Best">★</span>}
                                      {cell.formatted}
                                    </span>
                                    {cell.delta && <span class="cmp-delta mono">{cell.delta}</span>}
                                  </span>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
