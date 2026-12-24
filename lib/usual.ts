import { unitPriceFor } from "./menu";
import type { Allergen, LocalizedText, MenuItem, Restaurant } from "./types";

/*
 * "Your usual": what a guest had on their last visit, to order again in one tap. The guest's phone remembers it
 * (features/guest/usual.tsx) and lib/usual-cookie.ts keeps a copy, so this file is shared by both. Names and prices
 * are remembered too, to tell the guest what changed since; what they pay is always today's menu.
 */

export type RememberedLine = {
  itemId: string;
  name: LocalizedText;
  quantity: number;
  options: Array<{ id: string; name: LocalizedText }>;
  note?: string;
  /** Price of one portion that day, options included. */
  unitPrice: number;
};

export type LastOrder = {
  /** When the visit's latest order was sent. */
  at: string;
  lines: RememberedLine[];
};

/** Orders this close together are one visit: a second round joins the first, and the card waits for the next visit. */
export const VISIT_HOURS = 3;
const VISIT_MS = VISIT_HOURS * 60 * 60 * 1000;
const MAX_LINES = 20;
const MAX_QUANTITY = 50;

type OrderedDish = { itemId: string; quantity: number; optionIds: string[]; note?: string };

const lineKey = (line: Pick<RememberedLine, "itemId" | "options" | "note">): string =>
  JSON.stringify([line.itemId, line.options.map((option) => option.id).sort(), line.note ?? ""]);

/** The order as it is remembered: with the names and prices of the day. */
export function rememberedLines(entity: Pick<Restaurant, "items">, dishes: OrderedDish[]): RememberedLine[] {
  return dishes.flatMap((dish) => {
    const item = entity.items.find((candidate) => candidate.id === dish.itemId);
    if (!item) {
      return [];
    }
    const options = (item.modifierGroups ?? [])
      .flatMap((group) => group.options)
      .filter((option) => dish.optionIds.includes(option.id))
      .map(({ id, name }) => ({ id, name }));
    return [{ itemId: item.id, name: item.name, quantity: dish.quantity, options, note: dish.note || undefined, unitPrice: unitPriceFor(item, dish.optionIds) }];
  });
}

/**
 * Adds an order to what is remembered. Within one visit the dishes are put together. A dish ordered twice keeps the
 * larger quantity rather than the sum, so an order that had to be sent again doesn't double.
 */
export function withOrder(previous: LastOrder | null, lines: RememberedLine[], now = new Date()): LastOrder | null {
  if (lines.length === 0) {
    return previous;
  }
  const sameVisit = previous !== null && now.getTime() - Date.parse(previous.at) < VISIT_MS;
  const merged = new Map<string, RememberedLine>();
  for (const line of [...(sameVisit ? previous.lines : []), ...lines]) {
    const key = lineKey(line);
    merged.set(key, { ...line, quantity: Math.min(MAX_QUANTITY, Math.max(line.quantity, merged.get(key)?.quantity ?? 0)) });
  }
  return { at: now.toISOString(), lines: [...merged.values()].slice(0, MAX_LINES) };
}

/** Takes a dish back out, when the guest removed it from the table's shared order. */
export function withoutDish(order: LastOrder, dish: OrderedDish): LastOrder | null {
  const key = lineKey({ itemId: dish.itemId, options: dish.optionIds.map((id) => ({ id, name: { ar: "", en: "" } })), note: dish.note || undefined });
  const lines = order.lines.filter((line) => lineKey(line) !== key);
  return lines.length ? { ...order, lines } : null;
}

/** Whether the guest is back for a new visit, rather than still on the one they ordered in. */
export function isBack(order: LastOrder, now: number): boolean {
  return now - Date.parse(order.at) >= VISIT_MS;
}

const isText = (value: unknown): value is LocalizedText => {
  const text = value as LocalizedText | null;
  return typeof text === "object" && text !== null && typeof text.ar === "string" && typeof text.en === "string";
};

