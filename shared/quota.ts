import type { Quota } from "./types";

export const PER_REFRESH = 4; // AA pages per full refresh
export const DAILY = 100; // AA free tier requests per 24 h window

// Refreshes AA will still allow. A passed reset means the window restarted at full budget.
export function refreshesLeft(q: Quota | undefined, nowMs = Date.now()): number | null {
  if (!q) return null;
  const remaining = nowMs / 1000 >= q.reset ? DAILY : q.remaining;
  return Math.floor(remaining / PER_REFRESH);
}
