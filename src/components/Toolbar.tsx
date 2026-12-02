import type { Group } from "../table/columns";

interface Props {
  query: string; onQuery: (q: string) => void;
  groups: Set<Group>; onToggle: (g: Group) => void;
  grouped: boolean; onGrouped: (on: boolean) => void;
}

export function Toolbar(p: Props) {
  return (
    <header class="top">
      <div class="wrap top-in">
        <h1>lmlite</h1>
        <label class="search">
          <span class="sr">Filter models</span>
          <i class="mag" aria-hidden="true" />
          <input type="search" placeholder="Filter models" value={p.query}
            onInput={(e) => p.onQuery((e.target as HTMLInputElement).value)} />
        </label>
        <span class="grow" />
        <button type="button" class="pill" aria-pressed={p.grouped} onClick={() => p.onGrouped(!p.grouped)}>Group by model</button>
        <button type="button" class="pill" aria-pressed={p.groups.has("caps")} onClick={() => p.onToggle("caps")}>Capabilities</button>
        <button type="button" class="pill" aria-pressed={p.groups.has("cache")} onClick={() => p.onToggle("cache")}>Cache price</button>
      </div>
    </header>
  );
}
