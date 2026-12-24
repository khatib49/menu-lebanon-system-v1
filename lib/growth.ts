import { askClaude } from "./claude";
import { beirutClock, isPromotionRunning } from "./promotions";
import { addDays, endOfDay, normalizeCode, normalizePhone, randomCode, startOfDay } from "./rewards";
import { issueVoucher, queueMessage } from "./retention";
import { loginView, readRole, signOutEverywhere, staffRole } from "./staff-login";
import { isUnconfirmed } from "./whatsapp-order";
import {
  assertTable,
  billKey,
  getAccess,
  getPlatform,
  getRestaurant,
  getStore,
  newId,
  paymentMethods,
  requireFeature,
  roundMoney,
  StoreError,
  summarizeBill,
  type Store,
} from "./store";
import type {
  AbVariant,
  BillView,
  GiftCard,
  GrowthData,
  LocalizedText,
  PaymentMethod,
  Promotion,
  PromotionSuggestion,
  PromotionTarget,
  PublicGiftCard,
  Staff,
  StaffView,
  StampStatus,
} from "./types";

/*
 * Growth tools for owners: staff (tips and ratings), promotions with a smart suggestion,
 * the stamp card, gift cards, photo A/B tests and the business referral programme.
 */

function readText(value: unknown, field: string, max = 60): LocalizedText {
  const raw = (value ?? {}) as Partial<LocalizedText>;
  const ar = typeof raw.ar === "string" ? raw.ar.trim().slice(0, max) : "";
  const en = typeof raw.en === "string" ? raw.en.trim().slice(0, max) : "";
  if (!ar && !en) {
    throw new StoreError(`Enter the ${field}`);
  }
  return { ar: ar || en, en: en || ar };
}

// ---------- Staff ----------

function readTables(store: Store, value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const tables = [...new Set(value.map(Number))];
  if (tables.some((table) => !Number.isInteger(table) || table < 1 || table > store.entity.tableCount)) {
    throw new StoreError("Choose tables that exist");
  }
  return tables.sort((first, second) => first - second);
}

/** A table is served by one person: giving it to someone takes it from the others. */
function takeTables(store: Store, staffId: string, tables: number[]): void {
  for (const member of store.staff) {
    if (member.id !== staffId) {
      member.tables = member.tables.filter((table) => !tables.includes(table));
    }
  }
}

/** The staff with their tips and ratings, for the owner. Lists its fields one by one so a code's hash never leaves. */
export function getStaff(slug: string): StaffView[] {
  const store = getStore(slug);
  const startOfToday = startOfDay(new Date()).toISOString();
  return store.staff.map((member) => {
    const payments = store.payments.filter((payment) => payment.staffId === member.id);
    const ratings = store.reviews.filter((review) => review.staffId === member.id && review.staffRating).map((review) => review.staffRating!);
    return {
      id: member.id,
      name: member.name,
      tables: member.tables,
      active: member.active,
      role: staffRole(member),
      login: loginView(member),
      tipsToday: roundMoney(payments.filter((payment) => payment.createdAt >= startOfToday).reduce((sum, payment) => sum + payment.tip, 0)),
      tipsTotal: roundMoney(payments.reduce((sum, payment) => sum + payment.tip, 0)),
      ratings: ratings.length,
      averageRating: ratings.length ? Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10 : null,
    };
  });
}