/** Checks a remembered order read back from the phone or the cookie; null when it is missing or not one. */
export function readLastOrder(value: unknown): LastOrder | null {
  const order = value as LastOrder | null;
  if (typeof order !== "object" || order === null || typeof order.at !== "string" || Number.isNaN(Date.parse(order.at)) || !Array.isArray(order.lines)) {
    return null;
  }
  const lines = order.lines.slice(0, MAX_LINES).flatMap<RememberedLine>((line) => {
    if (
      typeof line !== "object" ||
      line === null ||
      typeof line.itemId !== "string" ||
      !isText(line.name) ||
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > MAX_QUANTITY ||
      !Number.isFinite(line.unitPrice) ||
      !Array.isArray(line.options)
    ) {
      return [];
    }
    const options = line.options.filter((option) => typeof option?.id === "string" && isText(option.name)).map(({ id, name }) => ({ id, name: { ar: name.ar, en: name.en } }));
    const note = typeof line.note === "string" ? line.note.slice(0, 200) || undefined : undefined;
    return [{ itemId: line.itemId, name: { ar: line.name.ar, en: line.name.en }, quantity: line.quantity, options, note, unitPrice: line.unitPrice }];
  });
  return lines.length ? { at: order.at, lines } : null;
}

export type UsualLine = {
  item: MenuItem;
  itemId: string;
  quantity: number;
  optionIds: string[];
  note?: string;
  /** Today's price. */
  unitPrice: number;
  /** What it cost last time, when that is different. */
  was?: number;
  /** Choices no longer offered, and what the dish gets instead where it needs one. */
  swapped: Array<{ from: LocalizedText | null; to: LocalizedText | null }>;
};

export type Usual = {
  at: string;
  /** What can be ordered again today. */
  lines: UsualLine[];
  total: number;
  soldOut: LocalizedText[];
  removed: LocalizedText[];
  /** Left out because of the allergies the guest avoids. */
  avoided: LocalizedText[];
  /** Dishes whose allergens nobody filled in, while the guest avoids some. */
  unlisted: number;
  /** Anything the guest should look at before it is sent. */
  changed: boolean;
};

/** Last visit's order against today's menu. */
export function checkUsual(entity: Pick<Restaurant, "items">, order: LastOrder, avoid: Allergen[]): Usual {
  const usual: Usual = { at: order.at, lines: [], total: 0, soldOut: [], removed: [], avoided: [], unlisted: 0, changed: false };
  for (const line of order.lines) {
    const item = entity.items.find((candidate) => candidate.id === line.itemId);
    if (!item) {
      usual.removed.push(line.name);
    } else if ((item.allergens ?? []).some((allergen) => avoid.includes(allergen))) {
      usual.avoided.push(item.name);
    } else if (!item.available) {
      usual.soldOut.push(item.name);
    } else {
      if (avoid.length && !item.allergens) {
        usual.unlisted += 1;
      }
      usual.lines.push(checkLine(item, line));
    }
  }
  usual.total = Math.round(usual.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0) * 100) / 100;
  usual.changed =
    usual.soldOut.length + usual.removed.length + usual.avoided.length + usual.unlisted > 0 || usual.lines.some((line) => line.was !== undefined || line.swapped.length > 0);
  return usual;
}

function checkLine(item: MenuItem, line: RememberedLine): UsualLine {
  const lost = new Map(line.options.map((option) => [option.id, option.name]));
  const optionIds: string[] = [];
  const added: LocalizedText[] = [];
  for (const group of item.modifierGroups ?? []) {
    const kept = group.options.filter((option) => lost.has(option.id)).slice(0, group.multiple ? undefined : 1);
    kept.forEach((option) => lost.delete(option.id));
    if (kept.length === 0 && group.required && group.options.length) {
      // The dish can't be ordered without this choice: the first one, as the menu's "+" does, and the guest is told.
      kept.push(group.options[0]);
      added.push(group.options[0].name);
    }
    optionIds.push(...kept.map((option) => option.id));
  }
  const gone = [...lost.values()];
  const unitPrice = unitPriceFor(item, optionIds);
  return {
    item,
    itemId: item.id,
    quantity: line.quantity,
    optionIds,
    note: line.note,
    unitPrice,
    was: unitPrice === line.unitPrice ? undefined : line.unitPrice,
    swapped: Array.from({ length: Math.max(gone.length, added.length) }, (_, index) => ({ from: gone[index] ?? null, to: added[index] ?? null })),
  };
}
