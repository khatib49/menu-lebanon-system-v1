import type { MenuItem, Restaurant } from "./types";

/** Most dishes the opening screen's ring holds. */
export const SHOWCASE_MAX = 8;
/** Fewer than this and the ring looks empty: the logo shows alone. */
export const SHOWCASE_MIN = 4;

type Menu = Pick<Restaurant, "brand" | "items">;

const hasImage = (item: MenuItem): boolean => Boolean(item.cutout || item.photo);

/**
 * The dishes turning around the logo on the opening screen. The owner's own picks come first; without them,
 * the dishes with a cut-out (popular ones first), topped up with popular dishes that have a photo.
 * Returns none when there are too few to fill the ring.
 */
export function showcaseItems(menu: Menu): MenuItem[] {
  const available = menu.items.filter((item) => item.available && hasImage(item));
  const byId = new Map(available.map((item) => [item.id, item]));
  const chosen = menu.brand.showcase?.itemIds.map((id) => byId.get(id)).filter((item): item is MenuItem => Boolean(item)) ?? [];
  let picked = chosen;
  if (!chosen.length) {
    const popularFirst = [...available].sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)));
    const withCutout = popularFirst.filter((item) => item.cutout);
    const popularPhotos = available.filter((item) => item.popular && !item.cutout);
    picked = [...withCutout, ...popularPhotos];
  }
  picked = picked.slice(0, SHOWCASE_MAX);
  return picked.length >= SHOWCASE_MIN ? picked : [];
}

/** The speciality of the house: the owner's pick, else a popular dish with a 3D model, else one with a photo. */
export function signatureItem(menu: Menu): MenuItem | null {
  const chosenId = menu.brand.showcase?.signatureId;
  const chosen = chosenId ? menu.items.find((item) => item.id === chosenId && item.available) : undefined;
  if (chosen) {
    return chosen;
  }
  const popular = menu.items.filter((item) => item.available && item.popular);
  return popular.find((item) => item.model3d) ?? popular.find(hasImage) ?? null;
}

/** "Recommended" under the speciality: the popular dishes, without the speciality itself. */
export function recommendedItems(menu: Menu, signature: MenuItem | null, max = 8): MenuItem[] {
  return menu.items.filter((item) => item.available && item.popular && item.id !== signature?.id).slice(0, max);
}
