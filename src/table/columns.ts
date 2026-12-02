import type { Model } from "../../shared/types";
import { date, money, num1, price, text } from "./format";

export type Group = "caps" | "cache";
export type Sortable = string | number | null;

// One entry per data column. Header, cells, sorting and the group toggles all read this.
export interface Column {
  key: string;
  label: string;
  type: "text" | "number";
  first: "asc" | "desc"; // direction on first click
  group?: Group;
  get: (m: Model) => Sortable;
  fmt: (v: any) => string;
  big?: boolean;
}

export const columns: Column[] = [
  { key: "name", label: "Model", type: "text", first: "asc", get: (m) => m.name, fmt: text },
  { key: "released", label: "Released", type: "text", first: "desc", get: (m) => m.released, fmt: date },
  { key: "iq", label: "Intel", type: "number", first: "desc", get: (m) => m.iq, fmt: num1, big: true },
  { key: "priceIn", label: "In $/1M", type: "number", first: "asc", get: (m) => m.priceIn, fmt: price },
  { key: "priceOut", label: "Out $/1M", type: "number", first: "asc", get: (m) => m.priceOut, fmt: price },
  { key: "costPerTask", label: "Cost/task", type: "number", first: "asc", get: (m) => m.costPerTask, fmt: money },
  { key: "tps", label: "Tok/s", type: "number", first: "desc", get: (m) => m.tps, fmt: num1 },
  { key: "ttft", label: "TTFT s", type: "number", first: "asc", get: (m) => m.ttft, fmt: num1 },
  { key: "finance", label: "Finance", type: "number", first: "desc", group: "caps", get: (m) => m.finance, fmt: num1 },
  { key: "strategy", label: "Strategy", type: "number", first: "desc", group: "caps", get: (m) => m.strategy, fmt: num1 },
  { key: "legal", label: "Legal", type: "number", first: "desc", group: "caps", get: (m) => m.legal, fmt: num1 },
  { key: "engineering", label: "Eng", type: "number", first: "desc", group: "caps", get: (m) => m.engineering, fmt: num1 },
  { key: "economics", label: "Econ", type: "number", first: "desc", group: "caps", get: (m) => m.economics, fmt: num1 },
  { key: "healthcare", label: "Health", type: "number", first: "desc", group: "caps", get: (m) => m.healthcare, fmt: num1 },
  { key: "cachePrice", label: "Cache $/1M", type: "number", first: "asc", group: "cache", get: (m) => m.cachePrice, fmt: price },
];

export const byKey = (key: string) => columns.find((c) => c.key === key)!;
