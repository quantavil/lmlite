import { Fragment } from "preact";
import { useMemo } from "preact/hooks";
import type { Model } from "../../shared/types";
import type { Column } from "./columns";
import { groupModels, splitName, type Family } from "./group";
import { GroupHead, ModelRow } from "./Row";
import type { Dir } from "./sort";

interface Props {
  rows: Model[];
  cols: Column[];
  sortKey: string; dir: Dir; onSort: (key: string) => void;
  grouped: boolean; open: Set<string>; onToggle: (key: string) => void;
  selectedId: string | null; onSelect: (id: string) => void;
  extra: boolean;
}

function Head({ col, sortKey, dir, onSort }: { col: Column; sortKey: string; dir: Dir; onSort: (k: string) => void }) {
  const sorted = col.key === sortKey;
  return (
    <th scope="col" class={col.type === "number" || col.key === "released" ? "r" : ""}
      aria-sort={sorted ? (dir === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" aria-description="Sortable" onClick={() => onSort(col.key)}>
        {col.label}<i class="caret" aria-hidden="true" />
      </button>
    </th>
  );
}

export function Table({ rows, cols, sortKey, dir, onSort, grouped, open, onToggle, selectedId, onSelect, extra }: Props) {
  const [nameCol, ...rest] = cols;
  const families: Family[] = useMemo(
    () => grouped ? groupModels(rows) : rows.map((m) => ({ key: m.id, base: m.name, members: [{ m, effort: splitName(m.name).effort }] })),
    [rows, grouped],
  );

  const pick = (m: Model, label: string) => (
    <button type="button" class="name" aria-pressed={m.id === selectedId} onClick={() => onSelect(m.id)}><span class="t">{label}</span></button>
  );

  return (
    <div class="scroll" data-extra={extra ? "" : undefined} role="region" aria-labelledby="cap" tabindex={0}>
      <table>
        <caption id="cap" class="sr">Language models by Intelligence Index</caption>
        <thead>
          <tr>
            <th scope="col" class="r">#</th>
            <th scope="col"><span class="sr">Creator</span></th>
            <Head col={nameCol} sortKey={sortKey} dir={dir} onSort={onSort} />
            {rest.map((c) => <Head key={c.key} col={c} sortKey={sortKey} dir={dir} onSort={onSort} />)}
          </tr>
        </thead>
        <tbody>
          {families.map((f, i) => {
            const rank = i + 1;
            const top = f.members[0];
            if (f.members.length === 1) {
              return <ModelRow key={top.m.id} m={top.m} cols={rest} rank={rank} selected={top.m.id === selectedId}
                name={pick(top.m, top.m.name)} />;
            }
            if (!open.has(f.key)) {
              // Collapsed: the family shows its best variant's numbers.
              return (
                <ModelRow key={f.key} m={top.m} cols={rest} rank={rank}
                  name={
                    <button type="button" class="name" aria-expanded="false" onClick={() => onToggle(f.key)}>
                      <span class="t">{f.base}</span><span class="eff">{top.effort}</span><i class="chev" aria-hidden="true" />
                    </button>
                  } />
              );
            }
            return (
              <Fragment key={f.key}>
                <GroupHead base={f.base} creator={top.m.creator} color={top.m.color} rank={rank} cols={rest}
                  toggle={() => onToggle(f.key)} />
                {f.members.map(({ m, effort }) => (
                  <ModelRow key={m.id} m={m} cols={rest} nested selected={m.id === selectedId}
                    name={pick(m, effort ?? m.name)} />
                ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
