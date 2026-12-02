import type { Model } from "../../shared/types";
import { plots } from "./registry";

// Sits above the table. Renders nothing until a plot is registered, so the table never moves.
export function PlotSlot({ models, selectedId }: { models: Model[]; selectedId: string | null }) {
  if (!plots.length) return null;
  return (
    <section aria-label="Plots" class="plots">
      {plots.map((p) => (
        <p.component key={p.id} models={models} selectedId={selectedId} />
      ))}
    </section>
  );
}
