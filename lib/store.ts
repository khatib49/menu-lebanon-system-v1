import { createDemoRestaurant } from "./seed";
import type {
  Bill,
  BillLine,
  BillView,
  DashboardData,
  Payment,
  PaymentMethod,
  Restaurant,
  Review,
  SplitMode,
} from "./types";

/**
 * In-memory data store. It stands in for a real database in v1, so data
 * resets whenever the server restarts.
 */
type Store = {
  restaurants: Map<string, Restaurant>;
  bills: Map<string, Bill>;
  payments: Payment[];
  reviews: Review[];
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

const newId = (prefix: string): string => `${prefix}_${crypto.randomUUID().slice(0, 8)}`;

const billKey = (slug: string, table: number): string => `${slug}:${table}`;

function seedStore(): Store {
  const restaurant = createDemoRestaurant();
  const store: Store = {
    restaurants: new Map([[restaurant.slug, restaurant]]),
    bills: new Map(),
    payments: [],
    reviews: [],
  };

  const demoOrders: Record<number, Array<[string, number]>> = {
    3: [
      ["hummus", 1],
      ["tabbouleh", 1],
      ["kibbeh", 2],
      ["mixed-grill", 1],
      ["lemonade", 3],
    ],
    5: [
      ["zaatar", 2],
      ["cheese-manousheh", 1],
      ["coffee", 2],
    ],
    8: [
      ["fattoush", 1],
      ["batata-harra", 1],
      ["shish-taouk", 2],
      ["kafta", 1],
      ["knefeh", 2],
      ["jallab", 4],
    ],
  };

  for (const [table, order] of Object.entries(demoOrders)) {
    const bill = createBill(Number(table), Number(table) === 8 ? 4 : 2);
    for (const [itemId, quantity] of order) {
      const item = restaurant.items.find((candidate) => candidate.id === itemId)!;
      bill.lines.push({
        id: newId("line"),
        itemId,
        name: item.name,
        modifiers: [],
        unitPrice: item.price,
        quantity,
        paidQuantity: 0,
        orderedAt: new Date().toISOString(),
      });
    }
    store.bills.set(billKey(restaurant.slug, Number(table)), bill);
  }

  store.reviews.push(
    { id: newId("rev"), table: 2, rating: 5, comment: "Best hummus in Mar Mikhael!", createdAt: new Date().toISOString() },
    { id: newId("rev"), table: 6, rating: 4, comment: "خدمة سريعة ودفع سهل", createdAt: new Date().toISOString() },
  );

  return store;
}

function createBill(table: number, guests = 1): Bill {
  return {
    id: newId("bill"),
    table,
    status: "open",
    guests,
    lines: [],
    payments: [],
    openedAt: new Date().toISOString(),
  };
}

function getStore(): Store {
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

function assertTable(restaurant: Restaurant, table: number): void {
  if (!Number.isInteger(table) || table < 1 || table > restaurant.tableCount) {
    throw new StoreError("Table not found", 404);
  }
}

export function summarizeBill(bill: Bill): BillView {
  const total = roundMoney(bill.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0));
  const paid = roundMoney(bill.payments.reduce((sum, payment) => sum + payment.amount, 0));
  const tips = roundMoney(bill.payments.reduce((sum, payment) => sum + payment.tip, 0));
  return {
    ...bill,
    summary: { total, paid, tips, remaining: roundMoney(Math.max(total - paid, 0)) },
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

/** Adds ordered items to the table's open bill, opening one when needed. */
export function addOrder(slug: string, table: number, lines: OrderLineInput[]): BillView {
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

  const now = new Date().toISOString();
  const newLines: BillLine[] = lines.map((input) => {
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
      id: newId("line"),
      itemId: item.id,
      name: item.name,
      modifiers: options.map((option) => option.name),
      unitPrice: roundMoney(item.price + options.reduce((sum, option) => sum + option.priceDelta, 0)),
      quantity: input.quantity,
      paidQuantity: 0,
      note: input.note?.slice(0, 200) || undefined,
      orderedAt: now,
    };
  });

  bill.lines.push(...newLines);
  return summarizeBill(bill);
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

/** Clears a table so the next guests start with an empty bill. */
export function clearTable(slug: string, table: number): void {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  getStore().bills.delete(billKey(slug, table));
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

  return {
    restaurant,
    tables,
    payments: store.payments.slice(0, 50),
    reviews: store.reviews.slice(0, 50),
    stats: {
      salesToday: roundMoney(today.reduce((sum, payment) => sum + payment.amount, 0)),
      tipsToday: roundMoney(today.reduce((sum, payment) => sum + payment.tip, 0)),
      paymentsToday: today.length,
      averageRating: ratings.length
        ? Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10
        : null,
      openTables: tables.filter((entry) => entry.bill?.status === "open").length,
      outstanding: roundMoney(
        tables.reduce((sum, entry) => sum + (entry.bill?.status === "open" ? entry.bill.summary.remaining : 0), 0),
      ),
    },
  };
}
