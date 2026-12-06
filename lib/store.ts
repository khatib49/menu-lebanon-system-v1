import { defaultOptionIds } from "./menu";
import { createDemoRestaurant } from "./seed";
import type {
  Bill,
  BillDiscount,
  BillLine,
  BillView,
  DashboardData,
  ItemSales,
  MenuItem,
  Order,
  OrderLine,
  OrderStatus,
  Payment,
  PaymentMethod,
  Restaurant,
  Customer,
  OutboxMessage,
  Review,
  ServiceRequest,
  SplitMode,
  TablePerson,
  Voucher,
} from "./types";

/**
 * In-memory data store. It stands in for a real database in v1, so data
 * resets whenever the server restarts.
 */
export type Store = {
  restaurants: Map<string, Restaurant>;
  bills: Map<string, Bill>;
  orders: Order[];
  payments: Payment[];
  reviews: Review[];
  nextOrderNumber: number;
  customers: Customer[];
  vouchers: Voucher[];
  messages: OutboxMessage[];
  serviceRequests: ServiceRequest[];
  /** People who joined the rewards programme at a table during the current visit. */
  tablePeople: Map<string, TablePerson[]>;
  /** Set once the sample customers have been generated (see lib/retention.ts). */
  customersSeeded: boolean;
};

export class StoreError extends Error {
  constructor(
    message: string,
    public status: number = 400,
  ) {
    super(message);
  }
}

const globalForStore = globalThis as unknown as { __menuStore?: Store };

export const roundMoney = (value: number): number => Math.round(value * 100) / 100;

export const newId = (prefix: string): string => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;

export const billKey = (slug: string, table: number): string => `${slug}:${table}`;

const orderTotal = (lines: OrderLine[]): number =>
  roundMoney(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0));

/** Small deterministic random generator so the sample history is the same on every start. */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** How often each dish shows up in the generated history (higher = sells more). */
const salesWeights: Record<string, number> = {
  hummus: 9,
  tabbouleh: 8,
  fattoush: 6,
  moutabal: 4,
  kibbeh: 7,
  "batata-harra": 6,
  sambousek: 3,
  zaatar: 8,
  "cheese-manousheh": 5,
  "lahm-baajine": 1,
  "mixed-grill": 6,
  "shish-taouk": 7,
  kafta: 4,
  "shawarma-chicken": 9,
  falafel: 5,
  knefeh: 5,
  mouhalabieh: 2,
  lemonade: 8,
  jallab: 3,
  ayran: 1,
  coffee: 6,
};

const reviewComments = [
  "Best hummus in Mar Mikhael!",
  "خدمة سريعة ودفع سهل",
  "Loved paying from my phone, no waiting for the bill.",
  "المشاوي طيبة كتير",
  "Shawarma was a bit dry today.",
  "Great knefeh, will come back.",
  "Music was too loud but food was great.",
];

