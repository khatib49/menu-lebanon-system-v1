import { randomBytes } from "node:crypto";
import { addDaysTo, beirutDate, startOfBeirutDay } from "./beirut";
import { defaultOptionIds } from "./menu";
import { generatePassword, hashPassword } from "./password";
import { addDaysIso } from "./platform";
import { fictionalPhone, seedCustomers } from "./retention";
import { createSoubrasRestaurant, soubrasReviewComments, soubrasSalesWeights } from "./seed-soubras";
import {
  billKey,
  cashChange,
  createBill,
  createOrder,
  createRandom,
  createVenue,
  newId,
  paymentReference,
  roundMoney,
  seedHistory,
  summarizeBill,
  type OrderLineInput,
  type Store,
} from "./store";
import type { Allergen, Bill, MenuItem, Order, OrderStatus, Payment, PaymentMethod, Restaurant, Staff } from "./types";

/*
 * The sample data of a visitor's demo copy (lib/demo.ts): Soubra's menu with every feature on and something waiting on
 * every screen, timed around the moment the copy starts.
 *
 * Soubra's menu, photos and prices are public. Everything else here is made up and says so where it could be taken for
 * theirs: comments, offers, events, the dish story. Phone numbers are fictional ones that can't be called.
 */

const WAITERS = { karim: "stf_demo_karim", maya: "stf_demo_maya" };
const KITCHEN = "stf_demo_kitchen";
const servedBy = (table: number): string | undefined => (table < 1 ? undefined : table <= 5 ? WAITERS.karim : WAITERS.maya);

/** The business's own number in the demo, and the ones of guests who are not rewards members (those have 1 to 30). */
const HOUSE_PHONE = fictionalPhone(0);
const guestPhone = (index: number): string => fictionalPhone(40 + index);

const HISTORY_DAYS = 62;

/** Sells a little too, so the insights page has slow dishes to show. */
const demoWeights: Record<string, number> = {
  ...soubrasSalesWeights,
  "lebanese-burger": 4,
  "pablo-beef": 3,
  "mushroom-beef": 2,
  "sauron-eye": 1,
  "honeymozz-beef": 2,
  "king-slayer": 2,
  doughpamine: 1,
  "smokin-honey": 1,
  "classic-fried-chicken": 3,
  "classic-grilled-chicken": 2,
  "onion-rings": 3,
  "chicken-shawarma-meal": 2,
  "tawouk-wrap": 2,
  "burger-kids-meal": 2,
  "fish-and-chips": 1,
  entrecote: 1,
  "majesty-steak": 1,
};

const bread: Allergen[] = ["gluten", "sesame"];
const burger: Allergen[] = [...bread, "dairy", "egg"];
/** Sample allergy information, on the careful side. Dishes without any stay blank: the menu tells the guest to ask. */
const allergensByCategory: Record<string, Allergen[]> = {
  "big-meals": burger,
  brisket: burger,
  "beef-burgers": burger,
  "fried-chicken": burger,
  "grilled-chicken": burger,
  shawarma: [...bread, "egg"],
  kids: burger,
};
const allergensByDish: Record<string, Allergen[]> = {
  "bangbang-shrimps": ["fish", "gluten", "egg"],
  "tuna-rocca-salad": ["fish", "gluten", "egg", "dairy"],
  "kaniratcha-salad": ["fish", "gluten", "egg", "sesame"],
  "penneto-salad": ["nuts", "gluten", "dairy"],
  "soft-drinks": [],
  juice: [],
  water: [],
  "iced-tea": [],
  "laban-ayran": ["dairy"],
};

const prepByCategory: Record<string, number> = { shawarma: 7, appetizers: 8, drinks: 2, salads: 7, platters: 18, brisket: 14, desserts: 4 };

