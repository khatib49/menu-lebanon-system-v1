/**
 * Dates and hours in Beirut, where every Tawla business is. The server's own clock is usually UTC, so
 * getHours() or setHours(0) there would be two or three hours off for the owner. Days are "YYYY-MM-DD" text.
 */

const TIME_ZONE = "Asia/Beirut";
const HOUR = 60 * 60 * 1000;

// Made once: building a formatter costs far more than using it.
const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

type BeirutTime = { date: string; hour: number; day: number };

/** Beirut is whole hours from UTC, so an hour's orders share one answer: the analytics read thousands of them. */
const known = new Map<number, BeirutTime>();
const KNOWN_MAX = 10_000;

/** The day, the hour (0-23) and the weekday (0 = Sunday) in Beirut at this moment. */
export function beirutTime(moment: Date): BeirutTime {
  const utcHour = Math.floor(moment.getTime() / HOUR);
  const time = known.get(utcHour) ?? readTime(moment);
  if (known.size >= KNOWN_MAX) {
    known.clear();
  }
  known.set(utcHour, time);
  return time;
}

function readTime(moment: Date): BeirutTime {
  const parts: Record<string, string> = {};
  for (const { type, value } of formatter.formatToParts(moment)) {
    parts[type] = value;
  }
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, hour: Number(parts.hour) % 24, day: weekdayOf(date) };
}

export const beirutDate = (moment: Date): string => beirutTime(moment).date;

/** 0 = Sunday. */
export const weekdayOf = (date: string): number => new Date(`${date}T00:00:00Z`).getUTCDay();

export function addDaysTo(date: string, days: number): string {
  const moved = new Date(`${date}T00:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

/** Days from the first date to the second (0 on the same day). */
export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / (24 * HOUR));

/**
 * The moment a day starts in Beirut: midnight, or 01:00 on the spring day whose clocks jump forward at midnight.
 * Beirut is 3 hours ahead of UTC in summer and 2 in winter, so it is the earlier of the two that falls on that day.
 */
export function startOfBeirutDay(date: string): Date {
  const midnightUtc = Date.parse(`${date}T00:00:00Z`);
  const summer = new Date(midnightUtc - 3 * HOUR);
  return beirutDate(summer) === date ? summer : new Date(midnightUtc - 2 * HOUR);
}
