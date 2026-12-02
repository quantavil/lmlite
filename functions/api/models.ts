// GET /api/models: serves the trimmed leaderboard from one global KV copy.
// Only this function talks to Artificial Analysis (free tier: 100 requests/day, 4 per refresh).
import { trimPayload } from "../../shared/trim";
import type { Payload } from "../../shared/types";

interface KV {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}
interface Env {
  CACHE: KV;
  ARTIFICIAL_ANALYSIS_API_KEY: string;
}
const KEY = "models";
const ATTEMPT = "attempt";
const TTL = 6 * 3600_000; // fresh for 6 h
const RETRY = 15 * 60_000; // after a failure or while stale, try AA at most every 15 min
const AA = "https://artificialanalysis.ai/api/v2/language/models/free";

async function fetchAll(key: string): Promise<Payload> {
  const rows: unknown[] = [];
  let version: unknown;
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${AA}?page=${page}`, { headers: { "x-api-key": key } });
    if (!res.ok) throw new Error(`AA ${res.status}`);
    const body = (await res.json()) as any;
    rows.push(...body.data);
    version = body.intelligence_index_version;
    if (!body.pagination?.has_more) break;
  }
  return trimPayload({ data: rows, intelligence_index_version: version }, new Date().toISOString());
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "public, max-age=300", ...extra },
  });

export const onRequestGet = async ({ env }: { env: Env }) => {
  const stored = (await env.CACHE.get(KEY, "json")) as Payload | null;
  const now = Date.now();
  const stale = (p: Payload) => json(p, 200, { "x-lmlite-stale": "1" });
  const down = () => json({ error: "unavailable" }, 503, { "cache-control": "no-store" });

  if (stored && now - Date.parse(stored.fetchedAt) < TTL) return json(stored);

  // Stale or empty. Record the attempt first so a failure or 429 does not turn into a retry loop.
  const last = Number(await env.CACHE.get(ATTEMPT, "json")) || 0;
  if (now - last < RETRY) return stored ? stale(stored) : down();
  await env.CACHE.put(ATTEMPT, String(now));

  try {
    const fresh = await fetchAll(env.ARTIFICIAL_ANALYSIS_API_KEY);
    await env.CACHE.put(KEY, JSON.stringify(fresh));
    return json(fresh);
  } catch {
    return stored ? stale(stored) : down();
  }
};