export function addStaff(slug: string, body: Record<string, unknown>): StaffView {
  const store = getStore(slug);
  if (store.staff.length >= 100) {
    throw new StoreError("Up to 100 staff members");
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
  if (name.length < 2) {
    throw new StoreError("Enter the name");
  }
  const role = readRole(body.role ?? "waiter");
  const member: Staff = { id: newId("stf"), name, role, tables: role === "waiter" ? readTables(store, body.tables) : [], active: true };
  takeTables(store, member.id, member.tables);
  store.staff.push(member);
  return staffView(slug, member.id);
}

/** Changing the role signs the person out everywhere: a kitchen screen must not turn into a waiter's. */
export function updateStaff(slug: string, staffId: string, body: Record<string, unknown>): StaffView {
  const store = getStore(slug);
  const member = store.staff.find((candidate) => candidate.id === staffId);
  if (!member) {
    throw new StoreError("Staff member not found", 404);
  }
  const name = body.name === undefined ? member.name : typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
  if (name.length < 2) {
    throw new StoreError("Enter the name");
  }
  const role = body.role === undefined ? staffRole(member) : readRole(body.role);
  const tables = role === "kitchen" ? [] : body.tables === undefined ? member.tables : readTables(store, body.tables);
  if (role !== staffRole(member)) {
    member.role = role;
    signOutEverywhere(member);
  }
  member.name = name;
  member.tables = tables;
  if (body.active !== undefined) {
    member.active = Boolean(body.active);
  }
  takeTables(store, member.id, member.tables);
  return staffView(slug, member.id);
}

const staffView = (slug: string, staffId: string): StaffView => getStaff(slug).find((member) => member.id === staffId)!;

export function deleteStaff(slug: string, staffId: string): { deleted: true } {
  const store = getStore(slug);
  if (!store.staff.some((member) => member.id === staffId)) {
    throw new StoreError("Staff member not found", 404);
  }
  store.staff = store.staff.filter((member) => member.id !== staffId);
  return { deleted: true };
}

/** Who serves a table, for the guest's pay screen. */
export function getTableWaiter(slug: string, table: number): { name: string } | null {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const member = getStore(slug).staff.find((candidate) => candidate.active && candidate.tables.includes(table));
  return member ? { name: member.name } : null;
}

// ---------- Promotions ----------

function readPromotion(store: Store, body: Record<string, unknown>, existing?: Promotion): Promotion {
  const merged = { ...existing, ...body } as Record<string, unknown>;
  const percent = Number(merged.percent);
  if (!Number.isInteger(percent) || percent < 5 || percent > 90) {
    throw new StoreError("The discount must be between 5% and 90%");
  }
  const days = Array.isArray(merged.days) ? [...new Set(merged.days.map(Number))].filter((day) => Number.isInteger(day) && day >= 0 && day <= 6) : [];
  if (days.length === 0) {
    throw new StoreError("Choose at least one day");
  }
  const startHour = Number(merged.startHour);
  const endHour = Number(merged.endHour);
  if (![startHour, endHour].every((hour) => Number.isInteger(hour) && hour >= 0 && hour <= 24) || startHour === endHour) {
    throw new StoreError("Choose the start and end hours");
  }
  const rawTarget = (merged.target ?? { kind: "all" }) as { kind?: unknown; ids?: unknown };
  let target: PromotionTarget;
  if (rawTarget.kind === "categories" || rawTarget.kind === "items") {
    const known =
      rawTarget.kind === "categories" ? store.entity.categories.map((category) => category.id) : store.entity.items.map((item) => item.id);
    const ids = Array.isArray(rawTarget.ids) ? known.filter((id) => (rawTarget.ids as unknown[]).includes(id)) : [];
    if (ids.length === 0) {
      throw new StoreError(rawTarget.kind === "categories" ? "Choose at least one category" : "Choose at least one item");
    }
    target = { kind: rawTarget.kind, ids };
  } else {
    target = { kind: "all" };
  }
  return {
    id: existing?.id ?? newId("promo"),
    name: readText(merged.name, "promotion name"),
    percent,
    target,
    days: days.sort(),
    startHour,
    endHour,
    active: merged.active === undefined ? true : Boolean(merged.active),
    kind: merged.kind === "end_of_day" ? "end_of_day" : "happy_hour",
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
}

export function addPromotion(slug: string, body: Record<string, unknown>): Promotion {
  requireFeature(slug, "promotions");
  const store = getStore(slug);
  if (store.promotions.length >= 30) {
    throw new StoreError("Up to 30 promotions");
  }
  const promotion = readPromotion(store, body);
  store.promotions.push(promotion);
  return promotion;
}

export function updatePromotion(slug: string, promotionId: string, body: Record<string, unknown>): Promotion {
  requireFeature(slug, "promotions");
  const store = getStore(slug);
  const index = store.promotions.findIndex((promotion) => promotion.id === promotionId);
  if (index < 0) {
    throw new StoreError("Promotion not found", 404);
  }
  store.promotions[index] = readPromotion(store, body, store.promotions[index]);
  return store.promotions[index];
}

export function deletePromotion(slug: string, promotionId: string): { deleted: true } {
  const store = getStore(slug);
  if (!store.promotions.some((promotion) => promotion.id === promotionId)) {
    throw new StoreError("Promotion not found", 404);
  }
  store.promotions = store.promotions.filter((promotion) => promotion.id !== promotionId);
  return { deleted: true };
}

const dayNames: Record<"ar" | "en", string[]> = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  ar: ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"],
};

/** Orders per weekday and opening hour over the last 30 days (Beirut time). */
function orderHeatmap(store: Store, now: Date): number[][] {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const since = addDays(now, -30).toISOString();
  for (const order of store.orders) {
    if (order.createdAt >= since && order.status !== "cancelled" && !isUnconfirmed(order)) {
      const { day, hour } = beirutClock(new Date(order.createdAt));
      grid[day][hour] += 1;
    }
  }
  return grid;
}

/**
 * Finds the slowest 3-hour window in the hours the business is busy at all, on weekdays,
 * and suggests a happy hour there. Claude words it (and may adjust it) when it is configured.
 */
export async function suggestPromotion(slug: string, now = new Date()): Promise<PromotionSuggestion> {
  requireFeature(slug, "promotions");
  const store = getStore(slug);
  const grid = orderHeatmap(store, now);
  const weekdays = [1, 2, 3, 4];
  const byHour = Array.from({ length: 24 }, (_, hour) => weekdays.reduce((sum, day) => sum + grid[day][hour], 0));
  const openHours = byHour.map((count, hour) => ({ count, hour })).filter((entry) => entry.count > 0);
  let startHour = 15;
  if (openHours.length >= 3) {
    const first = openHours[0].hour;
    const last = openHours[openHours.length - 1].hour;
    let best = Infinity;
    for (let hour = first; hour + 3 <= last + 1; hour++) {
      const total = byHour[hour] + byHour[hour + 1] + byHour[hour + 2];
      if (total < best) {
        best = total;
        startHour = hour;
      }
    }
  }
  const endHour = Math.min(startHour + 3, 24);
  const busiest = Math.max(...byHour);
  const window = byHour[startHour] + byHour[startHour + 1] + byHour[(startHour + 2) % 24];
  const fallback: PromotionSuggestion = {
    name: { ar: "ساعة سعيدة", en: "Happy hour" },
    percent: 20,
    days: weekdays,
    startHour,
    endHour,
    source: "data",
    reason: {
      ar: `من ${startHour}:00 لـ${endHour}:00 أيام ${weekdays.map((day) => dayNames.ar[day]).join("، ")} هي الأهدأ (${window} طلب بآخر 30 يوم، والساعة الأكثر ازدحاما ${busiest}). خصم 20% بيجيب زبائن بهالوقت.`,
      en: `${startHour}:00 to ${endHour}:00 on ${weekdays.map((day) => dayNames.en[day]).join(", ")} is your quietest time (${window} orders in 30 days; your busiest hour had ${busiest}). 20% off brings guests in then.`,
    },
  };
  if (!getAccess(slug, now).features.includes("ai_business_assistant")) {
    return fallback;
  }
  try {
    const text = await askClaude({
      system:
        "You help a small business in Lebanon fill slow hours with a promotion. Given orders per weekday and hour, " +
        "suggest one happy hour: days (0=Sunday), start and end hour (Beirut time), a discount of 10-30%, a catchy short name " +
        "in Arabic and English, and one short reason in each language that cites the numbers.",
      messages: [
        {
          role: "user",
          content:
            `Business: ${store.entity.name.en} (${store.entity.type}).\n` +
            `Orders in the last 30 days, rows Sunday..Saturday, columns hour 0..23:\n${grid.map((row, day) => `${dayNames.en[day]}: ${row.join(",")}`).join("\n")}\n` +
            `Our own pick from the numbers: ${startHour}:00-${endHour}:00 Monday-Thursday.`,
        },
      ],
      effort: "low",
      schema: {
        type: "object",
        properties: {
          nameAr: { type: "string" },
          nameEn: { type: "string" },
          percent: { type: "integer" },
          days: { type: "array", items: { type: "integer" } },
          startHour: { type: "integer" },
          endHour: { type: "integer" },
          reasonAr: { type: "string" },
          reasonEn: { type: "string" },
        },
        required: ["nameAr", "nameEn", "percent", "days", "startHour", "endHour", "reasonAr", "reasonEn"],
        additionalProperties: false,
      },
    });
    const raw = JSON.parse(text) as Record<string, unknown>;
    const days = Array.isArray(raw.days) ? raw.days.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6) : [];
    const start = Number(raw.startHour);
    const end = Number(raw.endHour);
    const percent = Math.min(Math.max(Math.round(Number(raw.percent)), 10), 30);
    if (!days.length || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start > 23 || end < 1 || end > 24 || start === end) {
      return fallback;
    }
    return {
      name: { ar: String(raw.nameAr).slice(0, 60), en: String(raw.nameEn).slice(0, 60) },
      percent: Number.isFinite(percent) ? percent : 20,
      days,
      startHour: start,
      endHour: end,
      reason: { ar: String(raw.reasonAr).slice(0, 400), en: String(raw.reasonEn).slice(0, 400) },
      source: "ai",
    };
  } catch (error) {
    if ((error instanceof StoreError && error.status >= 422) || error instanceof SyntaxError) {
      return fallback;
    }
    throw error;
  }
}

