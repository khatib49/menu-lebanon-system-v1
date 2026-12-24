"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { defaultOptionIds, unitPriceFor } from "@/lib/menu";
import type { OrderLineInput } from "@/lib/store";
import type { MenuItem } from "@/lib/types";
import { cartLineKey, type CartLine } from "@/features/guest/guest-context";
import type { ChosenLine } from "@/features/guest/item-choices";

const changed = "tawla-takeaway-cart";

function subscribe(onChange: () => void): () => void {
  window.addEventListener(changed, onChange);
  return () => window.removeEventListener(changed, onChange);
}

export type TakeawayCart = {
  lines: CartLine[];
  count: number;
  total: number;
  /** How many of a dish are in the basket, whatever the options. */
  countOf: (itemId: string) => number;
  add: (line: ChosenLine) => void;
  /** Several dishes at once ("Your usual"). */
  addAll: (lines: ChosenLine[]) => void;
  /** The "+" on a dish without required choices: one more with the default options. */
  addDefault: (item: MenuItem) => void;
  /** The "−" on a dish: one less of its latest line. */
  removeOne: (itemId: string) => void;
  change: (key: string, delta: number) => void;
  clear: () => void;
  /** What the pick-up API takes. */
  orderLines: () => OrderLineInput[];
};

/**
 * The guest's takeaway basket, shared by the menu link and the pick-up page and kept for the browser tab.
 * Each line keeps its options and kitchen note, like the table cart.
 */
export function useTakeawayCart(slug: string, items: MenuItem[]): TakeawayCart {
  const key = `tawla-takeaway-cart:${slug}`;
  const raw = useSyncExternalStore(subscribe, () => window.sessionStorage.getItem(key), () => null);
  const byId = useMemo(() => new Map(items.filter((item) => item.available).map((item) => [item.id, item])), [items]);
  const lines = useMemo<CartLine[]>(() => {
    const stored = raw ? (JSON.parse(raw) as CartLine[]) : [];
    // Prices follow today's menu and offers, not what they were when the dish was added.
    return (Array.isArray(stored) ? stored : []).flatMap((line) => {
      const item = byId.get(line.itemId);
      return item && line.quantity > 0 ? [{ ...line, unitPrice: unitPriceFor(item, line.optionIds) }] : [];
    });
  }, [raw, byId]);

  const save = useCallback(
    (next: CartLine[]) => {
      const kept = next.filter((line) => line.quantity > 0);
      if (kept.length) {
        window.sessionStorage.setItem(key, JSON.stringify(kept));
      } else {
        window.sessionStorage.removeItem(key);
      }
      window.dispatchEvent(new Event(changed));
    },
    [key],
  );

  return useMemo<TakeawayCart>(() => {
    const addAll = (added: ChosenLine[]) => {
      const next = new Map(lines.map((line) => [line.key, line]));
      for (const line of added) {
        const lineKey = cartLineKey(line);
        const existing = next.get(lineKey);
        next.set(lineKey, existing ? { ...existing, quantity: existing.quantity + line.quantity } : { ...line, key: lineKey });
      }
      save([...next.values()]);
    };
    const add = (line: ChosenLine) => addAll([line]);
    return {
      lines,
      count: lines.reduce((sum, line) => sum + line.quantity, 0),
      total: Math.round(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0) * 100) / 100,
      countOf: (itemId) => lines.filter((line) => line.itemId === itemId).reduce((sum, line) => sum + line.quantity, 0),
      add,
      addAll,
      addDefault: (item) => {
        const optionIds = defaultOptionIds(item);
        add({ itemId: item.id, quantity: 1, optionIds, unitPrice: unitPriceFor(item, optionIds) });
      },
      removeOne: (itemId) => {
        const last = lines.filter((line) => line.itemId === itemId).at(-1);
        if (last) {
          save(lines.map((line) => (line.key === last.key ? { ...line, quantity: line.quantity - 1 } : line)));
        }
      },
      change: (lineKey, delta) => save(lines.map((line) => (line.key === lineKey ? { ...line, quantity: Math.min(50, line.quantity + delta) } : line))),
      clear: () => save([]),
      orderLines: () => lines.map(({ itemId, quantity, optionIds, note }) => ({ itemId, quantity, optionIds, note })),
    };
  }, [lines, save]);
}
