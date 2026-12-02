import type { ComponentType } from "preact";
import type { Model } from "../../shared/types";
import { FrontierPlot } from "./FrontierPlot";

export interface PlotProps {
  models: Model[];
  selectedId: string | null;
  onSelect?: (id: string) => void;
  compareIds?: string[];
  onToggleCompare?: (id: string) => void;
}

// Future plots: add one entry here and nothing else changes.
export interface Plot {
  id: string;
  title: string;
  component: ComponentType<PlotProps>;
}

export const plots: Plot[] = [
  {
    id: "frontier",
    title: "Charts & Frontier",
    component: FrontierPlot,
  },
];