// ---------- A/B photo tests ----------

export function recordAbEvent(slug: string, body: Record<string, unknown>): { ok: true } {
  const restaurant = getRestaurant(slug);
  const item = restaurant.items.find((candidate) => candidate.id === body.itemId);
  const variant = body.variant as AbVariant;
  if (!item || !item.photoB || (variant !== "a" && variant !== "b") || (body.event !== "view" && body.event !== "order")) {
    throw new StoreError("Unknown test");
  }
  const store = getStore(slug);
  const stats = store.abStats.get(item.id) ?? { a: { views: 0, orders: 0 }, b: { views: 0, orders: 0 } };
  stats[variant][body.event === "view" ? "views" : "orders"] += 1;
  store.abStats.set(item.id, stats);
  return { ok: true };
}

// ---------- Stamp card ----------

/**
 * One stamp per paid visit, collected with the guest's phone after paying. A full card gives a
 * free dish code (sent by WhatsApp when they agreed to messages) and starts a new card.
 */
export function collectStamp(
  slug: string,
  body: { phone?: unknown; name?: unknown; paymentId?: unknown; locale?: unknown },
  now = new Date(),
): StampStatus {
  requireFeature(slug, "rewards");
  const store = getStore(slug);
  const settings = store.entity.options.stampCard;
  if (!settings.enabled) {
    throw new StoreError("There is no stamp card here");
  }
  const phone = typeof body.phone === "string" ? normalizePhone(body.phone) : null;
  if (!phone) {
    throw new StoreError("Enter a valid phone number");
  }
  const payment = store.payments.find((candidate) => candidate.id === body.paymentId);
  if (!payment || now.getTime() - new Date(payment.createdAt).getTime() > 3 * 60 * 60 * 1000) {
    throw new StoreError("Collect your stamp right after paying");
  }
  if (store.stampedPayments.has(payment.id)) {
    throw new StoreError("This payment already has its stamp");
  }
  return addStamp(store, { phone, name: body.name, locale: body.locale, key: payment.id, table: payment.table }, now);
}