const details: Record<string, Partial<MenuItem>> = {
  franchise: {
    story: {
      ar: "نص للعرض: هون المطعم بيحكي قصة الطبق، من وين الوصفة وكيف بتنعمل.",
      en: "Sample text: here the restaurant tells the story of the dish, where the recipe comes from and how it is made.",
    },
  },
  "soubras-duo": { comboItemIds: ["big-soubras-chicken", "big-soubras-beef"] },
  "fries-plate": { offerPrice: 4.5 },
  crunchy: { offerPrice: 6.5 },
  "tawouk-wrap": { offerPrice: 6.5 },
  "kaniratcha-salad": { available: false },
  "honey-bunny": { photoB: { url: "/images/soubras/cutouts/honey-bunny.png" } },
};

function createDemoRestaurant(slug: string, now: Date): Restaurant {
  const base = createSoubrasRestaurant();
  return {
    ...base,
    slug,
    createdAt: now.toISOString(),
    // Soubra's has no desserts, and the birthday gift is one.
    categories: [...base.categories, { id: "desserts", name: { ar: "حلويات (للعرض)", en: "Desserts (sample)" }, tagline: { ar: "مش من منيو سوبرا", en: "Not on Soubra's menu" } }],
    items: [
      ...base.items.map((item) => ({
        ...item,
        allergens: allergensByDish[item.id] ?? allergensByCategory[item.categoryId],
        prepMinutes: prepByCategory[item.categoryId] ?? 12,
        ...details[item.id],
      })),
      {
        id: "sample-dessert",
        categoryId: "desserts",
        name: { ar: "حلوى اليوم (للعرض)", en: "Dessert of the day (sample)" },
        description: { ar: "طبق تجريبي لهدية عيد الميلاد", en: "A sample dish, for the birthday gift" },
        ingredients: { ar: "", en: "" },
        price: 4,
        emoji: "🍰",
        available: true,
        prepMinutes: 4,
      },
    ],
    rewards: { ...base.rewards, dessertCategoryIds: ["desserts"] },
    options: {
      ...base.options,
      whatsapp: HOUSE_PHONE,
      // example.com is set aside for examples: the demo shows a note instead of opening it (features/demo/outside.tsx).
      googleReviewUrl: "https://example.com/google-review",
      whish: { number: HOUSE_PHONE, name: "Demo · don't send money" },
      stampCard: { enabled: true, stampsNeeded: 6, categoryIds: ["appetizers"] },
      takeaway: {
        prepMinutes: 20,
        slotMinutes: 15,
        paused: false,
        minOrder: 5,
        curbside: true,
        instructions: "Sample: collect at the counter, or wait in the car and tap \"I'm outside\".",
      },
    },
  };
}

type History = Pick<Store, "orders" | "payments" | "reviews" | "nextOrderNumber">;

const globalForHistory = globalThis as unknown as { __tawlaDemoHistory?: { madeAt: number; history: History } };
const HISTORY_FRESH_MS = 30 * 60 * 1000;

function freeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}

/** Two months of finished orders. Every copy shares these same objects, so they are frozen: nothing may change them. */
function sharedHistory(now: Date): History {
  const known = globalForHistory.__tawlaDemoHistory;
  if (known && now.getTime() - known.madeAt < HISTORY_FRESH_MS) {
    return known.history;
  }
  const restaurant = createDemoRestaurant("demo", now);
  const scratch = createVenue(restaurant, { owner: { name: "", email: "" }, referralCode: "", subscription: trial(now) }, { email: "", passwordHash: "" });
  seedHistory(scratch, restaurant, demoWeights, soubrasReviewComments, HISTORY_DAYS);
  addToday(scratch, restaurant, now);
  const random = createRandom(7);
  const history: History = {
    orders: scratch.orders,
    payments: scratch.payments.map((payment) => ({ ...payment, staffId: servedBy(payment.table) })).sort((first, second) => second.createdAt.localeCompare(first.createdAt)),
    reviews: scratch.reviews.map((review) => (random() < 0.6 ? { ...review, staffId: servedBy(review.table), staffRating: random() < 0.2 ? 4 : 5 } : review)),
    nextOrderNumber: scratch.nextOrderNumber,
  };
  freeze(history.orders);
  freeze(history.payments);
  freeze(history.reviews);
  globalForHistory.__tawlaDemoHistory = { madeAt: now.getTime(), history };
  return history;
}

