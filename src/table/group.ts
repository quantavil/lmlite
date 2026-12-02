import type { Model } from "../../shared/types";

// The API has no effort field; it lives in the name: "Claude Fable 5.2 (Max)".
// Only these trailing terms count, so "(0902)" or "(Max, Based on GLM-5.3)" stay standalone.
const EFFORT = /^(max|xhigh|high|medium|low|minimal|reasoning|non-reasoning)$/i;

export function splitName(name: string): { base: string; effort: string | null } {
  const m = name.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  return m && EFFORT.test(m[2].trim()) ? { base: m[1], effort: m[2].trim() } : { base: name, effort: null };
}

export interface Member { m: Model; effort: string | null }
export interface Family { key: string; base: string; members: Member[] }

// `sorted` is already in display order, so first appearance puts a family where its best
// variant sits and members stay in sort order. Models without an effort never group.
export function groupModels(sorted: Model[]): Family[] {
  const out = new Map<string, Family>();
  for (const m of sorted) {
    const { base, effort } = splitName(m.name);
    const key = effort ? `${m.creator}|${base}` : m.id;
    const f = out.get(key) ?? { key, base, members: [] };
    f.members.push({ m, effort });
    out.set(key, f);
  }
  return [...out.values()];
}
