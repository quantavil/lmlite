import type { Group } from "../table/columns";

export type Mode = "table" | "charts" | "compare";

interface Props {
  mode: Mode; onMode: (m: Mode) => void;
  query: string; onQuery: (q: string) => void;
  groups: Set<Group>; onToggle: (g: Group) => void;
  grouped: boolean; onGrouped: (on: boolean) => void;
  compareCount: number;
}

const ICONS = {
  group: <><path d="M12 3 3 8l9 5 9-5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  caps: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
};

function Toggle({ icon, label, on, onClick }: { icon: keyof typeof ICONS; label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" class="icon" aria-pressed={on} aria-label={label} title={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[icon]}</svg>
    </button>
  );
}

export function Toolbar(p: Props) {
  return (
    <header class="top">
      <div class="wrap top-in">
        <h1>
          <svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#111" />
            <rect x="7" y="9" width="18" height="5" fill="#ffe14d" />
            <rect x="7" y="18" width="12" height="5" fill="#ff4d2e" />
          </svg>
          lmlite
        </h1>
        {p.mode !== "compare" && (
          <label class="search">
            <span class="sr">Filter models</span>
            <i class="mag" aria-hidden="true" />
            <input type="search" placeholder="Filter models" value={p.query}
              onInput={(e) => p.onQuery((e.target as HTMLInputElement).value)} />
            {p.query && (
              <button type="button" class="clear-search" aria-label="Clear search" onClick={() => p.onQuery("")}>
                <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </button>
            )}
          </label>
        )}
        <span class="grow" />
        <div class="modes" role="tablist" aria-label="View">
          <button type="button" role="tab" class="mode" aria-selected={p.mode === "table"} onClick={() => p.onMode("table")}>
            Table
          </button>
          <button type="button" role="tab" class="mode" aria-selected={p.mode === "charts"} onClick={() => p.onMode("charts")}>
            Charts
          </button>
          <button type="button" role="tab" class="mode" aria-selected={p.mode === "compare"} onClick={() => p.onMode("compare")}>
            Compare <span class="mode-count mono">{p.compareCount}/5</span>
          </button>
        </div>
        {p.mode === "table" && (
          <>
            <Toggle icon="group" label="Group by model" on={p.grouped} onClick={() => p.onGrouped(!p.grouped)} />
            <Toggle icon="caps" label="Capabilities" on={p.groups.has("caps")} onClick={() => p.onToggle("caps")} />
          </>
        )}
      </div>
    </header>
  );
}
