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
