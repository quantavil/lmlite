import type { ComponentType } from "preact";
import { useEffect, useMemo, useState } from "preact/hooks";
import type { CompareSectionProps } from "./compare/CompareSection";
import {
  canAddCompare,
  defaultCompareIds,
  MAX_COMPARE,
  replaceCompareId,
  toggleCompareId,
} from "./compare/compare";
import { CreatorStrip } from "./components/CreatorStrip";
import { Footer } from "./components/Footer";
import { Toolbar, type Mode } from "./components/Toolbar";
import { refreshesLeft } from "../shared/quota";
import { useModels } from "./data/use-models";
import type { PlotProps } from "./plots/registry";
import { byKey, columns, type Group } from "./table/columns";
import { filterModels } from "./table/filter";
import { dateTime } from "./table/format";
import { sortModels, type Dir } from "./table/sort";
import { Table } from "./table/Table";

const SKELETON_WIDTHS = [82, 74, 70, 65, 62, 58, 52, 48];

function readModeHash(): Mode {
  const h = window.location.hash.slice(1);
  return h === "charts" || h === "compare" ? h : "table";
}

function useLazy<T>(active: boolean, load: () => Promise<ComponentType<T>>): ComponentType<T> | null {
  const [comp, setComp] = useState<ComponentType<T> | null>(null);
  useEffect(() => {
    if (!active || comp) return;
    let alive = true;
    load().then((c) => { if (alive) setComp(() => c); });
    return () => { alive = false; };
  }, [active, comp]);
  return comp;
}

