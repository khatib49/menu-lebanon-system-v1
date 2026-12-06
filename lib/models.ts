import type { MenuItem } from "./types";

/** Where the dish GLB models are served from (see scripts/generate-dish-models.mts). */
const modelBase = process.env.NEXT_PUBLIC_MODEL_BASE ?? "/models";

export function modelUrl(item: MenuItem): string {
  return `${modelBase}/${item.id}.glb`;
}
