import type { Group } from "../table/columns";

interface Props {
  query: string; onQuery: (q: string) => void;
  groups: Set<Group>; onToggle: (g: Group) => void;
  grouped: boolean; onGrouped: (on: boolean) => void;
}

const ICONS = {
  group: <><path d="M12 3 3 8l9 5 9-5-9-5z" /><path d="m3 13 9 5 9-5" /></>,
  caps: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  cache: <><ellipse cx="12" cy="6" rx="8" ry="3" /><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" /></>,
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
        <label class="search">
          <span class="sr">Filter models</span>
          <i class="mag" aria-hidden="true" />
          <input type="search" placeholder="Filter models" value={p.query}
            onInput={(e) => p.onQuery((e.target as HTMLInputElement).value)} />
        </label>
        <span class="grow" />
        <Toggle icon="group" label="Group by model" on={p.grouped} onClick={() => p.onGrouped(!p.grouped)} />
        <Toggle icon="caps" label="Capabilities" on={p.groups.has("caps")} onClick={() => p.onToggle("caps")} />
        <Toggle icon="cache" label="Cache price" on={p.groups.has("cache")} onClick={() => p.onToggle("cache")} />
      </div>
    </header>
  );
}
