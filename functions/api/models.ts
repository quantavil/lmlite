// /api/models: serves the trimmed leaderboard from one global KV copy.
//   GET   cached copy; refreshes from AA in the background once it is 90 min old
//   POST  the footer button: forces a refresh from AA (same-origin only, 5 min cooldown, needs quota left)
// Only this function talks to Artificial Analysis (free tier: 100 requests/day, 4 per refresh).
import { refreshesLeft } from "../../shared/quota";
import { trimPayload } from "../../shared/trim";
import type { Payload, Quota } from "../../shared/types";

interface KV {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}
interface Env { CACHE: KV; ARTIFICIAL_ANALYSIS_API_KEY: string }
interface Ctx {
  env: Env;
  request: Request;
  waitUntil(p: Promise<unknown>): void;
}

const TTL = 90 * 60_000; // data is fresh for 90 min
const AUTO_GAP = 15 * 60_000; // after a failed or skipped auto refresh, wait before trying again
const MANUAL_GAP = 5 * 60_000; // button cooldown
const RESERVE = 2; // auto refresh leaves this many refreshes for the button
const MANUAL_FLOOR = 2; // the button refuses below this many, so a flood cannot drain the last ones
const MAX_PAGES = 10;
const AA = "https://artificialanalysis.ai/api/v2/language/models/free";

// Pages fetched before a failure still cost quota, so the latest header values are kept in `seen`.
async function fetchAll(key: string, seen: { quota?: Quota }): Promise<Payload> {
  const rows: unknown[] = [];
  let version: unknown;
  for (let page = 1; ; page++) {
    const res = await fetch(`${AA}?page=${page}`, { headers: { "x-api-key": key }, signal: AbortSignal.timeout(10_000) });
    const remaining = Number(res.headers.get("x-ratelimit-remaining"));
    const reset = Number(res.headers.get("x-ratelimit-reset"));
    if (res.headers.has("x-ratelimit-remaining") && Number.isFinite(remaining) && Number.isFinite(reset)) seen.quota = { remaining, reset };
    if (!res.ok) throw new Error(`AA ${res.status}`);
    const body = (await res.json()) as any;
    rows.push(...body.data);
    version = body.intelligence_index_version;
    if (!body.pagination?.has_more) break;
    if (page === MAX_PAGES) throw new Error("too many pages");
  }
  const payload = trimPayload({ data: rows, intelligence_index_version: version }, new Date().toISOString());
  if (!payload.models.length) throw new Error("empty payload"); // never overwrite good data with nothing
  payload.quota = seen.quota;
  return payload;
}

const json = (body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=60, s-maxage=300", ...extra },
  });
const unavailable = () => new Response('{"error":"unavailable"}', { status: 503, headers: { "cache-control": "no-store" } });

// One refresh at a time per isolate. KV is eventually consistent, so the gap check below is best effort across data centres.
let inflight: Promise<Payload | null> | null = null;

// Refresh KV from AA if the gap and the quota allow. The attempt time is saved first, so a failure or
// a 429 can never become a retry loop. Returns the new data, or null when it did not refresh.
function refresh(env: Env, stored: Payload | null, manual: boolean): Promise<Payload | null> {
  return (inflight ??= run(env, stored, manual).finally(() => (inflight = null)));
}
async function run(env: Env, stored: Payload | null, manual: boolean): Promise<Payload | null> {
  const seen: { quota?: Quota } = {};
  try {
    const left = refreshesLeft(stored?.quota);
    if (left !== null && left < (manual ? MANUAL_FLOOR : 1 + RESERVE)) return null;
    const last = Number(await env.CACHE.get("attempt", "json")) || 0;
    if (Date.now() - last < (manual ? MANUAL_GAP : AUTO_GAP)) return null;
    await env.CACHE.put("attempt", String(Date.now()));
    const fresh = await fetchAll(env.ARTIFICIAL_ANALYSIS_API_KEY, seen);
    await env.CACHE.put("models", JSON.stringify(fresh));
    return fresh;
  } catch {
    // Keep the old data, but record what the failed attempt cost.
    if (stored && seen.quota) await env.CACHE.put("models", JSON.stringify({ ...stored, quota: seen.quota })).catch(() => {});
    return null;
  }
}

// One cache key for every query string, so ?x=1 variants cannot bypass or fill the edge cache.
const edgeKey = (request: Request) => new Request(new URL("/api/models", request.url));
const edgeCache = () => (globalThis as any).caches?.default as Cache | undefined;

export const onRequestGet = async ({ env, request, waitUntil }: Ctx) => {
  const edge = edgeCache();
  const key = edgeKey(request);
  const hit = await edge?.match(key);
  if (hit) return hit;

  const stored = (await env.CACHE.get("models", "json")) as Payload | null;
  if (!stored) {
    // First ever visit: the only case that waits for AA.
    const fresh = await refresh(env, null, false);
    return fresh ? json(fresh) : unavailable();
  }
  const fresh = Date.now() - Date.parse(stored.fetchedAt) < TTL;
  if (!fresh) waitUntil(refresh(env, stored, false)); // answer now with the old copy, refresh behind it
  const res = json(stored);
  if (edge) waitUntil(edge.put(key, res.clone()));
  return res;
};

export const onRequestPost = async ({ env, request, waitUntil }: Ctx) => {
  // Same-origin only: a browser page on another site cannot spend our quota.
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return new Response(null, { status: 403 });

  const stored = (await env.CACHE.get("models", "json")) as Payload | null;
  const fresh = await refresh(env, stored, true);
  const out = fresh ?? stored;
  if (!out) return unavailable();
  if (fresh) waitUntil(edgeCache()?.delete(edgeKey(request)) ?? Promise.resolve());
  return json(out, { "cache-control": "no-store", "x-lmlite-refreshed": fresh ? "1" : "0" });
};
