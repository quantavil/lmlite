import type { Model } from "../../shared/types";
import { byKey } from "./columns";

export type Dir = "asc" | "desc";
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// Stable. Missing values always go last, whatever the direction.
export function sortModels(models: Model[], key: string, dir: Dir): Model[] {
  const col = byKey(key);
  const f = dir === "asc" ? 1 : -1;
  const vals = new Map(models.map((m) => [m.id, col.get(m)]));
  return [...models].sort((a, b) => {
    const x = vals.get(a.id)!, y = vals.get(b.id)!;
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return f * (col.type === "number" ? (x as number) - (y as number) : collator.compare(String(x), String(y)));
  });
}
