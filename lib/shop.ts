import { normalizePhone, randomCode, whatsappLink } from "./rewards";
import {
  buildOrderLines,
  estimateMinutes,
  getRestaurant,
  getStore,
  newId,
  paymentReference,
  pricedEntity,
  requireFeature,
  roundMoney,
  StoreError,
  type OrderLineInput,
  type Store,
} from "./store";
import type { Locale, MenuItem, Order, PrescriptionRequest, StockAlert } from "./types";
import { earliestPickup, missingForMinimum, takeawaySettings, takeawayStatus, withinHours } from "./takeaway-rules";

/*
 * Shop services: order ahead and pick up at the counter, prescription photos for pharmacies
 * and "tell me when it is back" alerts.
 */

function readName(value: unknown): string {
  const name = typeof value === "string" ? value.trim().slice(0, 60) : "";
  if (name.length < 2) {
    throw new StoreError("Enter your name");
  }
  return name;
}

function readPhone(value: unknown): string {
  const phone = typeof value === "string" ? normalizePhone(value) : null;
  if (!phone) {
    throw new StoreError("Enter a valid phone number");
  }
  return phone;
}

/** Stops one phone from flooding a business with requests. */
function limitPerPhone(entries: Array<{ phone: string; createdAt: string }>, phone: string, max: number): void {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  if (entries.filter((entry) => entry.phone === phone && entry.createdAt >= since).length >= max) {
    throw new StoreError("Too many requests. Please try again later.", 429);
  }
}

export type PickupInput = {
  name?: unknown;
  phone?: unknown;
  at?: unknown;
  lines?: OrderLineInput[];
  /** "cash" at the counter (default) or "whish", sent by hand and confirmed by the owner. */
  payWith?: unknown;
  /** Placed from the public menu link. */
  fromLink?: unknown;
  /** Bring it to the car: how to spot it. Only where the business offers it. */
  car?: unknown;
};

/** A pick-up order: the kitchen sees it as "Pick-up" and it is paid at the counter. */
export function placePickupOrder(slug: string, input: PickupInput): Order {
  requireFeature(slug, "pickup");
  const restaurant = pricedEntity(slug);
  if (!restaurant.options.pickup) {
    throw new StoreError("Pick-up is not available here");
  }
  const name = readName(input.name);
  const phone = readPhone(input.phone);
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new StoreError("The order is empty");
  }
  const rules = takeawaySettings(restaurant.options);
  const nowDate = new Date();
  const status = takeawayStatus(rules, nowDate);
  if (status === "paused") {
    throw new StoreError("Takeaway is paused right now. Please try again a bit later.", 409);
  }
  let at: string | undefined;
  if (input.at) {
    const time = new Date(String(input.at));
    if (Number.isNaN(time.getTime()) || time.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
      throw new StoreError("Choose a pick-up time in the next 24 hours");
    }
    // A little slack for a guest who took a few minutes to fill the form.
    if (time.getTime() < earliestPickup(rules, nowDate).getTime() - 10 * 60 * 1000) {
      throw new StoreError(`The kitchen needs ${rules.prepMinutes} minutes. Choose a later time.`);
    }
    if (!withinHours(rules, time)) {
      throw new StoreError("Choose a time within the takeaway hours");
    }
    at = time.toISOString();
  } else if (status === "closed") {
    throw new StoreError("Takeaway is closed now. Choose a pick-up time within the takeaway hours.");
  }
  let car: string | undefined;
  if (input.car !== undefined && input.car !== null && input.car !== "") {
    if (!rules.curbside) {
      throw new StoreError("This business does not bring orders to the car");
    }
    car = typeof input.car === "string" ? input.car.trim().slice(0, 60) : "";
    if (car.length < 2) {
      throw new StoreError("Describe your car so we can find you");
    }
  }
  const payWith = input.payWith === undefined || input.payWith === "cash" ? "cash" : input.payWith === "whish" ? "whish" : null;
  if (!payWith) {
    throw new StoreError("Choose cash or Whish");
  }
  if (payWith === "whish" && !restaurant.options.whish?.number) {
    throw new StoreError("This business does not take Whish yet");
  }
  const store = getStore(slug);
  const recent = store.orders.filter((order) => order.pickup).map((order) => ({ phone: order.pickup!.phone, createdAt: order.createdAt }));
  limitPerPhone(recent, phone, 5);

  const lines = buildOrderLines(restaurant, input.lines);
  const total = roundMoney(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0));
  const missing = missingForMinimum(rules, total);
  if (missing > 0) {
    throw new StoreError(`The minimum takeaway order is $${rules.minOrder!.toFixed(2)}`);
  }
  const now = new Date().toISOString();
  const order: Order = {
    id: newId("ord"),
    number: store.nextOrderNumber++,
    table: 0,
    status: "new",
    lines,
    total,
    createdAt: now,
    updatedAt: now,
    etaMinutes: Math.max(estimateMinutes(store, restaurant, lines), rules.prepMinutes),
    pickup: { name, phone, code: randomCode(4), at, car },
    payment: { method: payWith, status: "unpaid", reference: "" },
    fromLink: input.fromLink === true ? true : undefined,
  };
  order.payment!.reference = paymentReference(`P${order.number}`);
  store.orders.push(order);
  return order;
}