/**
 * Gives one stamp to the member with this phone (signing them up with their name when new).
 * `key` is what earned it (a payment, a game played while waiting for an order) so it stamps once.
 */
export function addStamp(
  store: Store,
  { phone, name: rawName, locale, key, table }: { phone: string; name?: unknown; locale?: unknown; key: string; table?: number },
  now = new Date(),
): StampStatus {
  const settings = store.entity.options.stampCard;
  let customer = store.customers.find((candidate) => candidate.phone === phone);
  if (!customer) {
    const name = typeof rawName === "string" ? rawName.trim().slice(0, 60) : "";
    if (name.length < 2) {
      throw new StoreError("Enter your name to start a stamp card");
    }
    customer = {
      id: newId("cus"),
      name,
      phone,
      locale: locale === "en" ? "en" : "ar",
      marketingConsent: false,
      inviteCode: randomCode(6),
      joinedTable: table || undefined,
      createdAt: now.toISOString(),
    };
    store.customers.push(customer);
  }
  store.stampedPayments.add(key);
  const card = store.stampCards.get(customer.id) ?? { stamps: 0, earned: 0 };
  card.stamps += 1;
  let rewardCode: string | undefined;
  if (card.stamps >= settings.stampsNeeded) {
    card.stamps = 0;
    card.earned += 1;
    const voucher = issueVoucher(store, customer, "stamp", now, endOfDay(addDays(now, Math.max(store.entity.rewards.validDays, 30))), now);
    queueMessage(store, store.entity, customer, "stamp", voucher, now);
    rewardCode = voucher.code;
  }
  store.stampCards.set(customer.id, card);
  return { stamps: card.stamps, stampsNeeded: settings.stampsNeeded, rewardCode };
}

