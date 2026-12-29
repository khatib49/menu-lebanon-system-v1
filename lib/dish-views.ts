import { addDaysTo, beirutDate } from "./beirut";
import { isDemoSlug } from "./demo-slug";
import { getAccess, getPlatform, getRestaurant, getStore, StoreError } from "./store";
import type { DishViews } from "./types";

/**
 * Counts how often guests open each dish, for "opened but rarely ordered" on the owner's insights page.
 *
 * Only a number per dish and day is kept: no phone, table, name or time. The guest's phone reports a dish once per
 * visit (features/guest/dish-view.ts).
 *
 * Saving a business rewrites its whole document, so views don't join it one by one: they wait here, in memory, and
 * go in together at most every few minutes. A restart or deploy loses the ones still waiting.
 */

type Waiting = { startedAt: number; views: DishViews };

const globalForViews = globalThis as unknown as { __tawlaDishViews?: Map<string, Waiting> };

const waiting = (): Map<string, Waiting> => (globalForViews.__tawlaDishViews ??= new Map());

const SAVE_EVERY_MS = 5 * 60 * 1000;
/** The longest period of the insights page (13 weeks). */
const KEEP_DAYS = 91;

/** A guest opened a dish. Dishes they can't order now (sold out, or ordering is off) don't count. */
export function recordDishView(slug: string, body: Record<string, unknown>, now = new Date()): { ok: true } {
  const item = getRestaurant(slug).items.find((candidate) => candidate.id === body.itemId);
  if (!item) {
    throw new StoreError("Item not found", 404);
  }
  const { features } = getAccess(slug, now);
  if (item.available && (features.includes("ordering") || features.includes("pickup"))) {
    if (isDemoSlug(slug)) {
      // Never saved, so there is nothing to wait for: the visitor sees it on the insights page at once.
      const store = getStore(slug);
      store.dishViews = combine(store.dishViews, { since: now.toISOString(), days: { [beirutDate(now)]: { [item.id]: 1 } } }, now);
      return { ok: true };
    }
    const entry = waiting().get(slug) ?? { startedAt: now.getTime(), views: { since: now.toISOString(), days: {} } };
    waiting().set(slug, entry);
    const day = (entry.views.days[beirutDate(now)] ??= {});
    day[item.id] = (day[item.id] ?? 0) + 1;
    saveDueViews(now);
  }
  return { ok: true };
}

/** Both counts together, without the days too old to show. */
function combine(saved: DishViews | undefined, added: DishViews, now: Date): DishViews {
  const oldest = addDaysTo(beirutDate(now), 1 - KEEP_DAYS);
  const days = Object.fromEntries(Object.entries(saved?.days ?? {}).filter(([date]) => date >= oldest));
  for (const [date, dishes] of Object.entries(added.days)) {
    const day = { ...days[date] };
    for (const [itemId, count] of Object.entries(dishes)) {
      day[itemId] = (day[itemId] ?? 0) + count;
    }
    days[date] = day;
  }
  return { since: saved?.since ?? added.since, days };
}

/** Every view so far, the waiting ones included. Reading saves nothing. */
export function dishViews(slug: string, now = new Date()): DishViews | undefined {
  const saved = getStore(slug).dishViews;
  const added = waiting().get(slug)?.views;
  return added ? combine(saved, added, now) : saved;
}

/** Moves the views that waited long enough into their business, so lib/persistence.ts saves them with it. */
export function saveDueViews(now = new Date()): void {
  for (const [slug, entry] of waiting()) {
    if (now.getTime() - entry.startedAt < SAVE_EVERY_MS) {
      continue;
    }
    waiting().delete(slug);
    const store = getPlatform().venues.get(slug);
    if (store) {
      store.dishViews = combine(store.dishViews, entry.views, now);
    }
  }
}
