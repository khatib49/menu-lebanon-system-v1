import type { DishModel3d, DishPhoto } from "./types";

/** Photos and 3D models of the sample dishes. Upload the restaurant's own from the dashboard. */
export const dishMedia: Record<string, { photo?: DishPhoto; model3d?: DishModel3d }> = {};
