import type { Model } from "../../shared/types";

export function filterModels(models: Model[], query: string, creator: string | null): Model[] {
  const q = query.trim().toLowerCase();
  return models.filter(
    (m) => (!creator || m.creator === creator) && (!q || `${m.name} ${m.creator}`.toLowerCase().includes(q)),
  );
}