/** Orders of the last hours, so "today" has figures whatever the time of the demo. */
function addToday(store: Store, restaurant: Restaurant, now: Date): void {
  const random = createRandom(2027);
  const from = Math.max(startOfBeirutDay(beirutDate(now)).getTime(), now.getTime() - 5 * 60 * 60 * 1000);
  const until = now.getTime() - 25 * 60 * 1000;
  const count = Math.round(Math.max(until - from, 0) / (20 * 60 * 1000));
  const weighted = Object.entries(demoWeights).flatMap(([itemId, weight]) => Array<string>(weight).fill(itemId));
  const methods: PaymentMethod[] = ["cash", "cash", "whish", "card", "apple_pay"];
  for (let index = 0; index < count; index++) {
    const at = new Date(from + ((index + random()) / count) * (until - from)).toISOString();
    const lines = Array.from({ length: 2 + Math.floor(random() * 3) }, () => {
      const itemId = weighted[Math.floor(random() * weighted.length)];
      const item = restaurant.items.find((candidate) => candidate.id === itemId)!;
      return { itemId: item.id, name: item.name, modifiers: [], unitPrice: item.price, quantity: 1 };
    });
    const total = roundMoney(lines.reduce((sum, line) => sum + line.unitPrice, 0));
    const table = 1 + Math.floor(random() * restaurant.tableCount);
    const tip = roundMoney(total * [0, 0.05, 0.1][Math.floor(random() * 3)]);
    store.orders.push({ id: newId("ord"), number: store.nextOrderNumber++, table, status: "served", lines, total, createdAt: at, updatedAt: at });
    store.payments.push({ id: newId("pay"), table, amount: total, tip, total: roundMoney(total + tip), method: methods[Math.floor(random() * methods.length)], splitMode: "full", createdAt: at });
  }
}

const trial = (now: Date) => ({
  planId: "premium",
  cycle: "monthly" as const,
  status: "trial" as const,
  startedAt: now.toISOString(),
  trialEndsAt: addDaysIso(now, 30),
  payments: [],
});

/** Staff with a login each. Nobody knows the codes: the demo opens their screens with `?as=`, or the owner makes a new code. */
let unknownCode: string | undefined;
function createStaff(): Staff[] {
  const login = (username: string) => ({ username, codeHash: (unknownCode ??= hashPassword(generatePassword())), enabled: true, sessionKey: randomBytes(9).toString("hex") });
  return [
    { id: WAITERS.karim, name: "Karim (sample)", role: "waiter", tables: [1, 2, 3, 4, 5], active: true, login: login("karim") },
    { id: WAITERS.maya, name: "Maya (sample)", role: "waiter", tables: [6, 7, 8, 9, 10], active: true, login: login("maya") },
    { id: KITCHEN, name: "Kitchen screen", role: "kitchen", tables: [], active: true, login: login("kitchen") },
  ];
}