function TableSkeleton() {
  return (
    <div class="skel" role="status" aria-label="Loading models">
      {SKELETON_WIDTHS.map((w, i) => (
        <div key={i} class="skel-row">
          <span class="skel-bar" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  );
}

export function App() {
  const { data, busy, refresh } = useModels();
  const [mode, setModeState] = useState<Mode>(() => readModeHash());
  const [query, setQuery] = useState("");
  const [creator, setCreator] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: string; dir: Dir }>({ key: "iq", dir: "desc" });
  const [groups, setGroups] = useState<Set<Group>>(new Set());
  const [grouped, setGrouped] = useState(true);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[] | null>(null);
  const [status, setStatus] = useState("");

  const PlotView = useLazy<PlotProps>(mode === "charts", () => import("./plots/PlotSlot").then((m) => m.PlotSlot));
  const CompareView = useLazy<CompareSectionProps>(mode === "compare", () => import("./compare/CompareSection").then((m) => m.CompareSection));

  useEffect(() => {
    const onHash = () => setModeState(readModeHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const setMode = (next: Mode) => {
    setModeState(next);
    const target = next === "table" ? window.location.pathname + window.location.search : `#${next}`;
    if (window.location.hash !== (next === "table" ? "" : `#${next}`)) {
      window.history.pushState(null, "", target);
    }
    window.scrollTo({ top: 0 });
  };

  const models = data.status === "ready" ? data.models : [];
  useEffect(() => {
    if (models.length && compareIds === null) {
      setCompareIds(defaultCompareIds(models));
    }
  }, [models, compareIds]);
  const activeCompareIds = compareIds ?? [];
  const creators = useMemo(() => {
    const count = new Map<string, number>();
    for (const m of models) count.set(m.creator, (count.get(m.creator) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [models]);

  const rows = useMemo(
    () => sortModels(filterModels(models, query, creator), sort.key, sort.dir),
    [models, query, creator, sort],
  );
  const cols = columns.filter((c) => !c.group || groups.has(c.group));

  const onSort = (key: string) => {
    const col = byKey(key);
    const dir: Dir = sort.key === key ? (sort.dir === "asc" ? "desc" : "asc") : col.first;
    setSort({ key, dir });
    setStatus(`Sorted by ${col.label}, ${dir === "asc" ? "ascending" : "descending"}, ${rows.length} rows`);
  };
  const toggleOpen = (k: string) =>
    setOpen((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const toggle = (g: Group) =>
    setGroups((s) => { const n = new Set(s); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  const clearFilters = () => {
    setQuery("");
    setCreator(null);
    setStatus("Filters cleared");
  };
  const onToggleCompare = (id: string) => {
    const cur = compareIds ?? [];
    if (!cur.includes(id) && !canAddCompare(cur)) {
      setStatus(`Compare is full (${MAX_COMPARE} models max)`);
      return;
    }
    const next = toggleCompareId(cur, id);
    setCompareIds(next);
    const m = models.find((x) => x.id === id);
    setStatus(
      next.length > cur.length
        ? `Added ${m?.name ?? "model"} to compare (${next.length} of ${MAX_COMPARE})`
        : `Removed ${m?.name ?? "model"} from compare (${next.length} of ${MAX_COMPARE})`,
    );
  };
  const onReplaceCompare = (index: number, id: string) =>
    setCompareIds((cur) => replaceCompareId(cur ?? [], index, id));
  const onResetCompare = () => {
    setCompareIds(defaultCompareIds(models));
    setStatus("Compare reset to top 2 models");
  };
  const onClearCompare = () => {
    setCompareIds([]);
    setStatus("Compare cleared");
  };

  return (
    <div class="page">
      <Toolbar mode={mode} onMode={setMode} query={query} onQuery={setQuery}
        groups={groups} onToggle={toggle} grouped={grouped} onGrouped={setGrouped}
        compareCount={activeCompareIds.length} />
      <main class="wrap">
        {mode !== "compare" && creators.length > 0 && (
          <CreatorStrip creators={creators} value={creator} onChange={setCreator} />
        )}
        {data.status === "loading" && <TableSkeleton />}
        {data.status === "error" && (
          <div class="state-box">
            <p class="state">Could not load models.</p>
            <button type="button" class="pill" onClick={refresh} disabled={busy}>Retry</button>
          </div>
        )}
        {data.status === "ready" && mode !== "compare" && rows.length === 0 && (
          <div class="state-box">
            <p class="state">No models{creator ? ` for ${creator}` : ""}{query.trim() ? ` matching “${query.trim()}”` : " match"}.</p>
            {(query || creator) && <button type="button" class="pill" onClick={clearFilters}>Clear filters</button>}
          </div>
        )}
        {data.status === "ready" && mode === "table" && rows.length > 0 && (
          <Table rows={rows} cols={cols} sortKey={sort.key} dir={sort.dir} onSort={onSort} extra={groups.size > 0}
            grouped={grouped} open={open} onToggle={toggleOpen}
            selectedId={selectedId} onSelect={(id) => setSelectedId(id === selectedId ? null : id)} />
        )}
        {data.status === "ready" && mode === "charts" && rows.length > 0 && (
          PlotView ? (
            <PlotView
              models={rows}
              selectedId={selectedId}
              onSelect={(id) => setSelectedId(id === selectedId ? null : id)}
              compareIds={activeCompareIds}
              onToggleCompare={onToggleCompare}
            />
          ) : <TableSkeleton />
        )}
        {data.status === "ready" && mode === "compare" && models.length > 0 && (
          CompareView ? (
            <CompareView
              models={models}
              compareIds={activeCompareIds}
              onToggle={onToggleCompare}
              onReplace={onReplaceCompare}
              onReset={onResetCompare}
              onClear={onClearCompare}
            />
          ) : <TableSkeleton />
        )}
      </main>
      <Footer
        indexVersion={data.status === "ready" ? data.indexVersion : ""}
        updated={data.status === "ready" ? dateTime(data.fetchedAt) : ""}
        left={data.status === "ready" ? refreshesLeft(data.quota) : null}
        busy={busy}
        onRefresh={async () => {
          const res = await refresh();
          setStatus(res === "refreshed" ? "Data refreshed" : res === "cached" ? "Already up to date" : "Refresh failed");
        }}
      />
      <p class="sr" role="status">{status}</p>
    </div>
  );
}
