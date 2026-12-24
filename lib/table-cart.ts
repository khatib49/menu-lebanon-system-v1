import { addOrder, addWhatsappOrder, assertTable, billKey, buildOrderLines, getStore, newId, pricedEntity, requireFeature, StoreError } from "./store";
import type { BillView, Order, TableCartLine } from "./types";

/*
 * Group ordering: everyone at the table adds dishes from their own phone to one shared cart,
 * then anyone sends it all to the kitchen at once. Each dish keeps who ordered it, so the bill
 * can later be split by what each person had.
 */

export type TableCartView = { lines: Array<TableCartLine & { unitPrice: number }>; total: number };

function view(slug: string, lines: TableCartLine[]): TableCartView {
  const restaurant = pricedEntity(slug);
  const priced = lines.flatMap((line) => {
    try {
      const [orderLine] = buildOrderLines(restaurant, [line]);
      return [{ ...line, unitPrice: orderLine.unitPrice }];
    } catch {
      // The dish was removed or sold out since: it is dropped from the shared cart.
      return [];
    }
  });
  return { lines: priced, total: Math.round(priced.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0) * 100) / 100 };
}

function cartFor(slug: string, table: number): TableCartLine[] {
  requireFeature(slug, "ordering");
  assertTable(pricedEntity(slug), table);
  const store = getStore(slug);
  const key = billKey(slug, table);
  if (!store.tableCarts.has(key)) {
    store.tableCarts.set(key, []);
  }
  return store.tableCarts.get(key)!;
}

export function getTableCart(slug: string, table: number): TableCartView {
  return view(slug, cartFor(slug, table));
}

function readGuest(body: Record<string, unknown>): { guestId: string; guestName: string } {
  const guestId = typeof body.guestId === "string" && /^[\w-]{6,40}$/.test(body.guestId) ? body.guestId : "";
  const guestName = typeof body.guestName === "string" ? body.guestName.trim().slice(0, 30) : "";
  if (!guestId || !guestName) {
    throw new StoreError("Enter your name to order with the table");
  }
  return { guestId, guestName };
}

/** Adds one phone's dishes to the shared cart. */
export function addToTableCart(slug: string, table: number, body: Record<string, unknown>): TableCartView {
  const lines = cartFor(slug, table);
  const guest = readGuest(body);
  const input = Array.isArray(body.lines) ? (body.lines as Array<Record<string, unknown>>) : [];
  if (input.length === 0) {
    throw new StoreError("The cart is empty");
  }
  if (lines.length + input.length > 100) {
    throw new StoreError("The table cart is full");
  }
  const added: TableCartLine[] = input.map((line) => ({
    id: newId("tcl"),
    ...guest,
    itemId: String(line.itemId ?? ""),
    quantity: Number(line.quantity),
    optionIds: Array.isArray(line.optionIds) ? line.optionIds.filter((id): id is string => typeof id === "string") : [],
    note: typeof line.note === "string" ? line.note.slice(0, 200) || undefined : undefined,
    addedAt: new Date().toISOString(),
  }));
  // Checks every dish (exists, available, options) before anything is added.
  buildOrderLines(pricedEntity(slug), added);
  lines.push(...added);
  return view(slug, lines);
}

/** Removes a line; only the person who added it can. */
export function removeFromTableCart(slug: string, table: number, lineId: string, guestId: unknown): TableCartView {
  const lines = cartFor(slug, table);
  const index = lines.findIndex((line) => line.id === lineId);
  if (index < 0) {
    throw new StoreError("Not in the cart", 404);
  }
  if (lines[index].guestId !== guestId) {
    throw new StoreError("Only the person who added it can remove it", 403);
  }
  lines.splice(index, 1);
  return view(slug, lines);
}

/** Sends the whole table cart to the kitchen as one order. */
export function sendTableCart(slug: string, table: number): { bill: BillView; order: Order } {
  const lines = cartFor(slug, table);
  const sendable = view(slug, lines).lines;
  if (sendable.length === 0) {
    throw new StoreError("The table cart is empty");
  }
  const result = addOrder(slug, table, sendable);
  getStore(slug).tableCarts.set(billKey(slug, table), []);
  return result;
}

/**
 * Hands the table cart to WhatsApp. Only the lines in the message (`lineIds`) leave the cart: a dish someone
 * added in the meantime stays there for the next order.
 */
export function sendTableCartOnWhatsapp(slug: string, table: number, lineIds: unknown[], clientId?: string): { bill: BillView | null; order: Order } {
  const lines = cartFor(slug, table);
  const sendable = view(slug, lines).lines.filter((line) => lineIds.includes(line.id));
  const result = addWhatsappOrder(slug, table, sendable, clientId);
  const sent = new Set(sendable.map((line) => line.id));
  getStore(slug).tableCarts.set(billKey(slug, table), lines.filter((line) => !sent.has(line.id)));
  return result;
}
