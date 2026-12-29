import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isDemoSlug } from "./demo-slug";
import { runRetention } from "./retention";
import { createDemoVenue } from "./seed-demo";
import { StoreError, type Store } from "./store";

/*
 * Visitors' private copies of the Soubra's demo. Each one is a whole business with sample guests, orders and staff,
 * and whoever has its link can open every side of it without signing in: guest, waiter, kitchen and owner
 * (`requireOwner` and `requireStaff` in lib/auth.ts).
 *
 * That is safe because a copy holds nothing real and touches nothing real:
 * - it lives in memory only. It is never in the platform's list of businesses, so it is not saved to the database, not
 *   on the Discover page and not in the admin's list, and what a visitor types disappears with it;
 * - its link name ends in a signature, so nobody can make one up, and no real business can match it;
 * - uploads and everything that would call the AI are off (`refuseInDemo`, `getAccess`).
 *
 * A copy nobody uses is dropped. Opening its link again, also after a restart, starts it over from the sample data.
 */

type Copy = { store: Store; usedAt: number };

const globalForDemo = globalThis as unknown as { __tawlaDemo?: { copies: Map<string, Copy>; secret: string; starts: Map<string, number[]> } };

const demo = () => (globalForDemo.__tawlaDemo ??= { copies: new Map(), secret: process.env.SESSION_SECRET || randomBytes(32).toString("hex"), starts: new Map() });

const IDLE_MS = 6 * 60 * 60 * 1000;
/** Copies share the sample history, so one more costs little; the least recently used makes room. */
const MAX_COPIES = 40;

const signature = (id: string): string => createHmac("sha256", demo().secret).update(`demo-copy:${id}`).digest("hex").slice(0, 10);

/** A visitor's copy whose link name this server handed out. */
export function isDemoCopy(slug: string): boolean {
  if (!isDemoSlug(slug)) {
    return false;
  }
  const code = slug.slice(slug.lastIndexOf("-") + 1);
  return timingSafeEqual(Buffer.from(code.slice(8)), Buffer.from(signature(code.slice(0, 8))));
}

/** The copy's data, starting it over when it was dropped. Undefined for anything that is not a copy. */
export function demoStore(slug: string): Store | undefined {
  if (!isDemoCopy(slug)) {
    return undefined;
  }
  const { copies } = demo();
  const now = Date.now();
  let copy = copies.get(slug);
  if (!copy) {
    for (const [name, { usedAt }] of copies) {
      if (now - usedAt > IDLE_MS) {
        copies.delete(name);
      }
    }
    if (copies.size >= MAX_COPIES) {
      const [oldest] = [...copies].reduce((least, entry) => (entry[1].usedAt < least[1].usedAt ? entry : least));
      copies.delete(oldest);
    }
    copy = { store: createDemoVenue(slug, new Date(now)), usedAt: now };
    copies.set(slug, copy);
    // The daily job, so its reminders are waiting when the dashboard first opens.
    runRetention(slug, new Date(now));
  }
  copy.usedAt = now;
  return copy.store;
}

const START_LIMIT = 30;
const START_WINDOW_MS = 60 * 60 * 1000;

/** A new copy for a visitor. `address`: at most 30 an hour from one. */
export function startDemo(address: string): { slug: string } {
  const { starts } = demo();
  const now = Date.now();
  for (const [key, times] of starts) {
    if (times[times.length - 1] <= now - START_WINDOW_MS) {
      starts.delete(key);
    }
  }
  const recent = (starts.get(address) ?? []).filter((time: number) => time > now - START_WINDOW_MS);
  if (recent.length >= START_LIMIT) {
    throw new StoreError("Too many new demos. Try again later.", 429);
  }
  starts.set(address, [...recent, now]);
  const id = randomBytes(4).toString("hex");
  const slug = `demo-soubras-${id}${signature(id)}`;
  demoStore(slug);
  return { slug };
}

/** For what a visitor's copy must not do: keep files on our storage, or spend on the AI. */
export function refuseInDemo(slug: string, what: string): void {
  if (isDemoSlug(slug)) {
    throw new StoreError(`${what} is switched off in the demo`, 403);
  }
}
