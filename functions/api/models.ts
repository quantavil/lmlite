// /api/models: serves the trimmed leaderboard from one global KV copy.
//   GET   cached copy; refreshes from AA in the background once it is 90 min old
//   POST  the footer button: forces a refresh from AA (cooldown, and only while quota remains)
// Only this function talks to Artificial Analysis (free tier: 100 requests/day, 4 per refresh).
import { refreshesLeft } from "../../shared/quota";
import { trimPayload } from "../../shared/trim";
import type { Payload } from "../../shared/types";

interface KV {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
}
interface Ctx {
  env: { CACHE: KV; ARTIFICIAL_ANALYSIS_API_KEY: string };
  request: Request;
  waitUntil(p: Promise<unknown>): void;
}

const TTL = 90 * 60_000; // data is fresh for 90 min
const AUTO_GAP = 15 * 60_000; // after a failed or skipped auto refresh, wait before trying again
const MANUAL_GAP = 60_000; // button cooldown
const RESERVE = 2; // auto refresh leaves this many refreshes for the button
const AA = "https://artificialanalysis.ai/api/v2/language/models/free";

async function fetchAll(key: string): Promise<Payload> {
  const rows: unknown[] = [];
  let version: unknown;
  let res!: Response;
  for (let page = 1; page <= 10; page++) {
    res = await fetch(`${AA}?page=${page}`, { headers: { "x-api-key": key } });
    if (!res.ok) throw new Error(`AA ${res.status}`);
    const body = (await res.json()) as any;
    rows.push(...body.data);
    version = body.intelligence_index_version;
    if (!body.pagination?.has_more) break;
  }
  const remaining = Number(res.headers.get("x-ratelimit-remaining"));
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  const payload = trimPayload({ data: rows, intelligence_index_version: version }, new Date().toISOString());
  if (res.headers.has("x-ratelimit-remaining") && Number.isFinite(remaining) && Number.isFinite(reset)) payload.quota = { remaining, reset };
  return payload;
}

const json = (body: unknown, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json", "cache-control": "public, max-age=60, s-maxage=300", ...extra },
  });
const unavailable = () => new Response('{"error":"unavailable"}', { status: 503, headers: { "cache-control": "no-store" } });

// Refresh KV from AA if the gap and the quota allow. The attempt time is saved first, so a failure or
// a 429 can never become a retry loop. Returns the new data, or null when it did not refresh.
async function refresh(env: Ctx["env"], stored: Payload | null, manual: boolean): Promise<Payload | null> {
  const left = refreshesLeft(stored?.quota);
  if (left !== null && left < (manual ? 1 : 1 + RESERVE)) return null;
  const last = Number(await env.CACHE.get("attempt", "json")) || 0;
  if (Date.now() - last < (manual ? MANUAL_GAP : AUTO_GAP)) return null;
  await env.CACHE.put("attempt", String(Date.now()));
  try {
    const fresh = await fetchAll(env.ARTIFICIAL_ANALYSIS_API_KEY);
    await env.CACHE.put("models", JSON.stringify(fresh));
    return fresh;
  } catch {
    return null;
  }
}

export const onRequestGet = async ({ env, request, waitUntil }: Ctx) => {
  // This data centre's edge cache answers most visits without reading KV.
  const edge = (globalThis as any).caches?.default as Cache | undefined;
  const hit = await edge?.match(request);
  if (hit) return hit;

  const stored = (await env.CACHE.get("models", "json")) as Payload | null;
  let res: Response;
  if (!stored) {
    // First ever visit: the only case that waits for AA.
    const fresh = await refresh(env, null, false);
    return fresh ? json(fresh) : unavailable();
  }
  if (Date.now() - Date.parse(stored.fetchedAt) < TTL) res = json(stored);
  else {
    waitUntil(refresh(env, stored, false)); // answer now with the old copy, refresh behind it
    res = json(stored, { "x-lmlite-stale": "1" });
  }
  if (edge) waitUntil(edge.put(request, res.clone()));
  return res;
};

export const onRequestPost = async ({ env, request, waitUntil }: Ctx) => {
  const stored = (await env.CACHE.get("models", "json")) as Payload | null;
  const fresh = await refresh(env, stored, true);
  const out = fresh ?? stored;
  if (!out) return unavailable();
  if (fresh) waitUntil((globalThis as any).caches?.default.delete(new Request(request.url)));
  return json(out, { "cache-control": "no-store" });
};