export function createDemoVenue(slug: string, now: Date): Store {
  const restaurant = createDemoRestaurant(slug, now);
  const history = sharedHistory(now);
  const store: Store = {
    ...createVenue(
      restaurant,
      { owner: { name: "Demo owner", email: "owner@example.com" }, referralCode: "DEMO", subscription: trial(now) },
      { email: "", passwordHash: "" },
    ),
    orders: [...history.orders],
    payments: [...history.payments],
    reviews: [...history.reviews],
    nextOrderNumber: history.nextOrderNumber,
    staff: createStaff(),
    googleInvites: 41,
  };
  const ago = (minutes: number): string => new Date(now.getTime() - minutes * 60_000).toISOString();
  const inHours = (hours: number): string => new Date(Math.ceil((now.getTime() + hours * 3_600_000) / 1_800_000) * 1_800_000).toISOString();

  seedCustomers(store, restaurant, now);
  openTables(store, restaurant, ago);
  addTakeaway(store, restaurant, ago);
  addStamps(store);

  store.serviceRequests.push(
    { id: newId("srv"), table: 4, type: "waiter", status: "open", createdAt: ago(2) },
    { id: newId("srv"), table: 2, type: "bill", status: "open", createdAt: ago(1) },
    { id: newId("srv"), table: 8, type: "cake", personName: "Karim Nassar", timing: "dessert", status: "open", createdAt: ago(6) },
  );

  store.wifi = {
    settings: { enabled: true, network: "Soubras-Guests-DEMO", password: "sample-password" },
    guests: Array.from({ length: 8 }, (_, index) => {
      const at = ago(30 + index * 1700);
      return {
        id: newId("wfg"),
        // The first three are rewards members too, so their names show.
        phone: index < 3 ? fictionalPhone(index + 2) : guestPhone(index),
        locale: index % 3 === 0 ? ("en" as const) : ("ar" as const),
        table: 1 + ((index * 3) % 10),
        visits: 1 + (index % 4),
        firstAt: ago(30 + index * 1700 + (index % 4) * 10_000),
        lastAt: at,
        offersAt: index % 2 === 0 ? at : undefined,
      };
    }).reverse(),
  };

  store.promotions.push(
    { id: newId("promo"), name: { ar: "عرض تجريبي: مشروبات", en: "Sample offer: drinks" }, percent: 20, target: { kind: "categories", ids: ["drinks"] }, days: [0, 1, 2, 3, 4, 5, 6], startHour: 0, endHour: 24, active: true, kind: "happy_hour", createdAt: ago(9000) },
    { id: newId("promo"), name: { ar: "ساعة سعيدة (للعرض)", en: "Happy hour (sample)" }, percent: 25, target: { kind: "categories", ids: ["appetizers"] }, days: [1, 2, 3, 4], startHour: 15, endHour: 18, active: true, kind: "happy_hour", createdAt: ago(9000) },
  );

  const match = newId("evt");
  store.events.push({
    id: match,
    title: { ar: "سهرة مباراة (للعرض)", en: "Match night (sample)" },
    description: { ar: "حدث تجريبي مع أماكن محدودة.", en: "A sample event with a limited number of places." },
    startsAt: inHours(50),
    capacity: 40,
    price: 0,
    createdAt: ago(5000),
  });
  const booking = (index: number, name: string, people: number, at: string, status: "pending" | "confirmed", extra: { note?: string; eventId?: string } = {}) =>
    store.reservations.push({ id: newId("res"), name, phone: guestPhone(20 + index), people, at, status, code: `DEMO${index}`, createdAt: ago(40 * index), ...extra });
  booking(1, "Nour Haddad", 4, inHours(5), "pending", { note: "By the window, please" });
  booking(2, "طوني خليل", 6, inHours(27), "pending");
  booking(3, "Lea Khoury", 2, inHours(3), "confirmed");
  booking(4, "Omar Fakhoury", 8, inHours(50), "confirmed", { eventId: match });

  store.giftCards.push(
    { id: newId("gift"), code: "GIFTDEMO25", amount: 25, balance: 25, fromName: "Samer", toName: "Teta", toPhone: guestPhone(10), message: "Sahtein!", method: "card", createdAt: ago(1500) },
    { id: newId("gift"), code: "GIFTDEMO50", amount: 50, balance: 18.5, fromName: "Rana", toName: "Jad", method: "card", createdAt: ago(12_000) },
  );

  store.stockAlerts.push(
    { id: newId("stk"), itemId: "kaniratcha-salad", name: "Dana", phone: guestPhone(11), locale: "en", createdAt: ago(90) },
    { id: newId("stk"), itemId: "kaniratcha-salad", name: "علي", phone: guestPhone(12), locale: "ar", createdAt: ago(200) },
  );

  store.abStats.set("honey-bunny", { a: { views: 212, orders: 19 }, b: { views: 205, orders: 31 } });
  store.dishViews = createViews(now);
  return store;
}

