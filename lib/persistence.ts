import { createHash } from "node:crypto";
import { databaseUrl, migrate, withClient } from "./db";
import { saveDueViews } from "./dish-views";
import { decode, encode } from "./json-codec";
import { createDefaultPlans } from "./platform";
import { createDemoVenues, createSeedPlatform, getPlatform, setPlatform, VenueMap, type Platform, type Store } from "./store";
import type { Plan } from "./types";
import { takeTouched, touch } from "./touch";

/**
 * Saves the app's data to Postgres (Supabase) so it survives sleeps, restarts and deploys.
 *
 * Step 1 of the database move: the app still works on its data in memory (lib/store.ts). On start, every business
 * is loaded from the `tawla_venues` table (or the demo data is saved there when the table is empty). After each
 * API request, the businesses that request touched are compared with what was last saved and the changed ones are
 * written back, each as one JSON document. A version number on each row stops an older server, such as the one
 * being replaced during a deploy, from writing over newer data.
 *
 * Only one server may run at a time: a second one would keep its own copy in memory.
 */

type Saved = { version: number; hash: string };

type PersistenceState = {
  loaded: boolean;
  venues: Map<string, Saved>;
  plans?: Saved;
  queue: Promise<void>;
  failing: boolean;
};

const globalForPersistence = globalThis as unknown as { __tawlaPersistence?: PersistenceState };

function state(): PersistenceState {
  return (globalForPersistence.__tawlaPersistence ??= { loaded: false, venues: new Map(), queue: Promise.resolve(), failing: false });
}

export const persistenceEnabled = (): boolean => Boolean(databaseUrl());

const hashOf = (text: string): string => createHash("sha256").update(text).digest("base64url");

/** Reads a business without marking it touched again. */
const peek = (venues: VenueMap, slug: string): Store | undefined => Map.prototype.get.call(venues, slug) as Store | undefined;
const place = (venues: VenueMap, slug: string, store: Store): void => void Map.prototype.set.call(venues, slug, store);

const SWEEP_MS = 5_000;

/** Loads the saved data (runs the migrations first). Called once from instrumentation.ts before the server takes requests. */
export async function startPersistence(): Promise<void> {
  const current = state();
  if (!persistenceEnabled() || current.loaded) {
    return;
  }
  const applied = await migrate();
  if (applied.length) {
    console.log(`[tawla] Database migrations applied: ${applied.join(", ")}`);
  }

  const { venueRows, planRow } = await withClient(async (client) => ({
    venueRows: (await client.query<{ slug: string; data: string; version: number }>("select slug, data::text as data, version from tawla_venues")).rows,
    planRow: (await client.query<{ data: string; version: number }>("select data::text as data, version from tawla_platform where key = 'plans'")).rows[0],
  }));

  let platform: Platform;
  if (venueRows.length === 0 && !planRow) {
    platform = createSeedPlatform();
    console.log("[tawla] Empty database: saving the demo businesses");
  } else {
    const venues = new VenueMap();
    for (const row of venueRows) {
      const store = decode<Store>(row.data);
      place(venues, row.slug, store);
      current.venues.set(row.slug, { version: row.version, hash: hashOf(encode(store)) });
    }
    const plans = planRow ? decode<Plan[]>(planRow.data) : createDefaultPlans();
    if (planRow) {
      current.plans = { version: planRow.version, hash: hashOf(encode(plans)) };
    }
    platform = { venues, plans };
    console.log(`[tawla] Loaded ${venueRows.length} businesses from the database`);
  }

  setPlatform(platform);
  takeTouched();
  current.loaded = true;
  // New businesses (the demo data on a first start) have no saved version yet, so this saves them.
  await flushChanges();

  // Some reads change data too (sample customers made on first view, photo A/B counts…). Requests save what they
  // touched; this also catches changes made outside API requests, such as server-rendered pages.
  // API requests save before they answer, so a stop or crash loses at most these few seconds of such changes.
  setInterval(() => {
    saveDueViews();
    void flushChanges();
  }, SWEEP_MS).unref();
}

/** Saves every changed business. Never throws: a failed save is logged and tried again on the next flush. */
export function flushChanges(): Promise<void> {
  const current = state();
  if (!current.loaded) {
    return Promise.resolve();
  }
  current.queue = current.queue.then(saveChanged).catch((error) => console.error("[tawla] Saving failed", error));
  return current.queue;
}

/** After a request: saves what it changed (no-op without a database). */
export async function saveAfterRequest(): Promise<void> {
  if (persistenceEnabled()) {
    await flushChanges();
  }
}

