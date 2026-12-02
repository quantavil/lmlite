import { useCallback, useEffect, useState } from "preact/hooks";
import type { Payload } from "../../shared/types";

export type State = { status: "loading" } | { status: "error" } | ({ status: "ready" } & Payload);
export type RefreshResult = "refreshed" | "cached" | "error";

// `refresh` POSTs to /api/models, which may refresh from AA (server-side limits apply). The table stays on screen meanwhile.
export function useModels() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (manual: boolean): Promise<RefreshResult> => {
    setBusy(true);
    try {
      const r = await fetch("/api/models", manual ? { method: "POST" } : undefined);
      if (!r.ok) throw r.status;
      setState({ status: "ready", ...((await r.json()) as Payload) });
      return r.headers.get("x-lmlite-refreshed") === "1" ? "refreshed" : "cached";
    } catch {
      setState((s) => (s.status === "ready" ? s : { status: "error" }));
      return "error";
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => { load(false); }, [load]);
  return { data: state, busy, refresh: () => load(true) };
}
