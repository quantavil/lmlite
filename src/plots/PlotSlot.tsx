import { plots, type PlotProps } from "./registry";
import "../styles/plots.css";

// Dedicated Charts view. Renders nothing when no plots are registered or no models match.
export function PlotSlot({
  models,
  selectedId,
  onSelect,
  compareIds,
  onToggleCompare,
}: PlotProps) {
  if (!plots.length || !models.length) return null;

  return (
    <section aria-label="Charts" class="plots">
      <div class="plots-body">
        {plots.map((p) => (
          <p.component
            key={p.id}
            models={models}
            selectedId={selectedId}
            onSelect={onSelect}
            compareIds={compareIds}
            onToggleCompare={onToggleCompare}
          />
        ))}
      </div>
    </section>
  );
}
