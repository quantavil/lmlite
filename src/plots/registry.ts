import type { ComponentType } from "preact";
import type { Model } from "../../shared/types";

// Future plots: add one entry here and nothing else changes.
export interface Plot {
  id: string;
  title: string;
  component: ComponentType<{ models: Model[]; selectedId: string | null }>;
}

export const plots: Plot[] = [];
