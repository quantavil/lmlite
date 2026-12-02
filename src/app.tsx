import { useMemo, useState } from "preact/hooks";
import { CreatorStrip } from "./components/CreatorStrip";
import { Footer } from "./components/Footer";
import { Toolbar } from "./components/Toolbar";
import { refreshesLeft } from "../shared/quota";
import { useModels } from "./data/use-models";
import { PlotSlot } from "./plots/PlotSlot";
import { byKey, columns, type Group } from "./table/columns";
import { filterModels } from "./table/filter";
import { sortModels, type Dir } from "./table/sort";
import { Table } from "./table/Table";

export function App() {
  const { data, busy, refresh } = useModels();
  const [query, setQuery] = useState("");
  const [creator, setCreator] = useState<string | null>(null);
  const [sort, setSort] = useState<{ key: string; dir: Dir }>({ key: "iq", dir: "desc" });
  const [groups, setGroups] = useState<Set<Group>>(new Set());
  const [grouped, setGrouped] = useState(true);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  const models = data.status === "ready" ? data.models : [];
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
    setOpen((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const toggle = (g: Group) =>
    setGroups((s) => { const n = new Set(s); n.has(g) ? n.delete(g) : n.add(g); return n; });

  return (
    <div class="page">
      <Toolbar query={query} onQuery={setQuery} groups={groups} onToggle={toggle} grouped={grouped} onGrouped={setGrouped} />
      <main class="wrap">
        {creators.length > 0 && <CreatorStrip creators={creators} value={creator} onChange={setCreator} />}
        <PlotSlot models={rows} selectedId={selectedId} />
        {data.status === "loading" && <p class="state">Loading…</p>}
        {data.status === "error" && <p class="state">Could not load models.</p>}
        {data.status === "ready" && rows.length === 0 && <p class="state">No models match.</p>}
        {data.status === "ready" && rows.length > 0 && (
          <Table rows={rows} cols={cols} sortKey={sort.key} dir={sort.dir} onSort={onSort} extra={groups.size > 0}
            grouped={grouped} open={open} onToggle={toggleOpen}
            selectedId={selectedId} onSelect={(id) => setSelectedId(id === selectedId ? null : id)} />
        )}
      </main>
      <Footer updated={data.status === "ready" ? data.fetchedAt.slice(0, 10) : ""} left={data.status === "ready" ? refreshesLeft(data.quota) : null} busy={busy} onRefresh={async () => setStatus((await refresh()) ? "Data refreshed" : "Already up to date")} />
      <p class="sr" role="status">{status}</p>
    </div>
  );
}
