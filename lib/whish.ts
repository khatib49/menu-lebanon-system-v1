import { billKey, getRestaurant, getStore, payBill, roundMoney, StoreError, summarizeBill, type Store } from "./store";
import type { Bill, BillView, Order, PendingPayment, Restaurant, WhishInstructions } from "./types";

/*
 * Paying with Whish. There is no signed Whish merchant connection yet, so v1 is "manual": the
 * guest sends the amount to the business's own Whish number (or QR code) with a short reference,
 * says they sent it, and the owner confirms it after checking their Whish app.
 *
 * Everything the guest is told to do goes through `whishProvider`. A real connection (payment link
 * or request-to-pay, then a webhook that confirms it) replaces `manualWhish` there, and the owner's
 * confirm step is then done by the webhook calling `decideWhish`.
 */

export type WhishProvider = {
  /** Whether guests of this business can pay with Whish. */
  available: (entity: Restaurant) => boolean;
  /** What the guest is shown to pay `amount` with this `reference`. */
  instructions: (entity: Restaurant, amount: number, reference: string) => WhishInstructions;
};

const manualWhish: WhishProvider = {
  available: (entity) => Boolean(entity.options.whish?.number),
  instructions: (entity, amount, reference) => {
    const account = entity.options.whish;
    if (!account) {
      throw new StoreError("This business does not take Whish yet");
    }
    return { mode: "manual", number: account.number, name: account.name, qr: account.qr, amount: roundMoney(amount), reference };
  },
};

export const whishProvider: WhishProvider = manualWhish;

/** The guest says they sent the Whish transfer for their takeaway order. */
export function markOrderWhishSent(slug: string, orderId: string): Order {
  const order = getStore(slug).orders.find((candidate) => candidate.id === orderId && candidate.pickup);
  if (!order || order.payment?.method !== "whish") {
    throw new StoreError("Order not found", 404);
  }
  if (order.status === "cancelled") {
    throw new StoreError("This order was cancelled");
  }
  if (order.payment.status === "confirmed") {
    return order;
  }
  order.payment = { ...order.payment, status: "awaiting", sentAt: new Date().toISOString() };
  order.updatedAt = order.payment.sentAt!;
  return order;
}

function findPending(store: Store, id: string): { bill: Bill; pending: PendingPayment } | null {
  for (const bill of store.bills.values()) {
    const pending = bill.pending?.find((entry) => entry.id === id);
    if (pending) {
      return { bill, pending };
    }
  }
  return null;
}

/**
 * The owner checked their Whish app: the transfer arrived (`confirm`) or not (`reject`).
 * A confirmed table payment is recorded on the bill like any other payment (and can close it).
 */
export function decideWhish(
  slug: string,
  id: string,
  decision: unknown,
): { kind: "bill"; bill: BillView; pending: PendingPayment } | { kind: "order"; order: Order } {
  if (decision !== "confirm" && decision !== "reject") {
    throw new StoreError("Choose confirm or reject");
  }
  getRestaurant(slug);
  const store = getStore(slug);
  const now = new Date().toISOString();

  const order = store.orders.find((candidate) => candidate.id === id && candidate.payment?.method === "whish");
  if (order) {
    if (order.payment!.status === "unpaid") {
      throw new StoreError("The guest has not sent this Whish payment yet");
    }
    if (order.payment!.status !== "awaiting") {
      throw new StoreError("This Whish payment was already handled");
    }
    order.payment = { ...order.payment!, status: decision === "confirm" ? "confirmed" : "rejected", decidedAt: now };
    order.updatedAt = now;
    return { kind: "order", order };
  }

  const found = findPending(store, id);
  if (!found) {
    throw new StoreError("Whish payment not found", 404);
  }
  const { bill, pending } = found;
  if (pending.status === "unsent") {
    throw new StoreError("The guest has not sent this Whish payment yet");
  }
  if (pending.status !== "awaiting") {
    throw new StoreError("This Whish payment was already handled");
  }
  if (decision === "reject") {
    pending.status = "rejected";
    pending.decidedAt = now;
    return { kind: "bill", bill: payBillView(slug, bill.table), pending };
  }
  const { payment } = payBill(
    slug,
    bill.table,
    { splitMode: pending.splitMode, method: "whish", tip: pending.tip, amount: pending.amount, lines: pending.lines },
    { confirming: pending.id },
  );
  pending.status = "confirmed";
  pending.decidedAt = now;
  pending.paymentId = payment?.id;
  return { kind: "bill", bill: payBillView(slug, bill.table), pending };
}

function payBillView(slug: string, table: number): BillView {
  const bill = getStore(slug).bills.get(billKey(slug, table));
  if (!bill) {
    throw new StoreError("Bill not found", 404);
  }
  return summarizeBill(bill);
}

/**
 * The guest says they sent their table's Whish transfer. It is checked again against the bill (someone
 * else may have paid meanwhile), then held back from the bill until the owner confirms it.
 */
export function markPendingSent(slug: string, table: number, id: string): { bill: BillView; pending: PendingPayment } {
  const bill = getStore(slug).bills.get(billKey(slug, table));
  const pending = bill?.pending?.find((entry) => entry.id === id);
  if (!bill || !pending) {
    throw new StoreError("Whish payment not found", 404);
  }
  if (pending.status !== "unsent") {
    return { bill: summarizeBill(bill), pending };
  }
  const { summary } = summarizeBill(bill);
  if (bill.status !== "open" || pending.amount > roundMoney(summary.remaining - summary.awaiting) + 0.005) {
    throw new StoreError("This part of the bill was already paid. Check the bill before sending money.");
  }
  for (const selection of pending.lines ?? []) {
    const line = bill.lines.find((candidate) => candidate.id === selection.lineId);
    const held = (bill.pending ?? [])
      .filter((entry) => entry.status === "awaiting")
      .reduce((sum, entry) => sum + (entry.lines?.find((other) => other.lineId === selection.lineId)?.quantity ?? 0), 0);
    if (!line || selection.quantity > line.quantity - line.paidQuantity - held) {
      throw new StoreError("This part of the bill was already paid. Check the bill before sending money.");
    }
  }
  pending.status = "awaiting";
  pending.sentAt = new Date().toISOString();
  return { bill: summarizeBill(bill), pending };
}

/** A guest checking whether the owner confirmed their table Whish payment. */
export function getPendingPayment(slug: string, table: number, id: string): PendingPayment {
  const bill = getStore(slug).bills.get(billKey(slug, table));
  const pending = bill?.pending?.find((entry) => entry.id === id);
  if (!pending) {
    throw new StoreError("Whish payment not found", 404);
  }
  return pending;
}