/** `minutes` ago, someone at `table` sent this order. */
function placeOrder(store: Store, restaurant: Restaurant, bill: Bill, at: string, status: OrderStatus, dishes: Array<[itemId: string, quantity: number, more?: Partial<OrderLineInput>]>): Order {
  const order = createOrder(
    store,
    restaurant,
    bill,
    dishes.map(([itemId, quantity, more]) => ({ itemId, quantity, optionIds: defaultOptionIds(restaurant.items.find((item) => item.id === itemId)!), ...more })),
  );
  order.status = status;
  order.createdAt = at;
  order.updatedAt = at;
  for (const line of bill.lines) {
    if (line.orderId === order.id) {
      line.orderedAt = at;
    }
  }
  return order;
}

function openTables(store: Store, restaurant: Restaurant, ago: (minutes: number) => string): void {
  const open = (table: number, guests: number, minutes: number): Bill => {
    const bill = createBill(table, guests);
    bill.openedAt = ago(minutes);
    store.bills.set(billKey(restaurant.slug, table), bill);
    return bill;
  };
  const pay = (bill: Bill, minutes: number, method: PaymentMethod, tip: number, handed?: number) => {
    const amount = summarizeBill(bill).summary.total;
    const total = roundMoney(amount + tip);
    const payment: Payment = {
      id: newId("pay"),
      table: bill.table,
      amount,
      tip,
      total,
      method,
      splitMode: "full",
      createdAt: ago(minutes),
      staffId: servedBy(bill.table),
      cash: handed === undefined ? undefined : cashChange(total, handed, 0, restaurant.lbpRate),
    };
    bill.payments.push(payment);
    store.payments.unshift(payment);
    bill.status = "paid";
    bill.closedAt = payment.createdAt;
    bill.lines.forEach((line) => (line.paidQuantity = line.quantity));
  };

  // Paid by card: the waiter clears it for the next guests.
  const paid = open(1, 2, 70);
  placeOrder(store, restaurant, paid, ago(65), "served", [["franchise", 1], ["chicken-shawarma", 2], ["water", 2]]);
  pay(paid, 8, "card", 2);

  // Three friends who ordered together, for splitting the bill.
  placeOrder(store, restaurant, open(2, 3, 55), ago(50), "served", [
    ["big-soubras-beef", 1, { guestId: "demo-maya", guestName: "Maya" }],
    ["honey-bunny", 1, { guestId: "demo-jad", guestName: "Jad" }],
    ["legendary-cheesy-fries", 1, { guestId: "demo-jad", guestName: "Jad" }],
    ["wings", 1, { guestId: "demo-rita", guestName: "Rita" }],
    ["iced-tea", 3, { guestId: "demo-maya", guestName: "Maya" }],
  ]);

  placeOrder(store, restaurant, open(4, 3, 4), ago(3), "new", [
    ["chicken-shawarma", 3, { optionIds: ["large"], note: "Extra garlic, no pickles" }],
    ["fries-box", 2],
    ["soft-drinks", 3],
  ]);

  // Cash, with change to bring back.
  const cash = open(6, 2, 60);
  placeOrder(store, restaurant, cash, ago(55), "served", [["tawouk-platter", 1], ["zeus", 1], ["laban-ayran", 2]]);
  pay(cash, 3, "cash", 2, 50);

  placeOrder(store, restaurant, open(7, 4, 14), ago(12), "preparing", [["soubras-duo", 1], ["24k", 1], ["mozzarella-sticks", 1], ["soft-drinks", 4]]);
  placeOrder(store, restaurant, open(8, 4, 40), ago(32), "served", [["majesty-steak", 1], ["chicken-caesar-salad", 1], ["franchise", 2]]);
  placeOrder(store, restaurant, open(9, 2, 24), ago(19), "ready", [["crunchy", 1], ["beef-shawarma", 2, { optionIds: ["medium"] }], ["onion-rings", 1]]);

  // Paid with Whish: the owner checks their Whish app and confirms.
  const whish = open(10, 2, 50);
  placeOrder(store, restaurant, whish, ago(45), "served", [["king-slayer", 1], ["old-school", 1], ["fries-box", 1]]);
  const amount = summarizeBill(whish).summary.total;
  whish.pending = [
    { id: newId("wsh"), reference: paymentReference("T10"), method: "whish", amount, tip: 3, total: roundMoney(amount + 3), splitMode: "full", status: "awaiting", createdAt: ago(5), sentAt: ago(4) },
  ];
}

