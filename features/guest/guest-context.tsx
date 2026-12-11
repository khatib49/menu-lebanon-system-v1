"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api-client";
import { businessTypes } from "@/lib/platform";
import { abVariant } from "./device";
import type { BillView, FeatureKey, Order, PublicEntity } from "@/lib/types";

export type CartLine = {
  key: string;
  itemId: string;
  quantity: number;
  optionIds: string[];
  note?: string;
  unitPrice: number;
};

type GuestContextValue = {
  slug: string;
  table: number;
  restaurant: PublicEntity;
  /** Whether the business's plan includes a feature right now. */
  has: (feature: FeatureKey) => boolean;
  /** What this kind of business calls its menu and the place the QR code sits (Menu/Table, Products/Counter…). */
  words: { menu: { ar: string; en: string }; spot: { ar: string; en: string } };
  /** Opened inside the Brand page's live preview: no pop-ups. */
  preview: boolean;
  /** `undefined` while loading, `null` when the table has no bill. */
  bill: BillView | null | undefined;
  refreshBill: () => Promise<void>;
  setBill: (bill: BillView | null) => void;
  /** Kitchen orders placed on the table's current bill, newest first. */
  orders: Order[];
  refreshOrders: () => Promise<void>;
  cart: CartLine[];
  addToCart: (line: Omit<CartLine, "key">) => void;
  changeQuantity: (key: string, delta: number) => void;
  clearCart: () => void;
  basePath: string;
};

const GuestContext = createContext<GuestContextValue | null>(null);

export const cartLineKey = (line: Pick<CartLine, "itemId" | "optionIds" | "note">): string =>
  `${line.itemId}|${[...line.optionIds].sort().join(",")}|${line.note ?? ""}`;

/** Puts dishes chosen elsewhere (the public menu link) in a table's cart, before opening its menu. */
export function seedTableCart(slug: string, table: number, lines: Array<Omit<CartLine, "key">>): void {
  const cartKey = `tawla-cart:${slug}:${table}`;
  const stored = window.sessionStorage.getItem(cartKey);
  const cart = stored ? (JSON.parse(stored) as CartLine[]) : [];
  for (const line of lines) {
    const key = cartLineKey(line);
    const existing = cart.find((candidate) => candidate.key === key);
    if (existing) {
      existing.quantity += line.quantity;
    } else {
      cart.push({ ...line, key });
    }
  }
  window.sessionStorage.setItem(cartKey, JSON.stringify(cart));
}

export function GuestProvider({
  slug,
  table,
  restaurant,
  preview = false,
  children,
}: {
  slug: string;
  table: number;
  restaurant: PublicEntity;
  preview?: boolean;
  children: ReactNode;
}) {
  const [bill, setBill] = useState<BillView | null | undefined>(undefined);
  const cartKey = `tawla-cart:${slug}:${table}`;
  // The provider only mounts in the browser (after the restaurant loads), so reading storage here is safe.
  const [cart, setCart] = useState<CartLine[]>(() => {
    const stored = typeof window === "undefined" ? null : window.sessionStorage.getItem(cartKey);
    return stored ? (JSON.parse(stored) as CartLine[]) : [];
  });

  const [orders, setOrders] = useState<Order[]>([]);

  const refreshOrders = useCallback(async () => {
    const data = await api<{ orders: Order[] }>(`/api/restaurants/${slug}/tables/${table}/orders`);
    setOrders(data.orders);
  }, [slug, table]);

  const refreshBill = useCallback(async () => {
    const data = await api<{ bill: BillView | null }>(`/api/restaurants/${slug}/tables/${table}/bill`);
    setBill(data.bill);
  }, [slug, table]);

  useEffect(() => {
    const poll = () => {
      api<{ bill: BillView | null }>(`/api/restaurants/${slug}/tables/${table}/bill`)
        .then((data) => setBill(data.bill))
        .catch(() => undefined);
      api<{ orders: Order[] }>(`/api/restaurants/${slug}/tables/${table}/orders`)
        .then((data) => setOrders(data.orders))
        .catch(() => undefined);
    };
    poll();
    const interval = window.setInterval(poll, 5000);
    return () => window.clearInterval(interval);
  }, [slug, table]);

  const updateCart = useCallback(
    (update: (lines: CartLine[]) => CartLine[]) => {
      setCart((current) => {
        const next = update(current);
        window.sessionStorage.setItem(cartKey, JSON.stringify(next));
        return next;
      });
    },
    [cartKey],
  );

  // Photo tests: half the phones see each dish's second photo, always the same one on a phone.
  const shown = useMemo<PublicEntity>(
    () => ({
      ...restaurant,
      items: restaurant.items.map((item) => (item.photoB && abVariant(item.id) === "b" ? { ...item, photo: item.photoB } : item)),
    }),
    [restaurant],
  );

  const value = useMemo<GuestContextValue>(
    () => ({
      slug,
      table,
      restaurant: shown,
      has: (feature) => restaurant.access.features.includes(feature),
      words: { menu: businessTypes[restaurant.type].menuWord, spot: businessTypes[restaurant.type].spotWord },
      preview,
      bill,
      refreshBill,
      setBill,
      orders,
      refreshOrders,
      cart,
      basePath: `/r/${slug}/t/${table}`,
      addToCart: (line) =>
        updateCart((lines) => {
          const key = cartLineKey(line);
          const existing = lines.find((candidate) => candidate.key === key);
          if (existing) {
            return lines.map((candidate) =>
              candidate.key === key ? { ...candidate, quantity: candidate.quantity + line.quantity } : candidate,
            );
          }
          return [...lines, { ...line, key }];
        }),
      changeQuantity: (key, delta) =>
        updateCart((lines) =>
          lines
            .map((line) => (line.key === key ? { ...line, quantity: line.quantity + delta } : line))
            .filter((line) => line.quantity > 0),
        ),
      clearCart: () => updateCart(() => []),
    }),
    [slug, table, restaurant, shown, preview, bill, refreshBill, orders, refreshOrders, cart, updateCart],
  );

  return <GuestContext.Provider value={value}>{children}</GuestContext.Provider>;
}

export function useGuest(): GuestContextValue {
  const context = useContext(GuestContext);
  if (!context) {
    throw new Error("useGuest must be used inside GuestProvider");
  }
  return context;
}