/** A pick-up order, for the guest's tracking page. The id is only known to the guest who placed it. */
export function getPickupOrder(slug: string, orderId: string): Order {
  getRestaurant(slug);
  const order = getStore(slug).orders.find((candidate) => candidate.id === orderId && candidate.pickup);
  if (!order) {
    throw new StoreError("Order not found", 404);
  }
  return order;
}

/** The guest is outside in their car: the board flags the order so someone brings it out. */
export function markPickupArrived(slug: string, orderId: string): Order {
  const order = getPickupOrder(slug, orderId);
  if (!order.pickup!.car) {
    throw new StoreError("This order is collected at the counter");
  }
  if (order.status === "served" || order.status === "cancelled") {
    throw new StoreError("This order is already closed");
  }
  order.pickup!.arrivedAt ??= new Date().toISOString();
  order.updatedAt = new Date().toISOString();
  return order;
}

export type PrescriptionInput = { name: string; phone: string; note?: string };

/** Checks a prescription request (pharmacy open to it, name, phone, not too many) before its photo is saved. */
export function checkPrescription(slug: string, input: { name?: unknown; phone?: unknown; note?: unknown }): PrescriptionInput {
  const restaurant = getRestaurant(slug);
  if (restaurant.suspended || !restaurant.options.prescriptions) {
    throw new StoreError("This pharmacy does not take prescriptions online", 403);
  }
  const name = readName(input.name);
  const phone = readPhone(input.phone);
  limitPerPhone(getStore(slug).prescriptions, phone, 3);
  return { name, phone, note: typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 300) : undefined };
}

/** A guest sends a photo of their prescription; the pharmacist answers on WhatsApp. */
export function addPrescription(slug: string, input: PrescriptionInput, photo: string): PrescriptionRequest {
  const request: PrescriptionRequest = { id: newId("rx"), ...input, photo, status: "new", createdAt: new Date().toISOString() };
  getStore(slug).prescriptions.unshift(request);
  return request;
}

export function updatePrescription(slug: string, id: string, status: unknown): PrescriptionRequest {
  const request = getStore(slug).prescriptions.find((candidate) => candidate.id === id);
  if (!request) {
    throw new StoreError("Request not found", 404);
  }
  if (status !== "new" && status !== "ready" && status !== "done") {
    throw new StoreError("Unknown status");
  }
  request.status = status;
  return request;
}

/** "Tell me when it is back": one alert per phone and item. */
export function addStockAlert(slug: string, input: { itemId?: unknown; name?: unknown; phone?: unknown; locale?: unknown }): StockAlert {
  const restaurant = getRestaurant(slug);
  if (restaurant.suspended) {
    throw new StoreError("This business is not available right now", 403);
  }
  const item = restaurant.items.find((candidate) => candidate.id === input.itemId);
  if (!item) {
    throw new StoreError("Item not found", 404);
  }
  if (item.available) {
    throw new StoreError("This item is available now");
  }
  const store = getStore(slug);
  const phone = readPhone(input.phone);
  const existing = store.stockAlerts.find((alert) => alert.itemId === item.id && alert.phone === phone && !alert.notifiedAt);
  if (existing) {
    return existing;
  }
  limitPerPhone(store.stockAlerts, phone, 10);
  const alert: StockAlert = {
    id: newId("stk"),
    itemId: item.id,
    name: readName(input.name),
    phone,
    locale: (input.locale === "en" ? "en" : "ar") as Locale,
    createdAt: new Date().toISOString(),
  };
  store.stockAlerts.unshift(alert);
  return alert;
}

/** Queues the WhatsApp messages for everyone waiting for an item that is back. */
export function notifyBackInStock(store: Store, item: MenuItem): void {
  const now = new Date().toISOString();
  for (const alert of store.stockAlerts.filter((entry) => entry.itemId === item.id && !entry.notifiedAt)) {
    alert.notifiedAt = now;
    const place = store.entity.name[alert.locale];
    const dish = item.name[alert.locale];
    store.messages.unshift({
      id: newId("msg"),
      to: { name: alert.name, phone: alert.phone },
      kind: "back_in_stock",
      body:
        alert.locale === "ar"
          ? `أهلا ${alert.name}، ${dish} رجع متوفّر عند ${place}. منحجزلك ياه؟`
          : `Hi ${alert.name}, ${dish} is back in stock at ${place}. Shall we keep one for you?`,
      status: "pending",
      createdAt: now,
    });
  }
}

/** The owner's inbox: prescriptions and back-in-stock requests still waiting. */
export function getInbox(slug: string): {
  prescriptions: Array<PrescriptionRequest & { whatsapp: string }>;
  stockAlerts: Array<StockAlert & { itemName: MenuItem["name"] }>;
  pickups: Order[];
} {
  const store = getStore(slug);
  const restaurant = store.entity;
  return {
    prescriptions: store.prescriptions.slice(0, 100).map((request) => ({
      ...request,
      whatsapp: whatsappLink(
        request.phone,
        `${restaurant.name.ar} / ${restaurant.name.en}: ${request.name}, ` +
          (request.status === "ready" ? "your order is ready to collect." : "we received your prescription."),
      ),
    })),
    stockAlerts: store.stockAlerts
      .filter((alert) => !alert.notifiedAt)
      .map((alert) => ({ ...alert, itemName: restaurant.items.find((item) => item.id === alert.itemId)?.name ?? { ar: "", en: "" } })),
    pickups: store.orders
      .filter((order) => order.pickup && order.status !== "served" && order.status !== "cancelled")
      .sort((first, second) => first.createdAt.localeCompare(second.createdAt)),
  };
}
