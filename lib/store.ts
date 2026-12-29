import { addDaysTo, beirutDate, startOfBeirutDay, weekdayOf } from "./beirut";
import { defaultOptionIds, unitPriceFor } from "./menu";
import { applyPromotions } from "./promotions";
import { demoStore, isDemoCopy } from "./demo";
import { demoOwnerPassword, hashPassword } from "./password";
import { accessFor, addDaysIso, addPeriod, createDefaultPlans } from "./platform";
import { createDemoRestaurant, createSampleEntities } from "./seed";
import { touch } from "./touch";
import { isUnconfirmed, UNCONFIRMED_HOURS, whatsappCode, whatsappOrdering } from "./whatsapp-order";
import { createSoubrasRestaurant, soubrasReviewComments, soubrasSalesWeights } from "./seed-soubras";
import type {
  Bill,
  BillDiscount,
  BillLine,
  BillView,
  DashboardData,
  ItemSales,
  MenuImport,
  MenuItem,
  Order,
  OrderLine,
  OrderStatus,
  Payment,
  PaymentMethod,
  PendingPayment,
  CashDetails,
  DishViews,
  Restaurant,
  AbStats,
  GiftCard,
  PrescriptionRequest,
  Promotion,
  Reservation,
  Staff,
  StockAlert,
  TableCartLine,
  VenueEvent,
  Customer,
  OutboxMessage,
  EntityAccount,
  FeatureKey,
  Plan,
  PublicEntity,
  Review,
  ServiceRequest,
  SplitMode,
  TablePerson,
  Voucher,
  WhishToConfirm,
  WifiGuest,
  WifiSettings,
} from "./types";

/**
 * One business's data: its menu (`entity`), account and everything that happens there.
 * Each business has its own, so one owner never sees another's orders, payments or customers.
 */
export type Store = {
  entity: Restaurant;
  account: EntityAccount;
  /** Owner sign-in (see lib/auth.ts). */
  login: { email: string; passwordHash: string };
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
  staff: Staff[];
  promotions: Promotion[];
  events: VenueEvent[];
  reservations: Reservation[];
  prescriptions: PrescriptionRequest[];
  stockAlerts: StockAlert[];
  giftCards: GiftCard[];
  /** Views and orders of each dish's photo A and photo B. */
  abStats: Map<string, AbStats>;
  /** The shared cart of each table, filled from several phones. */
  tableCarts: Map<string, TableCartLine[]>;
  /** Stamps of each rewards member, and the payments already stamped. */
  stampCards: Map<string, { stamps: number; earned: number }>;
  stampedPayments: Set<string>;
  /** Times a happy guest was invited to post a Google review. */
  googleInvites: number;
  /** The menu being imported, and when recent imports started (see lib/menu-import.ts). Missing until the first one. */
  menuImport?: { current?: MenuImport; startedAt: string[] };
  /** How often guests opened each dish (see lib/dish-views.ts). Missing until the first one is saved. */
  dishViews?: DishViews;
  /** Guest Wi-Fi and the numbers left for it (see lib/wifi.ts). Missing until the owner saves it. Never sent with `entity`. */
  wifi?: { settings: WifiSettings; guests: WifiGuest[] };
};

export class StoreError extends Error {
  constructor(
    message: string,
    public status: number = 400,
  ) {
    super(message);
  }
}

/**
 * Platform data: every business and the subscription plans. The app works on it in memory; with DATABASE_URL set,
 * lib/persistence.ts loads it from Postgres on start and saves each change, so it survives restarts and deploys.
 * Without DATABASE_URL it starts from the demo data on every start, as before.
 */
export type Platform = {
  venues: VenueMap;
  plans: Plan[];
};

const globalForStore = globalThis as unknown as { __tawlaPlatform?: Platform };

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

