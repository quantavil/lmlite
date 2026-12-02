import type { Model, Payload } from "./types";

// AA row -> Model. Only catalogue fields survive. `null` stays null (not measured).
const n = (v: unknown) => (typeof v === "number" ? v : null);

export function trimRow(r: any): Model | null {
  const iq = n(r.evaluations?.artificial_analysis_intelligence_index);
  if (iq === null) return null;
  const ev = r.evaluations ?? {};
  const pr = r.pricing ?? {};
  const pf = r.performance_v3 ?? {};
  return {
    id: r.id,
    name: String(r.name).replace(/, Default Fallback/, ""),
    creator: r.model_creator?.name ?? "Unknown",
    color: r.model_creator?.color ?? "#111111",
    released: r.release_date ?? null,
    iq,
    priceIn: n(pr.price_1m_input_tokens),
    priceOut: n(pr.price_1m_output_tokens),
    costPerTask: n(r.artificial_analysis_intelligence_index_cost?.cost_per_task?.total_cost),
    tps: n(pf.mean_output_tokens_per_second),
    ttft: n(pf.mean_time_to_first_token_seconds),
    cachePrice: n(pr.price_1m_cache_hit_tokens),
    finance: n(ev.artificial_analysis_finance_and_accounting_index),
    strategy: n(ev.artificial_analysis_strategy_and_ops_index),
    legal: n(ev.artificial_analysis_legal_index),
    engineering: n(ev.artificial_analysis_engineering_index),
    economics: n(ev.artificial_analysis_economics_index),
    healthcare: n(ev.artificial_analysis_healthcare_and_medical_index),
  };
}

export function trimPayload(env: { data: any[]; intelligence_index_version?: unknown }, fetchedAt: string): Payload {
  return {
    fetchedAt,
    indexVersion: String(env.intelligence_index_version ?? ""),
    models: env.data.map(trimRow).filter((m): m is Model => m !== null),
  };
}