function addTakeaway(store: Store, restaurant: Restaurant, ago: (minutes: number) => string): void {
  const takeaway = (minutes: number, status: OrderStatus, pickup: Order["pickup"], method: "cash" | "whish", dishes: Parameters<typeof placeOrder>[5]) => {
    // The bill is only there to work out the lines: takeaway orders are on none.
    const order = placeOrder(store, restaurant, createBill(0), ago(minutes), status, dishes);
    order.pickup = pickup;
    order.fromLink = true;
    order.payment = { method, status: method === "whish" ? "awaiting" : "unpaid", reference: paymentReference(`P${order.number}`), sentAt: method === "whish" ? ago(minutes - 1) : undefined };
  };
  takeaway(2, "new", { name: "Hadi", phone: guestPhone(1), code: "H4K7" }, "cash", [["beef-shawarma", 2, { optionIds: ["large"] }], ["fries-box", 1]]);
  takeaway(6, "new", { name: "Yara", phone: guestPhone(2), code: "Y2M9" }, "whish", [["franchise", 2], ["cheesy-fries", 1]]);
  takeaway(26, "ready", { name: "Ziad", phone: guestPhone(3), code: "Z8P3", car: "White Kia (sample)", arrivedAt: ago(1) }, "cash", [["tawouk-wrap", 3], ["soft-drinks", 3]]);
}

function addStamps(store: Store): void {
  store.customers.slice(0, 12).forEach((customer, index) => {
    const stamps = (index * 2 + 1) % 6;
    store.stampCards.set(customer.id, { stamps, earned: index % 4 === 0 ? 1 : 0 });
    for (let stamp = 0; stamp < stamps; stamp++) {
      store.stampedPayments.add(`demo-${index}-${stamp}`);
    }
  });
}

/** Dishes guests opened over the last 30 days: the ones that sell, and a few that are looked at and seldom ordered. */
function createViews(now: Date): NonNullable<Store["dishViews"]> {
  const random = createRandom(30);
  const today = beirutDate(now);
  const lookedAt: Record<string, number> = { "majesty-steak": 9, entrecote: 7, doughpamine: 6, "kaniratcha-salad": 5, "shawarma-kilo": 4 };
  const days: Record<string, Record<string, number>> = {};
  for (let daysAgo = 0; daysAgo < 30; daysAgo++) {
    const day: Record<string, number> = {};
    for (const [itemId, weight] of Object.entries(demoWeights)) {
      const opened = Math.floor(random() * weight * 1.6);
      if (opened) {
        day[itemId] = opened;
      }
    }
    for (const [itemId, average] of Object.entries(lookedAt)) {
      day[itemId] = (day[itemId] ?? 0) + Math.round(average * (0.6 + random() * 0.8));
    }
    days[addDaysTo(today, -daysAgo)] = day;
  }
  return { since: startOfBeirutDay(addDaysTo(today, -29)).toISOString(), days };
}
