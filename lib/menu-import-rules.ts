import type { LocalizedText, MenuCategory, MenuImportItem, MenuItem } from "./types";

/** Rules of the menu import shared by the server (lib/menu-import.ts) and the review screen. No server code here. */

export const IMPORT_MAX_FILES = 10;
/** All the files of one import together. */
export const IMPORT_MAX_BYTES = 20 * 1024 * 1024;
/** Photos are made smaller on the phone first; one image may be at most this big (the AI's limit is 10 MB as text). */
export const IMPORT_MAX_IMAGE_BYTES = 7 * 1024 * 1024;

export type MenuCurrency = "USD" | "LBP";

const roundCents = (value: number): number => Math.round(value * 100) / 100;

/**
 * Pounds to dollars at the business's rate. Lebanese menus often drop the thousands ("450" for LBP 450,000), and no
 * dish costs less than LBP 10,000, so a small number is read as thousands.
 */
export function lbpToUsd(amount: number, lbpRate: number): number {
  const pounds = amount < 10_000 ? amount * 1000 : amount;
  return Math.max(0.01, roundCents(pounds / lbpRate));
}

/** Fills in the prices that waited for the owner to say which currency the menu uses. */
export function applyCurrency(item: MenuImportItem, currency: MenuCurrency, lbpRate: number): MenuImportItem {
  if (item.priceNote !== "ask-currency" || item.amount === undefined || item.price !== null) {
    return item;
  }
  const { amount, priceNote: _asked, ...rest } = item;
  void _asked;
  return currency === "USD" ? { ...rest, price: roundCents(amount) } : { ...rest, price: lbpToUsd(amount, lbpRate), priceNote: "from-lbp" };
}

/** A ticked dish cannot be published without a price. */
export const needsPrice = (item: MenuImportItem): boolean => item.include && !(item.price !== null && item.price > 0);

/** The same name written slightly differently: capitals, Arabic vowel marks, spaces and punctuation don't count. */
const plain = (text: string): string =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function sameName(first: LocalizedText, second: LocalizedText): boolean {
  return (["en", "ar"] as const).some((lang) => plain(first[lang]) !== "" && plain(first[lang]) === plain(second[lang]));
}

/** The category already on the menu that an imported one joins, if any. */
export const existingCategory = (categories: MenuCategory[], name: LocalizedText): MenuCategory | undefined =>
  categories.find((category) => sameName(category.name, name));

/** The dish already on the menu with this name, if any. */
export const existingItem = (items: MenuItem[], name: LocalizedText): MenuItem | undefined => items.find((item) => sameName(item.name, name));

/** Arabic and Persian digits and separators as "0-9.," */
export const latinDigits = (text: string): string =>
  text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");

/** "12,5" → [12.5], "450.000 ل.ل" → [450000], "٨" → [8]: every number printed in a price. */
export function printedNumbers(text: string): number[] {
  const latin = latinDigits(text);
  // A space only joins digits when it groups thousands ("450 000").
  return (latin.replace(/(\d) (?=\d{3}(?!\d))/g, "$1").match(/\d+(?:[.,]\d+)*/g) ?? []).map((token) => {
    const parts = token.split(/[.,]/);
    const last = parts.length > 1 ? parts[parts.length - 1] : "";
    const decimal = last !== "" && last.length !== 3;
    return Number(decimal ? `${parts.slice(0, -1).join("")}.${last}` : parts.join(""));
  });
}
