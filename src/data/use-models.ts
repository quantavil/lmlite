import { useEffect, useState } from "preact/hooks";
import type { Payload } from "../../shared/types";

export type State = { status: "loading" } | { status: "error" } | ({ status: "ready" } & Payload);

export function useModels(): State {
  const [state, setState] = useState<State>({ status: "loading" });
  useEffect(() => {
    fetch("/api/models")
      .then((r) => (r.ok ? (r.json() as Promise<Payload>) : Promise.reject(r.status)))
      .then((p) => setState({ status: "ready", ...p }))
      .catch(() => setState({ status: "error" }));
  }, []);
  return state;
}
