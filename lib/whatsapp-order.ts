import { formatLbp, formatUsd } from "./format";
import { whatsappLink } from "./rewards";
import type { Locale, LocalizedText, Order, VenueOptions } from "./types";

/*
 * WhatsApp ordering, for small places that answer their phone rather than watch a dashboard. The guest's
 * "Send order" opens WhatsApp with the order written out, and the guest still has to press send there. Tawla
 * can't see whether they did, so the order waits on the orders board as unconfirmed: it joins the table's
 * bill, the kitchen queue and the sales figures only when the staff accept it (see lib/store.ts).
 * Shared by the guest's phone, which writes the message, and the server.
 */

/** Whether table orders go through WhatsApp here: the owner switched it on and set a number. */
export function whatsappOrdering(options: VenueOptions): boolean {
  return Boolean(options.whatsappOrders && options.whatsapp);
}

/** Handed to WhatsApp by a guest, and not accepted by the staff (yet). */
export function isUnconfirmed(order: Order): boolean {
  return order.whatsapp !== undefined && order.whatsapp.confirmedAt === undefined;
}

/** Unconfirmed orders leave the board after this long, so a place that never opens it doesn't collect a pile. */
export const UNCONFIRMED_HOURS = 6;

/** Short code in the message and on the board, so the staff can match the two. Taken from the order's client id. */
export function whatsappCode(clientId: string): string {
  return clientId.replace(/[^a-z0-9]/gi, "").slice(0, 4).toUpperCase();
}

export type WhatsappOrderLine = {
  name: LocalizedText;
  modifiers: LocalizedText[];
  unitPrice: number;
  quantity: number;
  note?: string;
  guestName?: string;
};

export type WhatsappOrderMessage = {
  place: LocalizedText;
  /** What the business calls the spot with the QR code: Table, Counter… */
  spot: LocalizedText;
  table: number;
  lines: WhatsappOrderLine[];
  lbpRate: number;
  code: string;
  locale: Locale;
};

const words = {
  newOrder: { ar: "طلب جديد", en: "New order" },
  note: { ar: "ملاحظة", en: "Note" },
  total: { ar: "المجموع", en: "Total" },
  name: { ar: "الاسم", en: "Name" },
  code: { ar: "رمز الطلب", en: "Order code" },
} satisfies Record<string, LocalizedText>;

/** Guests' own words stay on one line, so a note can't pass for another line of the order. */
const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

/** The order as the guest sends it, in the guest's language. */
export function whatsappOrderText({ place, spot, table, lines, lbpRate, code, locale }: WhatsappOrderMessage): string {
  const names = [...new Set(lines.map((line) => oneLine(line.guestName ?? "")).filter(Boolean))];
  const total = Math.round(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0) * 100) / 100;
  return [
    `*${words.newOrder[locale]}: ${spot[locale]} ${table}*`,
    place[locale] || place.en || place.ar,
    "",
    ...lines.flatMap((line) => {
      // Several people on one order: each dish says whose it is.
      const who = names.length > 1 && line.guestName ? `, ${oneLine(line.guestName)}` : "";
      const choices = line.modifiers.map((modifier) => modifier[locale]).join(locale === "ar" ? "، " : ", ");
      return [
        `${line.quantity} × ${line.name[locale] || line.name.en || line.name.ar} (${formatUsd(line.unitPrice * line.quantity)})${who}`,
        ...(choices ? [`   ${choices}`] : []),
        ...(line.note ? [`   ${words.note[locale]}: ${oneLine(line.note)}`] : []),
      ];
    }),
    "",
    `*${words.total[locale]}: ${formatUsd(total)}* (${formatLbp(total, lbpRate)})`,
    ...(names.length === 1 ? [`${words.name[locale]}: ${names[0]}`] : []),
    `${words.code[locale]}: ${code}`,
  ].join("\n");
}

export function whatsappOrderLink(phone: string, message: WhatsappOrderMessage): string {
  return whatsappLink(phone, whatsappOrderText(message));
}
