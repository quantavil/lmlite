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
    headers: { "content-type": "application/json", "cache-control": "public, max-age=60, s-maxage=300", ...extra },
  });

// Refresh KV from AA unless one was tried in the last 15 min. Records the attempt first,
// so a failure or 429 never turns into a retry loop. Returns null when it did not or could not refresh.
async function refresh(env: Env): Promise<Payload | null> {
  const last = Number(await env.CACHE.get(ATTEMPT, "json")) || 0;
  if (Date.now() - last < RETRY) return null;
  await env.CACHE.put(ATTEMPT, String(Date.now()));
  try {
    const fresh = await fetchAll(env.ARTIFICIAL_ANALYSIS_API_KEY);
    await env.CACHE.put(KEY, JSON.stringify(fresh));
    return fresh;
  } catch {
    return null;
  }
}

export const onRequestGet = async ({ env, request, waitUntil }: { env: Env; request: Request; waitUntil(p: Promise<unknown>): void }) => {
  // Layer 1: this data centre's edge cache. Most visits stop here and never read KV.
  // The refresh button sends Cache-Control: max-age=0 / no-cache and skips this layer.
  const edge = (globalThis as any).caches?.default as Cache | undefined;
  const bypass = /no-cache|max-age=0/.test(request.headers.get("cache-control") ?? "");
  if (edge && !bypass) {
    const hit = await edge.match(request);
    if (hit) return hit;
  }
  const reply = (res: Response) => {
    if (edge && res.ok) waitUntil(edge.put(request, res.clone()));
    return res;
  };

  // Layer 2: the one global copy in KV.
  const stored = (await env.CACHE.get(KEY, "json")) as Payload | null;
  if (stored && Date.now() - Date.parse(stored.fetchedAt) < TTL) return reply(json(stored));

  // Stale: answer now with the old copy and refresh in the background, so nobody waits.
  if (stored) {
    waitUntil(refresh(env));
    return reply(json(stored, 200, { "x-lmlite-stale": "1" }));
  }
  // Nothing stored yet (first ever visit): the only case that waits for AA.
  const fresh = await refresh(env);
  return fresh ? reply(json(fresh)) : json({ error: "unavailable" }, 503, { "cache-control": "no-store" });
};
