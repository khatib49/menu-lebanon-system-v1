import { normalizePhone } from "./rewards";
import { assertTable, getAccess, getRestaurant, getStore, newId, StoreError, type Store } from "./store";
import type { Locale, WifiAccess, WifiData, WifiGuest, WifiSettings } from "./types";

/*
 * Guest Wi-Fi: a guest leaves their phone number in the menu and gets the network's name and password. It works
 * with any router, because the guest's phone joins the network the usual way.
 *
 * The password is kept next to the business's public data (`Store.wifi`), never in it: only `joinWifi` hands it to
 * a guest, after they entered a number. The number is not checked with a code.
 *
 * Letting the router itself ask for the number (a captive portal, e.g. MikroTik or UniFi) would be a second kind of
 * `WifiAccess`, and checking the number with a code would be a step before the answer in `joinWifi`. The guests' list stays
 * the same for both.
 */

/** Longest network name, in bytes, and the password lengths routers accept (WPA2 / WPA3). */
const MAX_NETWORK_BYTES = 32;
const PASSWORD_LENGTH = { min: 8, max: 63 };
/** Uses this close together are one visit. */
const VISIT_MS = 3 * 60 * 60 * 1000;
/** Every number is kept in the business's own data, so the list can't grow without end: the oldest make room. */
const MAX_GUESTS = 5000;

const emptySettings: WifiSettings = { enabled: false, network: "", password: "" };

function wifiOf(store: Store): NonNullable<Store["wifi"]> {
  return (store.wifi ??= { settings: { ...emptySettings }, guests: [] });
}

/** Whether guests see the Wi-Fi button. Goes with the public data; the network and its password never do. */
export function wifiIsOn(slug: string): boolean {
  const settings = getStore(slug).wifi?.settings;
  const { status } = getAccess(slug);
  return Boolean(settings?.enabled && settings.network) && status !== "suspended" && status !== "expired";
}

/** What the owner sees: the settings with the password, and the numbers guests left, latest first. */
export function getWifi(slug: string): WifiData {
  const store = getStore(slug);
  const { settings = emptySettings, guests = [] } = store.wifi ?? {};
  const names = new Map(store.customers.map((customer) => [customer.phone, customer.name]));
  return {
    settings,
    guests: [...guests].sort((first, second) => second.lastAt.localeCompare(first.lastAt)).map((guest) => ({ ...guest, name: names.get(guest.phone) })),
  };
}

export function updateWifi(slug: string, body: Record<string, unknown>): WifiData {
  const current = getStore(slug).wifi?.settings ?? emptySettings;
  const text = (value: unknown, before: string): string => {
    if (value === undefined) {
      return before;
    }
    if (typeof value !== "string") {
      throw new StoreError("Invalid Wi-Fi settings");
    }
    return value.trim();
  };
  const network = text(body.network, current.network);
  const password = text(body.password, current.password);
  const enabled = body.enabled === undefined ? current.enabled : body.enabled === true;
  if (Buffer.byteLength(network, "utf8") > MAX_NETWORK_BYTES) {
    throw new StoreError("The network name is too long");
  }
  // An empty password is an open network.
  if (password && (password.length < PASSWORD_LENGTH.min || password.length > PASSWORD_LENGTH.max)) {
    throw new StoreError(`A Wi-Fi password has ${PASSWORD_LENGTH.min} to ${PASSWORD_LENGTH.max} characters`);
  }
  if (enabled && !network) {
    throw new StoreError("Enter the network name first");
  }
  wifiOf(getStore(slug)).settings = { enabled, network, password };
  return getWifi(slug);
}

/** Takes a number off the list, for a guest who asks. */
export function removeWifiGuest(slug: string, guestId: string): WifiData {
  const { wifi } = getStore(slug);
  if (!wifi?.guests.some((guest) => guest.id === guestId)) {
    throw new StoreError("This number is not on the list", 404);
  }
  wifi.guests = wifi.guests.filter((guest) => guest.id !== guestId);
  return getWifi(slug);
}

const globalForWifi = globalThis as unknown as { __tawlaWifiJoins?: Map<string, number[]> };
const JOIN_LIMIT = 60;
const JOIN_WINDOW_MS = 10 * 60 * 1000;

/** Stops a script from filling the list. Generous, because guests on one mobile network can share an address. */
function limitJoins(slug: string, address: string, now: number): void {
  const joins = (globalForWifi.__tawlaWifiJoins ??= new Map<string, number[]>());
  for (const [key, times] of joins) {
    if (times[times.length - 1] <= now - JOIN_WINDOW_MS) {
      joins.delete(key);
    }
  }
  const key = `${slug}:${address}`;
  const recent = (joins.get(key) ?? []).filter((time) => time > now - JOIN_WINDOW_MS);
  if (recent.length >= JOIN_LIMIT) {
    throw new StoreError("Too many tries. Wait a few minutes, or ask the staff for the Wi-Fi.", 429);
  }
  joins.set(key, [...recent, now]);
}

/** Body: phone, table, offers (agreed to receive offers), locale. The answer is the same whether or not the number was here before. */
export function joinWifi(slug: string, address: string, body: Record<string, unknown>, now = new Date()): WifiAccess {
  if (!wifiIsOn(slug)) {
    throw new StoreError("Wi-Fi sign-in is off here. Ask the staff.", 404);
  }
  const table = Number(body.table);
  assertTable(getRestaurant(slug), table);
  const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
  if (!phone) {
    throw new StoreError("Enter a valid phone number");
  }
  limitJoins(slug, address, now.getTime());

  const wifi = wifiOf(getStore(slug));
  rememberGuest(wifi, { phone, table, offers: body.offers === true, locale: body.locale === "en" ? "en" : "ar" }, now.toISOString());
  const { network, password } = wifi.settings;
  return { kind: "password", network, password };
}

type Visit = { phone: string; table: number; offers: boolean; locale: Locale };

function rememberGuest(wifi: NonNullable<Store["wifi"]>, { phone, table, offers, locale }: Visit, at: string): void {
  const known = wifi.guests.find((guest) => guest.phone === phone);
  const visits = known ? known.visits + (Date.parse(at) - Date.parse(known.lastAt) >= VISIT_MS ? 1 : 0) : 1;
  const guest: WifiGuest = {
    id: known?.id ?? newId("wfg"),
    phone,
    locale,
    table,
    visits,
    firstAt: known?.firstAt ?? at,
    lastAt: at,
    // An empty box on a later visit is not a "stop": the owner takes a number off the list for that.
    offersAt: known?.offersAt ?? (offers ? at : undefined),
  };
  // Latest last, so the ones dropped are those not seen for the longest.
  wifi.guests = [...wifi.guests.filter((other) => other !== known), guest].slice(-MAX_GUESTS);
}
