import type { Locale } from "./types";

export function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

/** Lebanese pounds, rounded to the nearest 1,000 as cash prices usually are. */
export function formatLbp(usd: number, rate: number): string {
  const pounds = Math.round((usd * rate) / 1000) * 1000;
  return `${new Intl.NumberFormat("en-US").format(pounds)} LBP`;
}

export function formatTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", {
    day: "numeric",
    month: "short",
  }).format(new Date(iso));
}

/** "6 Dec" style label for a month/day birthday. */
export function formatBirthday(month: number, day: number, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { day: "numeric", month: "short" }).format(
    new Date(2024, month - 1, day),
  );
}

/** Shows a 6-character reward code as "ABC-123" so it is easy to read out. */
export function formatCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}