// ---------- Gift cards ----------

function toPublicGift(card: GiftCard): PublicGiftCard {
  return {
    code: card.code,
    amount: card.amount,
    balance: card.balance,
    fromName: card.fromName,
    toName: card.toName,
    message: card.message,
    createdAt: card.createdAt,
  };
}

/** Buys a gift card (the payment is simulated). Family abroad can send it to someone in Lebanon. */
export function buyGiftCard(slug: string, body: Record<string, unknown>): { gift: PublicGiftCard; whatsapp?: string } {
  requireFeature(slug, "gift_cards");
  const store = getStore(slug);
  const amount = roundMoney(Number(body.amount));
  if (!Number.isFinite(amount) || amount < 5 || amount > 500) {
    throw new StoreError("A gift card is between $5 and $500");
  }
  const method = body.method as PaymentMethod;
  if (!paymentMethods.includes(method) || method === "cash") {
    throw new StoreError("Unsupported payment method");
  }
  const fromName = typeof body.fromName === "string" ? body.fromName.trim().slice(0, 40) : "";
  const toName = typeof body.toName === "string" ? body.toName.trim().slice(0, 40) : "";
  if (fromName.length < 2 || toName.length < 2) {
    throw new StoreError("Enter both names (at least 2 letters each)");
  }
  let toPhone: string | undefined;
  if (typeof body.toPhone === "string" && body.toPhone.trim()) {
    toPhone = normalizePhone(body.toPhone) ?? undefined;
    if (!toPhone) {
      throw new StoreError("Enter a valid phone number");
    }
  }
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  if (store.giftCards.filter((card) => card.createdAt >= since).length >= 50) {
    throw new StoreError("Too many requests. Please try again later.", 429);
  }
  let code: string;
  do {
    code = `GIFT${randomCode(6)}`;
  } while (store.giftCards.some((card) => card.code === code));
  const card: GiftCard = {
    id: newId("gift"),
    code,
    amount,
    balance: amount,
    fromName,
    toName,
    toPhone,
    message: typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 200) : undefined,
    method,
    createdAt: new Date().toISOString(),
  };
  store.giftCards.unshift(card);
  const place = store.entity.name;
  const text =
    `${toName}, ${fromName} sent you a $${amount} gift at ${place.en} / ${place.ar} 🎁 ` +
    `Code: ${code}${card.message ? ` — "${card.message}"` : ""}`;
  return {
    gift: toPublicGift(card),
    whatsapp: toPhone ? `https://wa.me/${toPhone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}` : undefined,
  };
}

