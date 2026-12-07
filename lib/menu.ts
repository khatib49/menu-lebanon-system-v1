import type { MenuItem } from "./types";

/** Option ids picked when a guest adds an item without opening it: the first choice of each required single-choice group. */
export function defaultOptionIds(item: MenuItem): string[] {
  return (item.modifierGroups ?? [])
    .filter((group) => group.required && !group.multiple)
    .map((group) => group.options[0].id);
}

/** What a guest pays for the dish itself: the hot offer price while there is one. */
export function basePrice(item: Pick<MenuItem, "price" | "offerPrice">): number {
  return item.offerPrice !== undefined && item.offerPrice < item.price ? item.offerPrice : item.price;
}

export function unitPriceFor(item: MenuItem, optionIds: string[]): number {
  const extras = (item.modifierGroups ?? [])
    .flatMap((group) => group.options)
    .filter((option) => optionIds.includes(option.id))
    .reduce((sum, option) => sum + option.priceDelta, 0);
  return Math.round((basePrice(item) + extras) * 100) / 100;
}