/** Generates 30 days of served orders, payments and reviews for demo analytics. */
function seedHistory(store: Store, restaurant: Restaurant): void {
  const random = createRandom(2026);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
  const weighted = Object.entries(salesWeights).flatMap(([itemId, weight]) => Array(weight).fill(itemId) as string[]);
  const methods: PaymentMethod[] = ["card", "card", "card", "apple_pay", "apple_pay", "google_pay", "wallet"];
  const splitModes: SplitMode[] = ["full", "full", "full", "equal", "equal", "items", "custom"];
  const now = new Date();

  for (let daysAgo = 30; daysAgo >= 0; daysAgo--) {
    const day = new Date(now);
    day.setDate(day.getDate() - daysAgo);
    const weekend = day.getDay() === 5 || day.getDay() === 6 || day.getDay() === 0;
    const orderCount = Math.round((weekend ? 34 : 22) + random() * 12);

    for (let index = 0; index < orderCount; index++) {
      const createdAt = new Date(day);
      // Lunch and dinner peaks.
      const hour = random() < 0.4 ? 12 + Math.floor(random() * 3) : 19 + Math.floor(random() * 4);
      createdAt.setHours(hour, Math.floor(random() * 60), 0, 0);
      if (createdAt.getTime() > now.getTime() - 60 * 60 * 1000) {
        continue;
      }

      const lines = new Map<string, OrderLine>();
      const lineCount = 2 + Math.floor(random() * 4);
      for (let lineIndex = 0; lineIndex < lineCount; lineIndex++) {
        const itemId = pick(weighted);
        const item = restaurant.items.find((candidate) => candidate.id === itemId)!;
        const existing = lines.get(item.id);
        if (existing) {
          existing.quantity += 1;
        } else {
          lines.set(item.id, {
            itemId: item.id,
            name: item.name,
            modifiers: [],
            unitPrice: item.price,
            quantity: 1 + (random() < 0.25 ? 1 : 0),
          });
        }
      }

      const table = 1 + Math.floor(random() * restaurant.tableCount);
      const orderLines = [...lines.values()];
      const total = orderTotal(orderLines);
      store.orders.push({
        id: newId("ord"),
        number: store.nextOrderNumber++,
        table,
        status: "served",
        lines: orderLines,
        total,
        createdAt: createdAt.toISOString(),
        updatedAt: createdAt.toISOString(),
      });

      const paidAt = new Date(createdAt.getTime() + (40 + random() * 40) * 60 * 1000);
      const tipRate = pick([0, 0, 0.05, 0.1, 0.1, 0.15]);
      store.payments.push({
        id: newId("pay"),
        table,
        amount: total,
        tip: roundMoney(total * tipRate),
        total: roundMoney(total * (1 + tipRate)),
        method: pick(methods),
        splitMode: pick(splitModes),
        createdAt: (paidAt > now ? now : paidAt).toISOString(),
      });

      if (random() < 0.18) {
        const rating = random() < 0.12 ? 3 : random() < 0.35 ? 4 : 5;
        store.reviews.push({
          id: newId("rev"),
          table,
          rating,
          comment: random() < 0.5 ? pick(reviewComments) : undefined,
          createdAt: paidAt.toISOString(),
        });
      }
    }
  }

  store.payments.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  store.reviews.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

function seedStore(): Store {
  const restaurant = createDemoRestaurant();
  const store: Store = {
    restaurants: new Map([[restaurant.slug, restaurant]]),
    bills: new Map(),
    orders: [],
    payments: [],
    reviews: [],
    nextOrderNumber: 1,
    customers: [],
    vouchers: [],
    messages: [],
    serviceRequests: [],
    tablePeople: new Map(),
    customersSeeded: false,
  };

  seedHistory(store, restaurant);

  const openTables: Array<{ table: number; guests: number; status: OrderStatus; order: Array<[string, number]> }> = [
    {
      table: 3,
      guests: 2,
      status: "served",
      order: [
        ["hummus", 1],
        ["tabbouleh", 1],
        ["kibbeh", 2],
        ["mixed-grill", 1],
        ["lemonade", 3],
      ],
    },
    {
      table: 5,
      guests: 2,
      status: "new",
      order: [
        ["zaatar", 2],
        ["cheese-manousheh", 1],
        ["coffee", 2],
      ],
    },
    {
      table: 8,
      guests: 4,
      status: "preparing",
      order: [
        ["fattoush", 1],
        ["batata-harra", 1],
        ["shish-taouk", 2],
        ["kafta", 1],
        ["knefeh", 2],
        ["jallab", 4],
      ],
    },
  ];

  for (const { table, guests, status, order } of openTables) {
    const bill = createBill(table, guests);
    store.bills.set(billKey(restaurant.slug, table), bill);
    const created = createOrder(
      store,
      restaurant,
      bill,
      order.map(([itemId, quantity]) => ({
        itemId,
        quantity,
        optionIds: defaultOptionIds(restaurant.items.find((item) => item.id === itemId)!),
      })),
    );
    created.status = status;
  }

  return store;
}

function createBill(table: number, guests = 1): Bill {
  return {
    id: newId("bill"),
    table,
    status: "open",
    guests,
    lines: [],
    discounts: [],
    payments: [],
    openedAt: new Date().toISOString(),
  };
}

export function getStore(): Store {
  globalForStore.__menuStore ??= seedStore();
  return globalForStore.__menuStore;
}

export function getRestaurant(slug: string): Restaurant {
  const restaurant = getStore().restaurants.get(slug);
  if (!restaurant) {
    throw new StoreError("Restaurant not found", 404);
  }
  return restaurant;
}

export function assertTable(restaurant: Restaurant, table: number): void {
  if (!Number.isInteger(table) || table < 1 || table > restaurant.tableCount) {
    throw new StoreError("Table not found", 404);
  }
}

/** Works out each reward discount against the dishes currently on the bill. */
function priceDiscounts(bill: Bill, subtotal: number): BillDiscount[] {
  const freeDish = (discount: BillDiscount): number => {
    // A free dish that was cancelled no longer discounts anything.
    const line = bill.lines.find((candidate) => candidate.id === discount.lineId);
    return line ? Math.min(discount.amount ?? 0, line.unitPrice) : 0;
  };
  const freeTotal = bill.discounts.reduce((sum, discount) => sum + (discount.percent === undefined ? freeDish(discount) : 0), 0);
  return bill.discounts.map((discount) =>
    discount.percent !== undefined
      ? // Percentages apply to what is left after free dishes.
        { ...discount, amount: roundMoney(((subtotal - freeTotal) * discount.percent) / 100) }
      : { ...discount, amount: freeDish(discount) },
  );
}

export function summarizeBill(bill: Bill): BillView {
  const subtotal = roundMoney(bill.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0));
  const discounts = priceDiscounts(bill, subtotal);
  const discount = roundMoney(Math.min(discounts.reduce((sum, entry) => sum + (entry.amount ?? 0), 0), subtotal));
  const total = roundMoney(subtotal - discount);
  const paid = roundMoney(bill.payments.reduce((sum, payment) => sum + payment.amount, 0));
  const tips = roundMoney(bill.payments.reduce((sum, payment) => sum + payment.tip, 0));
  return {
    ...bill,
    discounts,
    summary: { subtotal, discount, total, paid, tips, remaining: roundMoney(Math.max(total - paid, 0)) },
  };
}