export function getGiftCard(slug: string, rawCode: string): PublicGiftCard {
  getRestaurant(slug);
  const code = normalizeCode(rawCode);
  const card = getStore(slug).giftCards.find((candidate) => candidate.code === code);
  if (!card) {
    throw new StoreError("This gift code does not exist", 404);
  }
  return toPublicGift(card);
}

/** Uses a gift card on the table's bill, up to what is left to pay; the rest stays on the card. */
export function applyGiftCard(slug: string, table: number, rawCode: unknown): BillView {
  requireFeature(slug, "gift_cards");
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const store = getStore(slug);
  const code = typeof rawCode === "string" ? normalizeCode(rawCode) : "";
  const card = store.giftCards.find((candidate) => candidate.code === code);
  if (!card) {
    throw new StoreError("This gift code does not exist", 404);
  }
  if (card.balance <= 0) {
    throw new StoreError("This gift card is used up");
  }
  const bill = store.bills.get(billKey(slug, table));
  if (!bill || bill.status !== "open" || bill.lines.length === 0) {
    throw new StoreError("Order first, then apply your code");
  }
  const { remaining } = summarizeBill(bill).summary;
  if (remaining <= 0) {
    throw new StoreError("This bill is already paid");
  }
  const amount = roundMoney(Math.min(card.balance, remaining));
  card.balance = roundMoney(card.balance - amount);
  bill.discounts.push({
    id: newId("dsc"),
    voucherId: card.id,
    code: card.code,
    kind: "gift",
    label: { ar: `بطاقة هدية من ${card.fromName}`, en: `Gift card from ${card.fromName}` },
    amount,
  });
  const view = summarizeBill(bill);
  // The gift paid everything that was left: the table is settled.
  if (view.summary.remaining <= 0) {
    bill.status = "paid";
    bill.closedAt = new Date().toISOString();
    for (const line of bill.lines) {
      line.paidQuantity = line.quantity;
    }
  }
  return summarizeBill(bill);
}

// ---------- Owner's growth page ----------

export function getGrowth(slug: string, now = new Date()): GrowthData {
  const store = getStore(slug);
  const entity = store.entity;
  const referred = [...getPlatform().venues.values()].filter((venue) => venue.account.referredBy === slug);
  const happy = store.reviews.filter((review) => review.rating >= 4).length;
  return {
    promotions: store.promotions,
    activePromotionIds: store.promotions.filter((promotion) => isPromotionRunning(promotion, now)).map((promotion) => promotion.id),
    giftCards: store.giftCards.slice(0, 100),
    abTests: entity.items
      .filter((item) => item.photoB)
      .map((item) => ({
        itemId: item.id,
        name: item.name,
        photo: item.photo?.url,
        photoB: item.photoB?.url,
        stats: store.abStats.get(item.id) ?? { a: { views: 0, orders: 0 }, b: { views: 0, orders: 0 } },
      })),
    stamps: {
      members: store.stampCards.size,
      stampsGiven: store.stampedPayments.size,
      rewardsEarned: [...store.stampCards.values()].reduce((sum, card) => sum + card.earned, 0),
    },
    referral: {
      code: store.account.referralCode,
      referred: referred.map((venue) => ({
        name: venue.entity.name,
        status: venue.account.subscription.status,
        rewarded: Boolean(venue.account.referralRewarded),
      })),
    },
    reviews: { total: store.reviews.length, happy, unhappy: store.reviews.length - happy, googleInvites: store.googleInvites },
  };
}
