"use client";

import { useEffect } from "react";
import { api } from "@/lib/api-client";
import type { MenuItem } from "@/lib/types";

/** Opens further apart than this belong to different visits. */
const VISIT_MS = 3 * 60 * 60 * 1000;

/** Notes on this phone that the dish was opened; false when it already was during this visit. */
function firstThisVisit(slug: string, itemId: string): boolean {
  const key = `tawla:opened:${slug}`;
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) ?? "null") as { at?: unknown; ids?: unknown } | null;
    const sameVisit = stored !== null && typeof stored.at === "number" && Date.now() - stored.at < VISIT_MS;
    const ids = sameVisit && Array.isArray(stored.ids) ? (stored.ids as unknown[]) : [];
    const first = !ids.includes(itemId);
    window.localStorage.setItem(key, JSON.stringify({ at: Date.now(), ids: first ? [...ids, itemId] : ids }));
    return first;
  } catch {
    // Private mode or full storage: a dish opened twice counts twice.
    return true;
  }
}

/**
 * Counts a dish the guest opened, once per visit, for the owner's "opened but rarely ordered" (lib/insights.ts).
 * Only the dish's id is sent; which dishes this phone opened stays on the phone. `enabled`: the guest can order it.
 */
export function useDishView(slug: string, item: MenuItem, enabled: boolean): void {
  const count = enabled && item.available;
  useEffect(() => {
    if (count && firstThisVisit(slug, item.id)) {
      void api(`/api/restaurants/${slug}/views`, { method: "POST", body: { itemId: item.id }, keepalive: true }).catch(() => undefined);
    }
  }, [slug, item.id, count]);
}