export function getBill(slug: string, table: number): BillView | null {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const bill = getStore().bills.get(billKey(slug, table));
  return bill ? summarizeBill(bill) : null;
}

export type OrderLineInput = {
  itemId: string;
  quantity: number;
  optionIds?: string[];
  note?: string;
};

/** Validates the requested lines, records them as a kitchen order and adds them to the bill. */
function createOrder(store: Store, restaurant: Restaurant, bill: Bill, lines: OrderLineInput[]): Order {
  const now = new Date().toISOString();
  const orderLines: OrderLine[] = lines.map((input) => {
    const item = restaurant.items.find((candidate) => candidate.id === input.itemId);
    if (!item) {
      throw new StoreError(`Unknown item ${input.itemId}`);
    }
    if (!item.available) {
      throw new StoreError(`${item.name.en} is not available right now`);
    }
    if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 50) {
      throw new StoreError("Invalid quantity");
    }

    const options = (item.modifierGroups ?? []).flatMap((group) => {
      const chosen = group.options.filter((option) => input.optionIds?.includes(option.id));
      if (group.required && chosen.length === 0) {
        throw new StoreError(`Choose ${group.name.en} for ${item.name.en}`);
      }
      if (!group.multiple && chosen.length > 1) {
        throw new StoreError(`Choose one ${group.name.en} for ${item.name.en}`);
      }
      return chosen;
    });

    return {
      itemId: item.id,
      name: item.name,
      modifiers: options.map((option) => option.name),
      unitPrice: roundMoney(item.price + options.reduce((sum, option) => sum + option.priceDelta, 0)),
      quantity: input.quantity,
      note: input.note?.slice(0, 200) || undefined,
    };
  });

  const order: Order = {
    id: newId("ord"),
    number: store.nextOrderNumber++,
    table: bill.table,
    status: "new",
    lines: orderLines,
    total: orderTotal(orderLines),
    createdAt: now,
    updatedAt: now,
  };
  store.orders.push(order);

  bill.lines.push(
    ...orderLines.map<BillLine>((line) => ({
      ...line,
      id: newId("line"),
      orderId: order.id,
      paidQuantity: 0,
      orderedAt: now,
    })),
  );
  return order;
}

/** Sends ordered items to the kitchen and adds them to the table's open bill, opening one when needed. */
export function addOrder(slug: string, table: number, lines: OrderLineInput[]): { bill: BillView; order: Order } {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  if (lines.length === 0) {
    throw new StoreError("The order is empty");
  }

  const store = getStore();
  const key = billKey(slug, table);
  let bill = store.bills.get(key);
  if (!bill || bill.status === "paid") {
    bill = createBill(table);
    store.bills.set(key, bill);
  }

  const order = createOrder(store, restaurant, bill, lines);
  return { bill: summarizeBill(bill), order };
}

/** Orders placed on the table's current bill, newest first. */
export function getTableOrders(slug: string, table: number): Order[] {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const bill = getStore().bills.get(billKey(slug, table));
  if (!bill) {
    return [];
  }
  const orderIds = new Set(bill.lines.map((line) => line.orderId));
  return getStore()
    .orders.filter((order) => orderIds.has(order.id) || (order.table === table && order.createdAt >= bill.openedAt))
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  new: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["served"],
  served: [],
  cancelled: [],
};

