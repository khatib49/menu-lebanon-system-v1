"use client";

import type { Allergen } from "@/lib/types";

/*
 * What the guest's phone remembers, in localStorage: a device id (group ordering, photo tests),
 * their first name, allergies to avoid, what they ordered before (taste profile), the Tawla
 * wallet (codes, gift cards, stamps) and orders waiting for the connection to come back.
 */

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the feature just does not remember.
  }
}

export function deviceId(): string {
  let id = read<string | null>("tawla:device", null);
  if (!id) {
    id = `d-${crypto.randomUUID().slice(0, 18)}`;
    write("tawla:device", id);
  }
  return id;
}

export const guestName = {
  get: (): string => read("tawla:name", ""),
  set: (name: string) => write("tawla:name", name.trim().slice(0, 30)),
};

/** The number they typed last, so they type it once. Only on this phone. */
export const guestPhone = {
  get: (): string => read("tawla:phone", ""),
  set: (phone: string) => write("tawla:phone", phone.trim().slice(0, 30)),
};

export const avoidList = {
  get: (): Allergen[] => read("tawla:avoid", []),
  set: (list: Allergen[]) => write("tawla:avoid", list),
};

/** Photo test variant for this phone: the same one every visit. */
export function abVariant(itemId: string): "a" | "b" {
  const seed = `${deviceId()}:${itemId}`;
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return hash % 2 === 0 ? "a" : "b";
}

export const tasteHistory = {
  get: (slug: string): string[] => read(`tawla:history:${slug}`, []),
  add: (slug: string, itemIds: string[]) => write(`tawla:history:${slug}`, [...itemIds, ...tasteHistory.get(slug)].slice(0, 40)),
};

export type WalletEntry = {
  slug: string;
  business: { ar: string; en: string };
  kind: "reward" | "gift" | "stamps" | "booking" | "pickup";
  code: string;
  label: string;
  /** Stamp card progress, e.g. 3 of 6. */
  progress?: { stamps: number; needed: number };
  /** Link back to it (pick-up tracking, booking). */
  href?: string;
  savedAt: string;
};

export const wallet = {
  get: (): WalletEntry[] => read("tawla:wallet", []),
  add: (entry: Omit<WalletEntry, "savedAt">) => {
    const others = wallet.get().filter((existing) => !(existing.slug === entry.slug && existing.kind === entry.kind && existing.code === entry.code));
    write("tawla:wallet", [{ ...entry, savedAt: new Date().toISOString() }, ...others].slice(0, 60));
  },
  remove: (entry: WalletEntry) =>
    write(
      "tawla:wallet",
      wallet.get().filter((existing) => !(existing.slug === entry.slug && existing.kind === entry.kind && existing.code === entry.code)),
    ),
};

export type QueuedOrder = { url: string; body: unknown; queuedAt: string };

/** Orders placed with no connection (power cut, weak signal): sent as soon as it is back. */
export const offlineQueue = {
  get: (): QueuedOrder[] => read("tawla:queue", []),
  add: (order: Omit<QueuedOrder, "queuedAt">) => write("tawla:queue", [...offlineQueue.get(), { ...order, queuedAt: new Date().toISOString() }]),
  set: (orders: QueuedOrder[]) => write("tawla:queue", orders),
};

/** True when a failed request means "no connection" rather than an answer from the server. */
export function isOffline(error: unknown): boolean {
  return (typeof navigator !== "undefined" && !navigator.onLine) || error instanceof TypeError;
}