async function saveChanged(): Promise<void> {
  const current = state();
  const { venues } = getPlatform();
  const slugs = new Set(takeTouched());
  for (const slug of venues.keys()) {
    if (!current.venues.has(slug)) {
      slugs.add(slug);
    }
  }
  for (const slug of current.venues.keys()) {
    if (!venues.has(slug)) {
      slugs.add(slug);
    }
  }

  let failed = false;
  for (const slug of slugs) {
    try {
      await saveVenue(slug);
    } catch (error) {
      failed = true;
      touch(slug);
      if (!current.failing) {
        console.error(`[tawla] Could not save ${slug}; will try again`, error);
      }
    }
  }
  try {
    await savePlans();
  } catch (error) {
    failed = true;
    if (!current.failing) {
      console.error("[tawla] Could not save the plans; will try again", error);
    }
  }
  if (current.failing && !failed) {
    console.log("[tawla] Saving works again");
  }
  current.failing = failed;
}

async function saveVenue(slug: string): Promise<void> {
  const current = state();
  const { venues } = getPlatform();
  const store = peek(venues, slug);
  const saved = current.venues.get(slug);

  if (!store) {
    if (saved) {
      await withClient((client) => client.query("delete from tawla_venues where slug = $1", [slug]));
      current.venues.delete(slug);
    }
    return;
  }

  const text = encode(store);
  const hash = hashOf(text);
  if (saved?.hash === hash) {
    return;
  }
  const result = await withClient((client) =>
    saved
      ? client.query<{ version: number }>(
          "update tawla_venues set data = $2::jsonb, version = version + 1, updated_at = now() where slug = $1 and version = $3 returning version",
          [slug, text, saved.version],
        )
      : client.query<{ version: number }>(
          "insert into tawla_venues (slug, data) values ($1, $2::jsonb) on conflict (slug) do nothing returning version",
          [slug, text],
        ),
  );
  if (result.rows[0]) {
    current.venues.set(slug, { version: result.rows[0].version, hash });
    return;
  }
  // Another server saved a newer copy (for example the one replacing this server during a deploy): take that copy.
  console.warn(`[tawla] ${slug} was changed by another server; loading its copy`);
  await reloadVenue(slug);
}

async function reloadVenue(slug: string): Promise<void> {
  const current = state();
  const { venues } = getPlatform();
  const row = (
    await withClient((client) => client.query<{ data: string; version: number }>("select data::text as data, version from tawla_venues where slug = $1", [slug]))
  ).rows[0];
  if (!row) {
    Map.prototype.delete.call(venues, slug);
    current.venues.delete(slug);
    return;
  }
  const store = decode<Store>(row.data);
  place(venues, slug, store);
  current.venues.set(slug, { version: row.version, hash: hashOf(encode(store)) });
}

async function savePlans(): Promise<void> {
  const current = state();
  const platform = getPlatform();
  const text = encode(platform.plans);
  const hash = hashOf(text);
  if (current.plans?.hash === hash) {
    return;
  }
  const saved = current.plans;
  const result = await withClient((client) =>
    saved
      ? client.query<{ version: number }>(
          "update tawla_platform set data = $1::jsonb, version = version + 1, updated_at = now() where key = 'plans' and version = $2 returning version",
          [text, saved.version],
        )
      : client.query<{ version: number }>(
          "insert into tawla_platform (key, data) values ('plans', $1::jsonb) on conflict (key) do nothing returning version",
          [text],
        ),
  );
  if (result.rows[0]) {
    current.plans = { version: result.rows[0].version, hash };
    return;
  }
  console.warn("[tawla] The plans were changed by another server; loading its copy");
  const row = (await withClient((client) => client.query<{ data: string; version: number }>("select data::text as data, version from tawla_platform where key = 'plans'"))).rows[0];
  if (row) {
    platform.plans = decode<Plan[]>(row.data);
    current.plans = { version: row.version, hash: hashOf(encode(platform.plans)) };
  }
}

/**
 * Puts the demo businesses (Beit Beirut, Soubra's and the samples) back to their starting data. Other businesses,
 * such as real sign-ups, are left as they are. Works with or without a database.
 */
export async function resetDemoVenues(): Promise<{ reset: string[] }> {
  const { venues } = getPlatform();
  const fresh = createDemoVenues();
  for (const store of fresh) {
    venues.set(store.entity.slug, store);
  }
  await saveAfterRequest();
  return { reset: fresh.map((store) => store.entity.slug) };
}
