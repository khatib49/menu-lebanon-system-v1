"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";
import type { PublicEntity } from "@/lib/types";
import { isBack, readLastOrder, rememberedLines, withoutDish, withOrder, type LastOrder } from "@/lib/usual";
import { abVariant, tasteHistory } from "./device";

/*
 * The guest's last order at each business, kept on their phone for "Your usual" (lib/usual.ts). It lives in
 * localStorage, so it is there at once and without a connection, with a copy in a cookie (lib/usual-cookie.ts)
 * that fills it again when the phone has cleared it.
 */

const changed = "tawla-usual";
const storageKey = (slug: string) => `tawla:usual:${slug}`;
const url = (slug: string) => `/api/restaurants/${slug}/usual`;

function parse(raw: string | null): LastOrder | null {
  try {
    return raw ? readLastOrder(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function rawOrder(slug: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(slug));
  } catch {
    return null;
  }
}

function saveOnPhone(slug: string, order: LastOrder | null): void {
  try {
    if (order) {
      window.localStorage.setItem(storageKey(slug), JSON.stringify(order));
    } else {
      window.localStorage.removeItem(storageKey(slug));
    }
  } catch {
    // Private mode or full storage: the cookie still remembers.
  }
  window.dispatchEvent(new Event(changed));
}

function save(slug: string, order: LastOrder | null): void {
  saveOnPhone(slug, order);
  void api(url(slug), { method: "PUT", body: { order }, keepalive: true }).catch(() => undefined);
}

type Dish = { itemId: string; quantity: number; optionIds?: string[]; note?: string };

/** Keeps what this phone just ordered, for the guest's next visit. */
export function rememberOrder(entity: PublicEntity, dishes: Dish[]): void {
  const lines = rememberedLines(entity, dishes.map((dish) => ({ ...dish, optionIds: dish.optionIds ?? [] })));
  if (lines.length) {
    save(entity.slug, withOrder(parse(rawOrder(entity.slug)), lines));
  }
}

/** A dish this guest took back out of the table's shared order. */
export function forgetDish(slug: string, dish: Dish): void {
  const order = parse(rawOrder(slug));
  if (order) {
    save(slug, withoutDish(order, { ...dish, optionIds: dish.optionIds ?? [] }));
  }
}

export const forgetOrder = (slug: string): void => save(slug, null);

/** After a table order: remembers the guest's taste and the order, and counts it for the dishes in a photo test. */
export function noteOrder(entity: PublicEntity, dishes: Dish[]): void {
  tasteHistory.add(entity.slug, dishes.map((dish) => dish.itemId));
  rememberOrder(entity, dishes);
  for (const { itemId } of dishes) {
    if (entity.items.find((item) => item.id === itemId)?.photoB) {
      void api(`/api/restaurants/${entity.slug}/ab`, { method: "POST", body: { itemId, variant: abVariant(itemId), event: "order" } }).catch(() => undefined);
    }
  }
}

/** In a demo copy, a phone that has no order yet gets one from two days ago, so the card has something to show. */
export function plantSampleUsual(entity: PublicEntity): void {
  if (rawOrder(entity.slug)) {
    return;
  }
  const lines = rememberedLines(entity, [
    { itemId: "franchise", quantity: 1, optionIds: [] },
    { itemId: "chicken-shawarma", quantity: 1, optionIds: ["medium"] },
    { itemId: "fries-box", quantity: 1, optionIds: [] },
  ]);
  if (lines.length) {
    saveOnPhone(entity.slug, { at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(), lines });
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changed, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(changed, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** The order to offer again: null on a first visit, and while the guest is still on the visit they ordered in. */
export function useLastOrder(slug: string, enabled: boolean): LastOrder | null {
  const raw = useSyncExternalStore(subscribe, () => rawOrder(slug), () => null);
  const [now, setNow] = useState(() => Date.now());

  // A tab left open since the last visit is a new visit when the guest comes back to it.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        setNow(Date.now());
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    if (!enabled || rawOrder(slug)) {
      return;
    }
    api<{ order: LastOrder | null }>(url(slug))
      .then(({ order }) => {
        if (order && !rawOrder(slug)) {
          saveOnPhone(slug, order);
        }
      })
      .catch(() => undefined);
  }, [slug, enabled]);

  return useMemo(() => {
    const order = enabled ? parse(raw) : null;
    return order && isBack(order, now) ? order : null;
  }, [raw, now, enabled]);
}