/** Generates served orders, payments and reviews of the last `days` days for demo analytics. */
export function seedHistory(
  store: Store,
  restaurant: Restaurant,
  weights: Record<string, number> = salesWeights,
  comments: string[] = reviewComments,
  days = 30,
): void {
  const random = createRandom(2026);
  const pick = <T,>(list: T[]): T => list[Math.floor(random() * list.length)];
  const weighted = Object.entries(weights).flatMap(([itemId, weight]) => Array(weight).fill(itemId) as string[]);
  const methods: PaymentMethod[] = ["card", "card", "card", "apple_pay", "apple_pay", "google_pay", "wallet"];
  const splitModes: SplitMode[] = ["full", "full", "full", "equal", "equal", "items", "custom"];
  const now = new Date();

  for (let daysAgo = days; daysAgo >= 0; daysAgo--) {
    const day = addDaysTo(beirutDate(now), -daysAgo);
    const weekend = [5, 6, 0].includes(weekdayOf(day));
    const orderCount = Math.round((weekend ? 34 : 22) + random() * 12);

    for (let index = 0; index < orderCount; index++) {
      // Lunch and dinner peaks, in Beirut.
      const hour = random() < 0.4 ? 12 + Math.floor(random() * 3) : 19 + Math.floor(random() * 4);
      const createdAt = new Date(startOfBeirutDay(day).getTime() + (hour * 60 + Math.floor(random() * 60)) * 60 * 1000);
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
          comment: random() < 0.5 ? pick(comments) : undefined,
          createdAt: paidAt.toISOString(),
        });
      }
    }
  }

  store.payments.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  store.reviews.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}

/** Empty data for a new business. */
export function createVenue(entity: Restaurant, account: EntityAccount, login: Store["login"]): Store {
  return {
    entity,
    account,
    login,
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
    staff: [],
    promotions: [],
    events: [],
    reservations: [],
    prescriptions: [],
    stockAlerts: [],
    giftCards: [],
    abStats: new Map(),
    tableCarts: new Map(),
    stampCards: new Map(),
    stampedPayments: new Set(),
    googleInvites: 0,
  };
}