/** Moves a kitchen order to its next status. Cancelling removes its unpaid items from the bill. */
export function updateOrderStatus(slug: string, orderId: string, status: OrderStatus): Order {
  getRestaurant(slug);
  const store = getStore();
  const order = store.orders.find((candidate) => candidate.id === orderId);
  if (!order) {
    throw new StoreError("Order not found", 404);
  }
  if (!nextStatuses[order.status].includes(status)) {
    throw new StoreError(`An order that is ${order.status} cannot become ${status}`);
  }

  if (status === "cancelled") {
    const bill = store.bills.get(billKey(slug, order.table));
    if (bill) {
      if (bill.lines.some((line) => line.orderId === order.id && line.paidQuantity > 0)) {
        throw new StoreError("Part of this order is already paid");
      }
      bill.lines = bill.lines.filter((line) => line.orderId !== order.id);
    }
  }

  order.status = status;
  order.updatedAt = new Date().toISOString();
  return order;
}

export type PaymentInput = {
  splitMode: SplitMode;
  method: PaymentMethod;
  tip: number;
  /** Used by "equal" and "custom" splits. */
  amount?: number;
  /** Used by the "items" split. */
  lines?: Array<{ lineId: string; quantity: number }>;
};

const paymentMethods: PaymentMethod[] = ["card", "apple_pay", "google_pay", "wallet"];

/** Records a (simulated) payment against the table's open bill. */
export function payBill(slug: string, table: number, input: PaymentInput): { bill: BillView; payment: Payment } {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const bill = getStore().bills.get(billKey(slug, table));
  if (!bill || bill.status !== "open") {
    throw new StoreError("There is no open bill for this table", 404);
  }
  if (!paymentMethods.includes(input.method)) {
    throw new StoreError("Unsupported payment method");
  }

  const { remaining } = summarizeBill(bill).summary;
  if (remaining <= 0) {
    throw new StoreError("This bill is already paid");
  }

  let amount: number;
  if (input.splitMode === "full") {
    amount = remaining;
  } else if (input.splitMode === "items") {
    if (!input.lines?.length) {
      throw new StoreError("Select at least one item");
    }
    amount = input.lines.reduce((sum, selection) => {
      const line = bill.lines.find((candidate) => candidate.id === selection.lineId);
      if (!line) {
        throw new StoreError("Unknown bill item");
      }
      const unpaid = line.quantity - line.paidQuantity;
      if (!Number.isInteger(selection.quantity) || selection.quantity < 1 || selection.quantity > unpaid) {
        throw new StoreError(`${line.name.en} is already paid`);
      }
      return sum + line.unitPrice * selection.quantity;
    }, 0);
    amount = Math.min(roundMoney(amount), remaining);
  } else if (input.splitMode === "equal" || input.splitMode === "custom") {
    amount = roundMoney(Number(input.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new StoreError("Enter an amount to pay");
    }
    if (amount > remaining) {
      throw new StoreError("The amount is more than what is left on the bill");
    }
  } else {
    throw new StoreError("Unsupported split mode");
  }

  const tip = roundMoney(Number(input.tip) || 0);
  if (tip < 0 || tip > amount) {
    throw new StoreError("Invalid tip");
  }

  if (input.splitMode === "items") {
    for (const selection of input.lines!) {
      bill.lines.find((line) => line.id === selection.lineId)!.paidQuantity += selection.quantity;
    }
  }

  const payment: Payment = {
    id: newId("pay"),
    table,
    amount,
    tip,
    total: roundMoney(amount + tip),
    method: input.method,
    splitMode: input.splitMode,
    lines: input.splitMode === "items" ? input.lines : undefined,
    createdAt: new Date().toISOString(),
  };
  bill.payments.push(payment);
  getStore().payments.unshift(payment);

  const view = summarizeBill(bill);
  if (view.summary.remaining <= 0) {
    bill.status = "paid";
    bill.closedAt = payment.createdAt;
    for (const line of bill.lines) {
      line.paidQuantity = line.quantity;
    }
  }

  return { bill: summarizeBill(bill), payment };
}

/** Clears a table so the next guests start with an empty bill. Its orders stay in the history. */
export function clearTable(slug: string, table: number): void {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  getStore().bills.delete(billKey(slug, table));
  getStore().tablePeople.delete(billKey(slug, table));
}

export function addReview(slug: string, table: number, rating: number, comment?: string): Review {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new StoreError("Rating must be between 1 and 5");
  }
  const review: Review = {
    id: newId("rev"),
    table,
    rating,
    comment: comment?.trim().slice(0, 500) || undefined,
    createdAt: new Date().toISOString(),
  };
  getStore().reviews.unshift(review);
  return review;
}

