import type { ComponentChildren } from "preact";
import type { Model } from "../../shared/types";
import { CreatorLogo } from "../components/CreatorLogo";
import type { Column } from "./columns";
import { NIL } from "./format";

const SCALE = 70; // bar length = iq / SCALE

function Cells({ m, cols }: { m: Model; cols: Column[] }) {
  return (
    <>
      {cols.map((c) => {
        const v = c.get(m);
        return (
          <td key={c.key} class={`r mono${c.big ? " big" : ""}${v === null ? " nil" : ""}`}
            title={v === null ? "Not measured" : undefined}>
            {v === null ? NIL : c.fmt(v)}
          </td>
        );
      })}
    </>
  );
}

interface RowProps {
  m: Model; cols: Column[]; rank?: number; selected?: boolean; nested?: boolean;
  name: ComponentChildren; // the clickable name cell content
}

export function ModelRow({ m, cols, rank, selected, nested, name }: RowProps) {
  const cls = `${selected ? "sel" : ""}${nested ? " nested" : ""}`;
  const barPct = Math.min(100, Math.max(0, (m.iq / SCALE) * 100));
  return (
    <tr class={cls || undefined}>
      <td class="r mono">{rank}</td>
      <td class="logo">{nested ? null : <CreatorLogo name={m.creator} />}</td>
      <td class="model">
        <span class="bar" style={{ width: `${barPct}%`, "--c": m.color }} />
        {name}
      </td>
      <Cells m={m} cols={cols} />
    </tr>
  );
}

// An expanded family: a title row with no numbers, its efforts follow as nested rows.
export function GroupHead({ base, creator, color, rank, cols, toggle }:
  { base: string; creator: string; color: string; rank: number; cols: Column[]; toggle: () => void }) {
  return (
    <tr class="ghead">
      <td class="r mono">{rank}</td>
      <td class="logo"><CreatorLogo name={creator} /></td>
      <td class="model">
        <button type="button" class="name" aria-expanded="true" onClick={toggle}>
          <i class="stripe" style={{ "--c": color }} /><span class="t">{base}</span><i class="chev" aria-hidden="true" />
        </button>
      </td>
      {cols.map((c) => <td key={c.key} />)}
    </tr>
  );
}
