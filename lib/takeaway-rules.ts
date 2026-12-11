import type { TakeawaySettings, VenueOptions } from "./types";

/** What a business gets until the owner changes its takeaway settings. */
export const takeawayDefaults: TakeawaySettings = { prepMinutes: 20, slotMinutes: 15, paused: false, curbside: false };

export function takeawaySettings(options: Pick<VenueOptions, "takeaway">): TakeawaySettings {
  return { ...takeawayDefaults, ...options.takeaway };
}

const clock = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const isClockTime = (value: unknown): value is string => typeof value === "string" && clock.test(value);

const toMinutes = (value: string): number => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));

/** Minutes since midnight in Beirut, where every Tawla business is. */
export function beirutMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Beirut", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value("hour") * 60 + value("minute");
}

/** Is this moment inside the takeaway hours? No hours = always. Hours can run past midnight (18:00 to 02:00). */
export function withinHours(settings: TakeawaySettings, date: Date): boolean {
  if (!settings.hours) {
    return true;
  }
  const minute = beirutMinutes(date);
  const from = toMinutes(settings.hours.from);
  const to = toMinutes(settings.hours.to);
  return from <= to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** "open", "paused" (the owner stopped takeaway for now) or "closed" (outside the takeaway hours). */
export function takeawayStatus(settings: TakeawaySettings, now: Date): "open" | "paused" | "closed" {
  if (settings.paused) {
    return "paused";
  }
  return withinHours(settings, now) ? "open" : "closed";
}

/** The earliest moment an order placed now can be ready. */
export const earliestPickup = (settings: TakeawaySettings, now: Date): Date => new Date(now.getTime() + settings.prepMinutes * 60 * 1000);

/** Pick-up times a guest can choose: from the earliest ready time, every slot, over the next 3 hours, inside the hours. */
export function pickupSlots(settings: TakeawaySettings, now = new Date()): Date[] {
  const step = settings.slotMinutes * 60 * 1000;
  const first = Math.ceil(earliestPickup(settings, now).getTime() / step) * step;
  const last = now.getTime() + Math.max(3 * 60, settings.prepMinutes + 60) * 60 * 1000;
  const slots: Date[] = [];
  for (let time = first; time <= last; time += step) {
    const slot = new Date(time);
    if (withinHours(settings, slot)) {
      slots.push(slot);
    }
  }
  return slots;
}

/** How much more a basket needs to reach the minimum takeaway order (0 = enough). */
export function missingForMinimum(settings: TakeawaySettings, total: number): number {
  return settings.minOrder ? Math.max(0, Math.round((settings.minOrder - total) * 100) / 100) : 0;
}