export function updateMenuItem(
  slug: string,
  itemId: string,
  changes: { available?: boolean; price?: number },
): Restaurant {
  const restaurant = getRestaurant(slug);
  const item = restaurant.items.find((candidate) => candidate.id === itemId);
  if (!item) {
    throw new StoreError("Item not found", 404);
  }
  if (changes.available !== undefined) {
    item.available = Boolean(changes.available);
  }
  if (changes.price !== undefined) {
    const price = roundMoney(Number(changes.price));
    if (!Number.isFinite(price) || price <= 0) {
      throw new StoreError("Price must be more than 0");
    }
    item.price = price;
  }
  return restaurant;
}

/** Sets or removes a dish's photo or 3D scan. Removing the GLB also removes the USDZ that goes with it. */
export function setItemMedia(slug: string, itemId: string, kind: "photo" | "glb" | "usdz", url: string | undefined): MenuItem {
  const restaurant = getRestaurant(slug);
  const item = restaurant.items.find((candidate) => candidate.id === itemId);
  if (!item) {
    throw new StoreError("Item not found", 404);
  }
  if (kind === "photo") {
    item.photo = url ? { url } : undefined;
  } else if (kind === "glb") {
    item.model3d = url ? { ...item.model3d, glb: url } : undefined;
  } else {
    if (url && !item.model3d) {
      throw new StoreError("Upload the GLB model first");
    }
    if (item.model3d) {
      item.model3d = { ...item.model3d, usdz: url };
    }
  }
  return item;
}

/** Everything the analytics and the owner assistant read: orders, payments and reviews. */
export function getHistory(slug: string): { restaurant: Restaurant; orders: Order[]; payments: Payment[]; reviews: Review[] } {
  const restaurant = getRestaurant(slug);
  const store = getStore();
  return { restaurant, orders: store.orders, payments: store.payments, reviews: store.reviews };
}

/** Units sold and revenue per dish for orders placed since `since`, best sellers first. */
export function summarizeItemSales(orders: Order[], restaurant: Restaurant, since: Date): ItemSales[] {
  const totals = new Map<string, ItemSales>();
  for (const order of orders) {
    if (order.status === "cancelled" || new Date(order.createdAt) < since) {
      continue;
    }
    for (const line of order.lines) {
      const item = restaurant.items.find((candidate) => candidate.id === line.itemId);
      const entry = totals.get(line.itemId) ?? {
        itemId: line.itemId,
        name: line.name,
        emoji: item?.emoji ?? "🍽️",
        quantity: 0,
        revenue: 0,
      };
      entry.quantity += line.quantity;
      entry.revenue = roundMoney(entry.revenue + line.unitPrice * line.quantity);
      totals.set(line.itemId, entry);
    }
  }
  return [...totals.values()].sort((first, second) => second.quantity - first.quantity || second.revenue - first.revenue);
}

export function getDashboard(slug: string): DashboardData {
  const restaurant = getRestaurant(slug);
  const store = getStore();
  const tables = Array.from({ length: restaurant.tableCount }, (_, index) => ({
    table: index + 1,
    bill: getBill(slug, index + 1),
  }));

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const today = store.payments.filter((payment) => new Date(payment.createdAt) >= startOfDay);
  const ratings = store.reviews.map((review) => review.rating);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();

  return {
    restaurant,
    tables,
    orders: store.orders
      .filter(
        (order) =>
          order.status === "new" ||
          order.status === "preparing" ||
          order.status === "ready" ||
          ((order.status === "served" || order.status === "cancelled") && order.updatedAt >= hourAgo),
      )
      .sort((first, second) => first.createdAt.localeCompare(second.createdAt)),
    topItemsToday: summarizeItemSales(store.orders, restaurant, startOfDay).slice(0, 5),
    serviceRequests: store.serviceRequests.filter(
      (request) =>
        request.status === "open" || (request.doneAt ?? "") >= new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    ),
    payments: store.payments.slice(0, 50),
    reviews: store.reviews.slice(0, 50),
    stats: {
      salesToday: roundMoney(today.reduce((sum, payment) => sum + payment.amount, 0)),
      tipsToday: roundMoney(today.reduce((sum, payment) => sum + payment.tip, 0)),
      paymentsToday: today.length,
      averageRating: ratings.length
        ? Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10
        : null,
      pendingMessages: store.messages.filter((message) => message.status === "pending").length,
      openTables: tables.filter((entry) => entry.bill?.status === "open").length,
      outstanding: roundMoney(
        tables.reduce((sum, entry) => sum + (entry.bill?.status === "open" ? entry.bill.summary.remaining : 0), 0),
      ),
    },
  };
}
