import { useCallback, useEffect, useState } from "preact/hooks";
import type { Payload } from "../../shared/types";

export type State = { status: "loading" } | { status: "error" } | ({ status: "ready" } & Payload);

// `refresh` re-asks /api/models (never AA directly) and keeps the table on screen while it runs.
export function useModels() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const load = useCallback((fresh: boolean) => {
    setBusy(true);
    return fetch("/api/models", fresh ? { cache: "no-cache" } : undefined)
      .then((r) => (r.ok ? (r.json() as Promise<Payload>) : Promise.reject(r.status)))
      .then((p) => setState({ status: "ready", ...p }))
      .catch(() => setState((s) => (s.status === "ready" ? s : { status: "error" })))
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => { load(false); }, [load]);
  return { data: state, busy, refresh: () => load(true) };
}