function seedStore(): Store {
  const restaurant = createDemoRestaurant();
  const now = new Date();
  const store = createVenue(
    restaurant,
    {
      owner: { name: "Rami Haddad", email: "owner@beitbeirut.demo", phone: "+96170000001" },
      referralCode: "BEIRUT",
      subscription: {
        planId: "premium",
        cycle: "yearly",
        status: "active",
        startedAt: addDaysIso(now, -120),
        currentPeriodEnd: addPeriod(new Date(addDaysIso(now, -120)), "yearly").toISOString(),
        payments: [
          {
            id: newId("sub"),
            amount: 990,
            cycle: "yearly",
            periodStart: addDaysIso(now, -120),
            periodEnd: addPeriod(new Date(addDaysIso(now, -120)), "yearly").toISOString(),
            paidAt: addDaysIso(now, -120),
          },
        ],
      },
    },
    { email: "owner@beitbeirut.demo", passwordHash: hashPassword(demoOwnerPassword()) },
  );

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

/** Soubra's (Saida) demo: their real menu with a month of sample sales and a few open tables. */
function seedSoubras(): Store {
  const restaurant = createSoubrasRestaurant();
  const now = new Date();
  const startedAt = addDaysIso(now, -14);
  const store = createVenue(
    restaurant,
    {
      owner: { name: "Soubra's", email: "owner@soubras.demo" },
      referralCode: "SOUBRA",
      subscription: { planId: "premium", cycle: "monthly", status: "trial", startedAt, trialEndsAt: addDaysIso(new Date(startedAt), 30), payments: [] },
    },
    { email: "owner@soubras.demo", passwordHash: hashPassword(demoOwnerPassword()) },
  );

  seedHistory(store, restaurant, soubrasSalesWeights, soubrasReviewComments);

  const openTables: Array<{ table: number; guests: number; status: OrderStatus; order: Array<[string, number]> }> = [
    { table: 2, guests: 2, status: "served", order: [["big-soubras-beef", 1], ["honey-bunny", 1], ["legendary-cheesy-fries", 1], ["soft-drinks", 2]] },
    { table: 4, guests: 3, status: "new", order: [["chicken-shawarma", 3], ["fries-box", 2], ["iced-tea", 3]] },
    { table: 7, guests: 4, status: "preparing", order: [["soubras-duo", 1], ["franchise", 1], ["tawouk-platter", 1], ["wings", 1], ["soft-drinks", 4]] },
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

export function createBill(table: number, guests = 1): Bill {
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

/**
 * The businesses, keyed by slug. Handing out a business marks it as touched, so lib/persistence.ts knows which
 * ones to check for changes and save; adding or removing one is noticed the same way.
 *
 * A visitor's copy of the demo (lib/demo.ts) is found by its name like any business, but is never in this list: it is
 * not saved, and going through the businesses doesn't meet it.
 */
export class VenueMap extends Map<string, Store> {
  override get(slug: string): Store | undefined {
    const store = super.get(slug);
    if (store) {
      touch(slug);
      return store;
    }
    return demoStore(slug);
  }

  override has(slug: string): boolean {
    return super.has(slug) || isDemoCopy(slug);
  }

  override set(slug: string, store: Store): this {
    touch(slug);
    return super.set(slug, store);
  }

  override delete(slug: string): boolean {
    touch(slug);
    return super.delete(slug);
  }
}

/** The demo businesses every fresh start (or demo reset) begins with: Beit Beirut, Soubra's and the samples. */
export function createDemoVenues(now = new Date()): Store[] {
  const venues = [seedStore(), seedSoubras()];
  for (const sample of createSampleEntities(now)) {
    venues.push(createVenue(sample.entity, sample.account, { email: sample.account.owner.email, passwordHash: hashPassword(demoOwnerPassword()) }));
  }
  return venues;
}

export function createSeedPlatform(): Platform {
  const venues = new VenueMap();
  for (const venue of createDemoVenues()) {
    venues.set(venue.entity.slug, venue);
  }
  return { venues, plans: createDefaultPlans() };
}

/** Used by lib/persistence.ts once it has loaded the saved data. */
export function setPlatform(platform: Platform): void {
  globalForStore.__tawlaPlatform = platform;
}

export function getPlatform(): Platform {
  if (!globalForStore.__tawlaPlatform) {
    if (process.env.DATABASE_URL) {
      // With a database the data is loaded on start (instrumentation.ts); never fall back to fresh demo data.
      throw new StoreError("Tawla is starting up. Try again in a moment.", 503);
    }
    globalForStore.__tawlaPlatform = createSeedPlatform();
  }
  return globalForStore.__tawlaPlatform;
}

/** One business's data. */
export function getStore(slug: string): Store {
  const store = getPlatform().venues.get(slug);
  if (!store) {
    throw new StoreError("Business not found", 404);
  }
  return store;
}

export function getRestaurant(slug: string): Restaurant {
  return getStore(slug).entity;
}

export function getAccess(slug: string, now = new Date()) {
  const store = getStore(slug);
  const access = accessFor(store.entity, store.account.subscription, getPlatform().plans, now);
  // Anyone can open a demo copy, so it never spends on the AI.
  return isDemoCopy(slug) ? { ...access, features: access.features.filter((feature) => !feature.startsWith("ai_")) } : access;
}

/**
 * The business as guests see it: its access, and only what its plan allows
 * (no 3D models without the 3D feature, the default look without custom branding).
 */
export function publicEntity(slug: string): PublicEntity {
  const entity = pricedEntity(slug);
  const access = getAccess(slug);
  const features = new Set(access.features);
  return {
    ...entity,
    tableCount: Math.min(entity.tableCount, access.maxTables),
    brand: features.has("custom_branding") ? entity.brand : { ...defaultLook, logo: entity.brand.logo },
    items: features.has("menu_3d") ? entity.items : entity.items.map((item) => ({ ...item, model3d: undefined })),
    access,
  };
}

/** The menu with running promotions applied to the prices (what guests see and pay). */
export function pricedEntity(slug: string, now = new Date()): Restaurant {
  const store = getStore(slug);
  return getAccess(slug, now).features.includes("promotions") ? applyPromotions(store.entity, store.promotions, now) : store.entity;
}

const defaultLook = { primary: "#1f6f4a", accent: "#d9a441", surface: "#faf6ef", font: "modern" as const };

/** Stops the request when the business's plan does not include a feature, or its subscription has ended. */
export function requireFeature(slug: string, feature: FeatureKey): void {
  const access = getAccess(slug);
  if (access.status === "suspended") {
    throw new StoreError("This business is not available right now", 403);
  }
  if (!access.features.includes(feature)) {
    throw new StoreError(
      access.status === "expired" ? "The subscription has ended. Renew it to use this again." : "This feature is not included in the current plan",
      403,
    );
  }
}

export function assertTable(restaurant: Restaurant, table: number): void {
  const store = getPlatform().venues.get(restaurant.slug);
  const maxTables = store ? accessFor(store.entity, store.account.subscription, getPlatform().plans).maxTables : restaurant.tableCount;
  if (!Number.isInteger(table) || table < 1 || table > Math.min(restaurant.tableCount, maxTables)) {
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
    discount.kind === "gift"
      ? // Gift cards take a fixed amount off, set when the card was used.
        discount
      : discount.percent !== undefined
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
  const awaiting = roundMoney((bill.pending ?? []).filter((entry) => entry.status === "awaiting").reduce((sum, entry) => sum + entry.amount, 0));
  return {
    ...bill,
    discounts,
    summary: { subtotal, discount, total, paid, tips, remaining: roundMoney(Math.max(total - paid, 0)), awaiting },
  };
}

export function getBill(slug: string, table: number): BillView | null {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const bill = getStore(slug).bills.get(billKey(slug, table));
  return bill ? summarizeBill(bill) : null;
}

export type OrderLineInput = {
  itemId: string;
  quantity: number;
  optionIds?: string[];
  note?: string;
  /** Who at the table ordered it (group ordering). */
  guestId?: string;
  guestName?: string;
};

const DEFAULT_PREP_MINUTES = 10;

/** Minutes until an order is ready: its slowest dish, plus a little for each order already in the kitchen. */
export function estimateMinutes(store: Store, restaurant: Restaurant, lines: OrderLine[]): number {
  const slowest = Math.max(
    ...lines.map((line) => restaurant.items.find((item) => item.id === line.itemId)?.prepMinutes ?? DEFAULT_PREP_MINUTES),
  );
  const queue = store.orders.filter((order) => (order.status === "new" || order.status === "preparing") && !isUnconfirmed(order)).length;
  return Math.round(slowest + Math.min(queue, 10) * 2);
}

/** Validates the requested lines and prices them (with running promotions). */
export function buildOrderLines(restaurant: Restaurant, lines: OrderLineInput[]): OrderLine[] {
  return lines.map((input) => {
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
      unitPrice: unitPriceFor(item, options.map((option) => option.id)),
      quantity: input.quantity,
      note: typeof input.note === "string" ? input.note.slice(0, 200) || undefined : undefined,
    };
  });
}

/** Validates the requested lines, records them as a kitchen order and adds them to the bill. */
export function createOrder(store: Store, restaurant: Restaurant, bill: Bill, lines: OrderLineInput[]): Order {
  const order = recordOrder(store, restaurant, bill.table, lines);
  addToBill(bill, order, lines.map(readLineGuest));
  return order;
}

type LineGuest = { guestId?: string; guestName?: string };

function readLineGuest(line: OrderLineInput): LineGuest {
  return {
    guestId: typeof line.guestId === "string" ? line.guestId.slice(0, 40) : undefined,
    guestName: typeof line.guestName === "string" ? line.guestName.trim().slice(0, 30) || undefined : undefined,
  };
}

/** Validates the requested lines and records them as an order, without touching the bill. */
function recordOrder(store: Store, restaurant: Restaurant, table: number, lines: OrderLineInput[]): Order {
  const now = new Date().toISOString();
  const orderLines = buildOrderLines(restaurant, lines);
  const order: Order = {
    id: newId("ord"),
    number: store.nextOrderNumber++,
    table,
    status: "new",
    lines: orderLines,
    total: orderTotal(orderLines),
    createdAt: now,
    updatedAt: now,
    etaMinutes: estimateMinutes(store, restaurant, orderLines),
  };
  store.orders.push(order);
  return order;
}

/** Adds an order's lines to a bill, each with who ordered it (`guests`, in the order of the lines). */
function addToBill(bill: Bill, order: Order, guests: LineGuest[]): void {
  bill.lines.push(
    ...order.lines.map<BillLine>((line, index) => ({
      ...line,
      ...guests[index],
      id: newId("line"),
      orderId: order.id,
      paidQuantity: 0,
      orderedAt: order.createdAt,
    })),
  );
}

/** The table's open bill, starting a new one when there is none or the last one is paid. */
function openBill(store: Store, slug: string, table: number): Bill {
  const key = billKey(slug, table);
  const current = store.bills.get(key);
  if (current && current.status !== "paid") {
    return current;
  }
  const bill = createBill(table);
  store.bills.set(key, bill);
  return bill;
}

/** Sends ordered items to the kitchen and adds them to the table's open bill, opening one when needed. */
/** Places a table order. A resend with the same `clientId` returns the first order instead of a second one. */
export function addOrder(slug: string, table: number, lines: OrderLineInput[], clientId?: string): { bill: BillView; order: Order } {
  requireFeature(slug, "ordering");
  const restaurant = pricedEntity(slug);
  assertTable(restaurant, table);
  if (!Array.isArray(lines) || lines.length === 0) {
    throw new StoreError("The order is empty");
  }

  const store = getStore(slug);
  const current = store.bills.get(billKey(slug, table));
  const alreadyPlaced = clientId ? store.orders.find((order) => order.clientId === clientId && order.table === table) : undefined;
  if (alreadyPlaced && current) {
    return { bill: summarizeBill(current), order: alreadyPlaced };
  }

  const bill = openBill(store, slug, table);
  const order = createOrder(store, restaurant, bill, lines);
  if (clientId) {
    order.clientId = clientId;
  }
  return { bill: summarizeBill(bill), order };
}

/**
 * Records an order the guest is sending on WhatsApp. It waits on the orders board, off the bill, until the staff
 * accept it (`updateOrderStatus`). Where WhatsApp ordering is off (switched off while the menu was open on a
 * phone), it is placed like any other order.
 */
export function addWhatsappOrder(slug: string, table: number, lines: OrderLineInput[], clientId?: string): { bill: BillView | null; order: Order } {
  if (!whatsappOrdering(getRestaurant(slug).options)) {
    return addOrder(slug, table, lines, clientId);
  }
  requireFeature(slug, "ordering");
  const restaurant = pricedEntity(slug);
  assertTable(restaurant, table);
  const store = getStore(slug);
  const id = clientId ?? crypto.randomUUID();
  let order = store.orders.find((candidate) => candidate.clientId === id && candidate.table === table);
  if (!order) {
    if (!Array.isArray(lines) || lines.length === 0) {
      throw new StoreError("The order is empty");
    }
    order = recordOrder(store, restaurant, table, lines);
    order.clientId = id;
    order.whatsapp = { code: whatsappCode(id), guests: lines.map(readLineGuest) };
  }
  return { bill: getBill(slug, table), order };
}

/** Orders placed on the table's current bill, newest first. */
export function getTableOrders(slug: string, table: number): Order[] {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const bill = getStore(slug).bills.get(billKey(slug, table));
  if (!bill) {
    return [];
  }
  const orderIds = new Set(bill.lines.map((line) => line.orderId));
  return getStore(slug)
    .orders.filter((order) => !isUnconfirmed(order) && (orderIds.has(order.id) || (order.table === table && order.createdAt >= bill.openedAt)))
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
  const store = getStore(slug);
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
  // The staff saw it on WhatsApp and took it on: from here it is an order like any other.
  if (order.whatsapp && isUnconfirmed(order) && status === "preparing") {
    order.whatsapp.confirmedAt = order.updatedAt;
    addToBill(openBill(store, slug, order.table), order, order.whatsapp.guests);
  }
  // A pick-up order is paid when it is collected: in cash at the counter, or by the Whish transfer the owner confirmed.
  if (order.pickup && status === "served") {
    store.payments.unshift({
      id: newId("pay"),
      table: 0,
      amount: order.total,
      tip: 0,
      total: order.total,
      method: order.payment?.method === "whish" && order.payment.status === "confirmed" ? "whish" : "cash",
      splitMode: "full",
      createdAt: order.updatedAt,
    });
  }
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
  /** Cash payments: dollars and Lebanese pounds handed over. */
  cash?: { usd?: unknown; lbp?: unknown };
};

export const paymentMethods: PaymentMethod[] = ["card", "apple_pay", "google_pay", "wallet", "whish", "omt", "cash"];

/** The active waiter serving a table, if the owner assigned one. */
export function staffForTable(store: Store, table: number): Staff | undefined {
  return store.staff.find((member) => member.active && member.tables.includes(table));
}

/** Cash in dollars and pounds for a charge: what it is worth and the change, in dollars and in pounds (rounded down to 1,000). */
export function cashChange(charge: number, usd: number, lbp: number, rate: number): CashDetails {
  if (![usd, lbp].every((value) => Number.isFinite(value) && value >= 0)) {
    throw new StoreError("Enter the cash amounts");
  }
  const given = usd + lbp / rate;
  const change = given - charge;
  if (change < -0.005) {
    throw new StoreError("The cash is less than the amount to pay");
  }
  const changeUsd = roundMoney(Math.max(change, 0));
  return { usd: roundMoney(usd), lbp: Math.round(lbp), changeUsd, changeLbp: Math.floor((changeUsd * rate) / 1000) * 1000 };
}

/** Short code a guest writes in a Whish note so the owner can match the transfer. */
export function paymentReference(prefix: string): string {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `${prefix}-${Array.from(bytes, (byte) => letters[byte % letters.length]).join("")}`;
}

/**
 * Records a (simulated) payment against the table's open bill. When the business has set its own
 * Whish account, a Whish payment is sent by hand: it waits as `pending` until the owner confirms
 * it (see lib/whish.ts), and only then counts as paid.
 */
export function payBill(
  slug: string,
  table: number,
  input: PaymentInput,
  { confirming }: { confirming?: string } = {},
): { bill: BillView; payment?: Payment; pending?: PendingPayment } {
  requireFeature(slug, "payments");
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const bill = getStore(slug).bills.get(billKey(slug, table));
  if (!bill || bill.status !== "open") {
    throw new StoreError("There is no open bill for this table", 404);
  }
  if (!paymentMethods.includes(input.method)) {
    throw new StoreError("Unsupported payment method");
  }

  const summary = summarizeBill(bill).summary;
  // Whish payments still waiting are held back, so nobody pays the same part twice.
  const held = confirming
    ? roundMoney(summary.awaiting - (bill.pending?.find((entry) => entry.id === confirming)?.amount ?? 0))
    : summary.awaiting;
  const remaining = roundMoney(Math.max(summary.remaining - held, 0));
  if (remaining <= 0) {
    throw new StoreError(held > 0 ? "The rest of this bill is waiting for a Whish confirmation" : "This bill is already paid");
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
      const held = (bill.pending ?? [])
        .filter((entry) => entry.status === "awaiting" && entry.id !== confirming)
        .reduce((sum, entry) => sum + (entry.lines?.find((pending) => pending.lineId === line.id)?.quantity ?? 0), 0);
      const unpaid = line.quantity - line.paidQuantity - held;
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
  const cash =
    input.method === "cash"
      ? cashChange(roundMoney(amount + tip), Number(input.cash?.usd ?? 0) || 0, Number(input.cash?.lbp ?? 0) || 0, restaurant.lbpRate)
      : undefined;

  const whish = getRestaurant(slug).options.whish;
  if (input.method === "whish" && whish && !confirming) {
    const pending: PendingPayment = {
      id: newId("wsh"),
      reference: paymentReference(`T${table}`),
      method: "whish",
      amount,
      tip,
      total: roundMoney(amount + tip),
      splitMode: input.splitMode,
      lines: input.splitMode === "items" ? input.lines!.map(({ lineId, quantity }) => ({ lineId, quantity })) : undefined,
      status: "unsent",
      createdAt: new Date().toISOString(),
    };
    // Earlier transfers this guest started but never sent are dropped.
    bill.pending = [...(bill.pending ?? []).filter((entry) => entry.status !== "unsent" || Date.now() - new Date(entry.createdAt).getTime() < 30 * 60 * 1000), pending];
    return { bill: summarizeBill(bill), pending };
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
    staffId: staffForTable(getStore(slug), table)?.id,
    cash,
  };
  bill.payments.push(payment);
  getStore(slug).payments.unshift(payment);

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
  getStore(slug).bills.delete(billKey(slug, table));
  getStore(slug).tablePeople.delete(billKey(slug, table));
  getStore(slug).tableCarts.delete(billKey(slug, table));
}

/**
 * Saves a guest's rating (and of their waiter). Happy guests (4-5 stars) get the business's Google
 * review link when it has one; lower ratings stay private for the owner.
 */
export function addReview(
  slug: string,
  table: number,
  rating: number,
  comment?: string,
  staffRating?: unknown,
): { review: Review; googleReviewUrl?: string } {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new StoreError("Rating must be between 1 and 5");
  }
  const store = getStore(slug);
  const staff = staffForTable(store, table);
  const waiterRating = Number(staffRating);
  if (staffRating !== undefined && staffRating !== null && (!Number.isInteger(waiterRating) || waiterRating < 1 || waiterRating > 5)) {
    throw new StoreError("Rating must be between 1 and 5");
  }
  const review: Review = {
    id: newId("rev"),
    table,
    rating,
    comment: typeof comment === "string" ? comment.trim().slice(0, 500) || undefined : undefined,
    createdAt: new Date().toISOString(),
    staffId: staff?.id,
    staffRating: staff && staffRating !== undefined && staffRating !== null ? waiterRating : undefined,
  };
  store.reviews.unshift(review);
  const googleReviewUrl = rating >= 4 ? restaurant.options.googleReviewUrl : undefined;
  if (googleReviewUrl) {
    store.googleInvites += 1;
  }
  return { review, googleReviewUrl };
}

/** Sets or removes a dish's photo or 3D scan. Removing the GLB also removes the USDZ that goes with it. */
export function setItemMedia(slug: string, itemId: string, kind: "photo" | "glb" | "usdz", url: string | undefined): MenuItem {
  if (kind !== "photo" && url) {
    requireFeature(slug, "menu_3d");
  }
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

/** Everything the analytics and the owner assistant read: orders (not unconfirmed WhatsApp ones), payments and reviews. */
export function getHistory(slug: string): { restaurant: Restaurant; orders: Order[]; payments: Payment[]; reviews: Review[] } {
  const restaurant = getRestaurant(slug);
  const store = getStore(slug);
  return { restaurant, orders: store.orders.filter((order) => !isUnconfirmed(order)), payments: store.payments, reviews: store.reviews };
}

/** Units sold and revenue per dish for orders placed since `since`, best sellers first. */
export function summarizeItemSales(orders: Order[], restaurant: Restaurant, since: Date): ItemSales[] {
  const totals = new Map<string, ItemSales>();
  for (const order of orders) {
    if (order.status === "cancelled" || isUnconfirmed(order) || new Date(order.createdAt) < since) {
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

/** Whish transfers guests say they sent (table bills and takeaway orders), for the owner to check, oldest first. */
export function whishToConfirm(store: Store): WhishToConfirm[] {
  const fromBills = [...store.bills.values()].flatMap((bill) =>
    (bill.pending ?? [])
      .filter((entry) => entry.status === "awaiting")
      .map<WhishToConfirm>((entry) => ({ id: entry.id, kind: "bill", table: bill.table, total: entry.total, reference: entry.reference, sentAt: entry.sentAt ?? entry.createdAt })),
  );
  const fromOrders = store.orders
    .filter((order) => order.payment?.method === "whish" && order.payment.status === "awaiting" && order.status !== "cancelled")
    .map<WhishToConfirm>((order) => ({
      id: order.id,
      kind: "order",
      table: order.table,
      orderNumber: order.number,
      name: order.pickup?.name,
      total: order.total,
      reference: order.payment!.reference,
      sentAt: order.payment!.sentAt ?? order.createdAt,
    }));
  return [...fromBills, ...fromOrders].sort((first, second) => first.sentAt.localeCompare(second.sentAt));
}

export function getDashboard(slug: string): DashboardData {
  const restaurant = getRestaurant(slug);
  const store = getStore(slug);
  const tables = Array.from({ length: restaurant.tableCount }, (_, index) => ({
    table: index + 1,
    bill: getBill(slug, index + 1),
  }));

  const startOfDay = startOfBeirutDay(beirutDate(new Date()));
  const today = store.payments.filter((payment) => new Date(payment.createdAt) >= startOfDay);
  const ratings = store.reviews.map((review) => review.rating);
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const whish = whishToConfirm(store);
  const unconfirmedSince = new Date(Date.now() - UNCONFIRMED_HOURS * 60 * 60 * 1000).toISOString();

  return {
    restaurant: { ...restaurant, access: getAccess(slug) },
    tables,
    orders: store.orders
      .filter(
        (order) =>
          (order.status === "new" && (!isUnconfirmed(order) || order.createdAt >= unconfirmedSince)) ||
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
    whish,
    stats: {
      salesToday: roundMoney(today.reduce((sum, payment) => sum + payment.amount, 0)),
      tipsToday: roundMoney(today.reduce((sum, payment) => sum + payment.tip, 0)),
      paymentsToday: today.length,
      averageRating: ratings.length
        ? Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10
        : null,
      pendingMessages: store.messages.filter((message) => message.status === "pending").length,
      inbox:
        store.prescriptions.filter((request) => request.status === "new").length +
        store.orders.filter((order) => order.pickup && order.status === "new").length,
      pendingBookings: store.reservations.filter((reservation) => reservation.status === "pending").length,
      whishToConfirm: whish.length,
      openTables: tables.filter((entry) => entry.bill?.status === "open").length,
      outstanding: roundMoney(
        tables.reduce((sum, entry) => sum + (entry.bill?.status === "open" ? entry.bill.summary.remaining : 0), 0),
      ),
    },
  };
}
