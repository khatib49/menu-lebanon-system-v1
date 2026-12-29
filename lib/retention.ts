import { isDemoSlug } from "./demo-slug";
import { DEMO_SLUG } from "./seed";
import {
  addDays,
  endOfDay,
  firstName,
  isValidBirthday,
  messageBody,
  nearestBirthday,
  normalizeCode,
  normalizePhone,
  randomCode,
  startOfDay,
  voucherLabels,
  voucherReward,
} from "./rewards";
import {
  assertTable,
  billKey,
  createRandom,
  getRestaurant,
  getStore,
  requireFeature,
  newId,
  StoreError,
  summarizeBill,
  type Store,
} from "./store";
import type {
  Birthday,
  BillView,
  Customer,
  CustomersData,
  Locale,
  MessageKind,
  OutboxMessage,
  PublicVoucher,
  Restaurant,
  ServiceRequest,
  ServiceRequestType,
  TablePerson,
  Voucher,
  VoucherKind,
} from "./types";

/*
 * Customer retention: rewards sign-up, reward codes, reminders with extensions,
 * birthday desserts, bring-a-friend discounts and table service calls.
 */

function uniqueCode(store: Store, random: () => number = Math.random): string {
  for (;;) {
    const code = randomCode(6, random);
    if (!store.vouchers.some((voucher) => voucher.code === code) && !store.customers.some((customer) => customer.inviteCode === code)) {
      return code;
    }
  }
}

export function issueVoucher(
  store: Store,
  customer: Customer,
  kind: VoucherKind,
  validFrom: Date,
  expiresAt: Date,
  now: Date,
  code = uniqueCode(store),
): Voucher {
  const voucher: Voucher = {
    id: newId("vch"),
    code,
    customerId: customer.id,
    kind,
    validFrom: validFrom.toISOString(),
    expiresAt: expiresAt.toISOString(),
    extended: false,
    status: "active",
    createdAt: now.toISOString(),
  };
  store.vouchers.push(voucher);
  return voucher;
}

export function queueMessage(
  store: Store,
  restaurant: Restaurant,
  customer: Customer,
  kind: MessageKind,
  voucher: Voucher | undefined,
  now: Date,
  status: OutboxMessage["status"] = "pending",
): void {
  if (!customer.marketingConsent) {
    return;
  }
  store.messages.unshift({
    id: newId("msg"),
    customerId: customer.id,
    voucherId: voucher?.id,
    kind,
    body: messageBody(kind, customer, voucher, restaurant),
    status,
    createdAt: now.toISOString(),
    sentAt: status === "sent" ? now.toISOString() : undefined,
  });
}

/** Birthday dessert window around the birthday nearest to `now`. */
function birthdayWindow(restaurant: Restaurant, birthday: Birthday, now: Date): { from: Date; until: Date } {
  const day = nearestBirthday(birthday, now);
  const window = restaurant.rewards.birthdayWindowDays;
  return { from: startOfDay(addDays(day, -window)), until: endOfDay(addDays(day, window)) };
}

/**
 * The daily retention job. It runs whenever retention data is read, so nothing has to be scheduled:
 * - a welcome or birthday code that ran out unused gets one extra period and a reminder;
 * - other codes that ran out are closed;
 * - customers whose birthday window has started get a birthday dessert code and a greeting.
 */
export function runRetention(slug: string, now = new Date()): void {
  const restaurant = getRestaurant(slug);
  const store = getStore(slug);
  seedCustomers(store, restaurant, now);

  for (const voucher of store.vouchers) {
    if (voucher.status !== "active" || new Date(voucher.expiresAt) >= now) {
      continue;
    }
    const customer = store.customers.find((candidate) => candidate.id === voucher.customerId);
    const canExtend = !voucher.extended && (voucher.kind === "welcome" || voucher.kind === "birthday");
    if (customer && canExtend) {
      voucher.extended = true;
      voucher.expiresAt = endOfDay(addDays(now, restaurant.rewards.extensionDays)).toISOString();
      queueMessage(store, restaurant, customer, voucher.kind === "birthday" ? "birthday_extension" : "extension", voucher, now);
    } else {
      voucher.status = "expired";
    }
  }

  for (const customer of store.customers) {
    if (!customer.birthday) {
      continue;
    }
    const { from, until } = birthdayWindow(restaurant, customer.birthday, now);
    if (now < from || now > until) {
      continue;
    }
    const alreadyIssued = store.vouchers.some(
      (voucher) => voucher.customerId === customer.id && voucher.kind === "birthday" && new Date(voucher.validFrom) >= addDays(from, -1),
    );
    if (!alreadyIssued) {
      const voucher = issueVoucher(store, customer, "birthday", from, until, now);
      queueMessage(store, restaurant, customer, "birthday", voucher, now);
    }
  }
}

function toPublic(voucher: Voucher, store: Store, restaurant: Restaurant): PublicVoucher {
  const customer = store.customers.find((candidate) => candidate.id === voucher.customerId);
  const reward = voucherReward(voucher.kind, restaurant);
  return {
    code: voucher.code,
    kind: voucher.kind,
    validFrom: voucher.validFrom,
    expiresAt: voucher.expiresAt,
    extended: voucher.extended,
    status: voucher.status,
    firstName: customer ? firstName(customer.name) : "",
    percent: reward.type === "percent" ? reward.percent : undefined,
  };
}

export type JoinInput = {
  name?: unknown;
  phone?: unknown;
  birthday?: unknown;
  marketingConsent?: unknown;
  locale?: unknown;
  table?: unknown;
  inviteCode?: unknown;
};

export type JoinResult =
  | { status: "joined"; voucher: PublicVoucher; inviteCode: string; birthdayVoucher?: PublicVoucher }
  /** The number is already a member: their codes are re-sent by message, never shown to whoever typed it. */
  | { status: "existing" };

/** Rewards sign-up from the menu popup or a friend's invite link. */
export function joinRewards(slug: string, input: JoinInput, now = new Date()): JoinResult {
  requireFeature(slug, "rewards");
  const restaurant = getRestaurant(slug);
  const store = getStore(slug);
  runRetention(slug, now);

  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 60) {
    throw new StoreError("Enter your name");
  }
  const phone = typeof input.phone === "string" ? normalizePhone(input.phone) : null;
  if (!phone) {
    throw new StoreError("Enter a valid phone number");
  }
  if (input.marketingConsent !== true) {
    throw new StoreError("Please accept to receive your code by message");
  }
  let birthday: Birthday | undefined;
  if (input.birthday) {
    const { month, day } = input.birthday as Partial<Birthday>;
    birthday = { month: Number(month), day: Number(day) };
    if (!isValidBirthday(birthday)) {
      throw new StoreError("Invalid birthday");
    }
  }
  const locale: Locale = input.locale === "en" ? "en" : "ar";
  let table: number | undefined;
  if (input.table !== undefined && input.table !== null) {
    table = Number(input.table);
    assertTable(restaurant, table);
  }

  const existing = store.customers.find((customer) => customer.phone === phone);
  if (existing) {
    const active = store.vouchers.filter((voucher) => voucher.customerId === existing.id && voucher.status === "active");
    for (const voucher of active) {
      if (voucher.kind === "welcome" || voucher.kind === "birthday") {
        queueMessage(store, restaurant, existing, voucher.kind, voucher, now);
      }
    }
    if (table) {
      addTablePerson(store, slug, table, existing, restaurant, now);
    }
    return { status: "existing" };
  }

  const inviteCode = typeof input.inviteCode === "string" ? normalizeCode(input.inviteCode) : "";
  const referrer = inviteCode ? store.customers.find((customer) => customer.inviteCode === inviteCode) : undefined;

  const customer: Customer = {
    id: newId("cus"),
    name,
    phone,
    birthday,
    locale,
    marketingConsent: true,
    inviteCode: uniqueCode(store),
    referredBy: referrer?.id,
    joinedTable: table,
    createdAt: now.toISOString(),
  };
  store.customers.push(customer);

  const expiresAt = endOfDay(addDays(now, restaurant.rewards.validDays));
  // A welcome gift is for the next visit; a friend's discount works on the visit they come together.
  const voucher = referrer
    ? issueVoucher(store, customer, "friend", now, expiresAt, now)
    : issueVoucher(store, customer, "welcome", startOfDay(addDays(now, 1)), expiresAt, now);
  if (voucher.kind === "welcome") {
    // Friends see their code on screen; the WhatsApp welcome text is about the free appetizer.
    queueMessage(store, restaurant, customer, "welcome", voucher, now);
  }

  if (table) {
    addTablePerson(store, slug, table, customer, restaurant, now);
  }

  runRetention(slug, now);
  const birthdayVoucher = store.vouchers.find((entry) => entry.customerId === customer.id && entry.kind === "birthday");
  return {
    status: "joined",
    voucher: toPublic(voucher, store, restaurant),
    inviteCode: customer.inviteCode,
    birthdayVoucher: birthdayVoucher ? toPublic(birthdayVoucher, store, restaurant) : undefined,
  };
}

function addTablePerson(store: Store, slug: string, table: number, customer: Customer, restaurant: Restaurant, now: Date): void {
  const key = billKey(slug, table);
  const people = store.tablePeople.get(key) ?? [];
  if (people.some((person) => person.customerId === customer.id)) {
    return;
  }
  const window = customer.birthday ? birthdayWindow(restaurant, customer.birthday, now) : null;
  people.push({
    customerId: customer.id,
    name: customer.name,
    birthdaySoon: Boolean(window && now >= window.from && now <= window.until),
  });
  store.tablePeople.set(key, people);
}

/** Who invited the friend opening an invite link (first name only). */
export function getInvite(slug: string, inviteCode: string): { firstName: string; percent: number } {
  requireFeature(slug, "rewards");
  const restaurant = getRestaurant(slug);
  const referrer = getStore(slug).customers.find((customer) => customer.inviteCode === normalizeCode(inviteCode));
  if (!referrer) {
    throw new StoreError("This invite link is not valid", 404);
  }
  return { firstName: firstName(referrer.name), percent: restaurant.rewards.friendPercent };
}

/** Status of the codes saved on a guest's phone. */
export function lookupVouchers(slug: string, codes: unknown): PublicVoucher[] {
  requireFeature(slug, "rewards");
  const restaurant = getRestaurant(slug);
  runRetention(slug);
  if (!Array.isArray(codes)) {
    return [];
  }
  const store = getStore(slug);
  const wanted = new Set(codes.slice(0, 20).filter((code): code is string => typeof code === "string").map(normalizeCode));
  return store.vouchers.filter((voucher) => wanted.has(voucher.code)).map((voucher) => toPublic(voucher, store, restaurant));
}

/** Applies a reward code to a table's open bill (by the guest, or by staff from the dashboard). */
export function redeemVoucher(slug: string, table: number, rawCode: unknown, now = new Date()): BillView {
  requireFeature(slug, "rewards");
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  runRetention(slug, now);
  const store = getStore(slug);

  const code = typeof rawCode === "string" ? normalizeCode(rawCode) : "";
  const voucher = store.vouchers.find((candidate) => candidate.code === code);
  if (!voucher) {
    throw new StoreError("This code does not exist", 404);
  }
  if (voucher.status === "redeemed") {
    throw new StoreError("This code was already used");
  }
  if (voucher.status === "expired" || new Date(voucher.expiresAt) < now) {
    throw new StoreError("This code has expired");
  }
  if (new Date(voucher.validFrom) > now) {
    throw new StoreError(
      voucher.kind === "birthday" ? "Your birthday gift starts a week before your birthday" : "This code works from your next visit",
    );
  }

  const bill = store.bills.get(billKey(slug, table));
  if (!bill || bill.status !== "open" || bill.lines.length === 0) {
    throw new StoreError("Order first, then apply your code");
  }

  const reward = voucherReward(voucher.kind, restaurant);
  const discountBase = {
    id: newId("dsc"),
    voucherId: voucher.id,
    code: voucher.code,
    kind: voucher.kind,
    label: voucherLabels[voucher.kind],
  };

  if (reward.type === "percent") {
    if (bill.discounts.some((discount) => discount.percent !== undefined)) {
      throw new StoreError("Only one percentage discount per bill");
    }
    bill.discounts.push({ ...discountBase, percent: reward.percent });
  } else {
    // The priciest eligible dish that is not already free and not yet paid.
    const claimed = (lineId: string) => bill.discounts.filter((discount) => discount.lineId === lineId).length;
    const eligible = bill.lines
      .filter((line) => {
        const item = restaurant.items.find((candidate) => candidate.id === line.itemId);
        return item && reward.categoryIds.includes(item.categoryId) && line.quantity - line.paidQuantity > claimed(line.id);
      })
      .sort((first, second) => second.unitPrice - first.unitPrice);
    const line = eligible[0];
    if (!line) {
      throw new StoreError(voucher.kind === "birthday" ? "Order a dessert first, then apply your code" : "Order an appetizer first, then apply your code");
    }
    bill.discounts.push({ ...discountBase, lineId: line.id, amount: line.unitPrice, label: { ar: `${voucherLabels[voucher.kind].ar}: ${line.name.ar}`, en: `${voucherLabels[voucher.kind].en}: ${line.name.en}` } });
  }

  voucher.status = "redeemed";
  voucher.redeemedAt = now.toISOString();
  voucher.redeemedTable = table;

  // Bring a friend: when the friend uses their discount, the person who invited them gets one too.
  const customer = store.customers.find((candidate) => candidate.id === voucher.customerId);
  const referrer = customer?.referredBy ? store.customers.find((candidate) => candidate.id === customer.referredBy) : undefined;
  if (voucher.kind === "friend" && referrer) {
    const thanks = issueVoucher(
      store,
      referrer,
      "friend_thanks",
      startOfDay(addDays(now, 1)),
      endOfDay(addDays(now, restaurant.rewards.validDays)),
      now,
    );
    queueMessage(store, restaurant, referrer, "friend_thanks", thanks, now);
  }

  return summarizeBill(bill);
}

/** Everything the dashboard's Customers page shows. */
export function getCustomers(slug: string, now = new Date()): CustomersData {
  runRetention(slug, now);
  const store = getStore(slug);
  const weekAgo = addDays(now, -7).toISOString();
  const customers = [...store.customers]
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    .map((customer) => ({
      ...customer,
      vouchers: store.vouchers
        .filter((voucher) => voucher.customerId === customer.id)
        .sort((first, second) => second.createdAt.localeCompare(first.createdAt)),
      friendsInvited: store.customers.filter((candidate) => candidate.referredBy === customer.id).length,
    }));
  const closed = store.vouchers.filter((voucher) => voucher.status !== "active");
  const redeemed = closed.filter((voucher) => voucher.status === "redeemed").length;
  return {
    customers,
    messages: store.messages
      .filter((message) => message.status === "pending" || (message.sentAt ?? "") >= weekAgo)
      .map((message) => {
        const customer = store.customers.find((candidate) => candidate.id === message.customerId);
        return { ...message, customerName: customer?.name ?? message.to?.name ?? "", phone: customer?.phone ?? message.to?.phone ?? "" };
      }),
    stats: {
      customers: store.customers.length,
      joinedThisWeek: store.customers.filter((customer) => customer.createdAt >= weekAgo).length,
      activeCodes: store.vouchers.filter((voucher) => voucher.status === "active").length,
      redeemed,
      redemptionRate: closed.length ? Math.round((redeemed / closed.length) * 100) : null,
      birthdaysThisWeek: store.customers.filter((customer) => {
        if (!customer.birthday) {
          return false;
        }
        const day = nearestBirthday(customer.birthday, now);
        return day >= startOfDay(now) && day <= endOfDay(addDays(now, 7));
      }).length,
      pendingMessages: store.messages.filter((message) => message.status === "pending").length,
    },
  };
}

export function markMessageSent(slug: string, messageId: string): OutboxMessage {
  getRestaurant(slug);
  const message = getStore(slug).messages.find((candidate) => candidate.id === messageId);
  if (!message) {
    throw new StoreError("Message not found", 404);
  }
  message.status = "sent";
  message.sentAt = new Date().toISOString();
  return message;
}

const serviceTypes: ServiceRequestType[] = ["waiter", "bill", "cake", "coal"];

export type ServiceInput = { type?: unknown; personName?: unknown; timing?: unknown; note?: unknown };

/** "Call the waiter", "bring the bill" or "birthday cake for …" from a table. */
export function createServiceRequest(slug: string, table: number, input: ServiceInput): ServiceRequest {
  requireFeature(slug, "table_service");
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const store = getStore(slug);
  const type = input.type as ServiceRequestType;
  if (!serviceTypes.includes(type)) {
    throw new StoreError("Unknown request");
  }
  if (type === "coal" && !restaurant.options.coalService) {
    throw new StoreError("Coal service is not available here");
  }
  if (type !== "cake") {
    // Pressing twice does not call twice.
    const open = store.serviceRequests.find((request) => request.table === table && request.type === type && request.status === "open");
    if (open) {
      return open;
    }
  }
  const personName = typeof input.personName === "string" ? input.personName.trim().slice(0, 60) : "";
  if (type === "cake" && !personName) {
    throw new StoreError("Who is the cake for?");
  }
  const request: ServiceRequest = {
    id: newId("srv"),
    table,
    type,
    personName: type === "cake" ? personName : undefined,
    timing: type === "cake" ? (input.timing === "now" ? "now" : "dessert") : undefined,
    note: typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 140) : undefined,
    status: "open",
    createdAt: new Date().toISOString(),
  };
  store.serviceRequests.push(request);
  return request;
}

/** The table's recent service calls and the people who joined rewards at it. */
export function getTableService(slug: string, table: number): { requests: ServiceRequest[]; people: TablePerson[] } {
  const restaurant = getRestaurant(slug);
  assertTable(restaurant, table);
  const store = getStore(slug);
  const since = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  return {
    requests: store.serviceRequests.filter(
      (request) => request.table === table && (request.status === "open" || (request.doneAt ?? "") >= since),
    ),
    people: store.tablePeople.get(billKey(slug, table)) ?? [],
  };
}

export function completeServiceRequest(slug: string, requestId: string): ServiceRequest {
  getRestaurant(slug);
  const request = getStore(slug).serviceRequests.find((candidate) => candidate.id === requestId);
  if (!request) {
    throw new StoreError("Request not found", 404);
  }
  request.status = "done";
  request.doneAt = new Date().toISOString();
  return request;
}

const sampleNames = [
  "Maya Haddad", "Karim Nassar", "Lea Khoury", "Omar Fakhoury", "نور سعد", "Hadi Mansour", "Sara Abi Nader",
  "جاد كرم", "Yara Aoun", "Ziad Rahme", "Lynn Chidiac", "علي حمدان", "Rita Sfeir", "Fadi Azar", "Dana Itani",
  "طارق سلامة", "Joelle Daher", "Hassan Zein", "Christelle Bou Khalil", "مروان ثابت", "Rana Ghandour",
  "Georges Najjar", "ليال فرام", "Wassim Hobeika", "Mira Kanaan", "بلال صباغ", "Tala Moussa", "Nadim Assaf",
  "Celine Atallah", "ريم الخطيب",
];

/**
 * Phone numbers of the demo copies' sample guests: +1 202 555 0100 to 0199 are set aside for fiction, so no phone rings.
 */
export const fictionalPhone = (index: number): string => `+1202555${String(100 + index).padStart(4, "0")}`;

/**
 * Sample members so the Customers page has history: codes used, extended, expired and
 * still open, birthdays around today and friends invited. Fixed demo codes:
 * HUMMUS (free appetizer), FRIEND (20% friend discount), KNEFEH (birthday dessert);
 * in the demo copies of Soubra's they are WELCOME, FRIEND and BIRTHDAY.
 */
export function seedCustomers(store: Store, restaurant: Restaurant, now: Date): void {
  if (store.customersSeeded) {
    return;
  }
  store.customersSeeded = true;
  // Only the demo restaurant comes with sample members; new businesses start empty.
  const copy = isDemoSlug(restaurant.slug);
  if (restaurant.slug !== DEMO_SLUG && !copy) {
    return;
  }
  const codes = copy ? { welcome: "WELCOME", birthday: "BIRTHDAY" } : { welcome: "HUMMUS", birthday: "KNEFEH" };
  const random = createRandom(961);
  const { validDays, extensionDays } = restaurant.rewards;

  sampleNames.forEach((name, index) => {
    const daysAgo = index === 0 ? 3 : 1 + Math.floor(random() * 45);
    const joinedAt = new Date(now.getTime() - daysAgo * 86_400_000 - Math.floor(random() * 36_000_000));
    const arabic = /[؀-ۿ]/.test(name);
    const customer: Customer = {
      id: newId("cus"),
      name,
      phone: copy ? fictionalPhone(index + 1) : `+96170000${String(101 + index)}`,
      locale: arabic ? "ar" : random() < 0.4 ? "ar" : "en",
      marketingConsent: true,
      inviteCode: uniqueCode(store, random),
      joinedTable: 1 + Math.floor(random() * restaurant.tableCount),
      createdAt: joinedAt.toISOString(),
    };
    if (random() < 0.7) {
      const birthdayDate = addDays(now, 20 + Math.floor(random() * 300));
      customer.birthday = { month: birthdayDate.getMonth() + 1, day: birthdayDate.getDate() };
    }
    store.customers.push(customer);

    const validFrom = startOfDay(addDays(joinedAt, 1));
    const expiresAt = endOfDay(addDays(joinedAt, validDays));
    const voucher = issueVoucher(store, customer, "welcome", validFrom, expiresAt, joinedAt, index === 0 ? codes.welcome : undefined);
    queueMessage(store, restaurant, customer, "welcome", voucher, joinedAt, "sent");

    if (index === 0) {
      return;
    }
    const usedChance = daysAgo > validDays ? 0.5 : 0.3;
    if (daysAgo > 1 && random() < usedChance) {
      voucher.status = "redeemed";
      voucher.redeemedAt = addDays(validFrom, Math.floor(random() * Math.min(daysAgo - 1, validDays))).toISOString();
      voucher.redeemedTable = 1 + Math.floor(random() * restaurant.tableCount);
    } else if (daysAgo > validDays + extensionDays) {
      // Ran out, got its extra week with a reminder, and was still not used.
      voucher.extended = true;
      voucher.expiresAt = endOfDay(addDays(expiresAt, extensionDays)).toISOString();
      voucher.status = random() < 0.35 ? "redeemed" : "expired";
      if (voucher.status === "redeemed") {
        voucher.redeemedAt = addDays(expiresAt, 2).toISOString();
      }
      queueMessage(store, restaurant, customer, "extension", voucher, addDays(expiresAt, 0), "sent");
    }
    // Codes that ran out in the last week are extended by the first runRetention, with a reminder to send.
  });

  const [, karim, lea, omar, , hadi] = store.customers;

  // Ziad's free appetizer ran out yesterday: the job gives him an extra week and queues the reminder.
  const ziad = store.customers[9];
  const ziadJoined = addDays(now, -(validDays + 1));
  ziad.createdAt = ziadJoined.toISOString();
  Object.assign(store.vouchers.find((voucher) => voucher.customerId === ziad.id)!, {
    validFrom: startOfDay(addDays(ziadJoined, 1)).toISOString(),
    expiresAt: endOfDay(addDays(ziadJoined, validDays)).toISOString(),
    createdAt: ziadJoined.toISOString(),
    status: "active",
    extended: false,
    redeemedAt: undefined,
    redeemedTable: undefined,
  });
  store.messages = store.messages.filter((message) => message.customerId !== ziad.id);
  queueMessage(store, restaurant, ziad, "welcome", store.vouchers.find((voucher) => voucher.customerId === ziad.id), ziadJoined, "sent");

  // Karim's birthday is today and he is at table 8.
  karim.birthday = { month: now.getMonth() + 1, day: now.getDate() };
  const window = birthdayWindow(restaurant, karim.birthday, now);
  const knefeh = issueVoucher(store, karim, "birthday", window.from, window.until, window.from, codes.birthday);
  queueMessage(store, restaurant, karim, "birthday", knefeh, window.from, "sent");
  store.tablePeople.set(billKey(restaurant.slug, 8), [
    { customerId: karim.id, name: karim.name, birthdaySoon: true },
    { customerId: lea.id, name: lea.name, birthdaySoon: false },
  ]);

  // Lea's birthday is in 3 days: her dessert code and greeting are created by the job.
  const soon = addDays(now, 3);
  lea.birthday = { month: soon.getMonth() + 1, day: soon.getDate() };

  // Omar's birthday was 9 days ago and he never came: the job extends it and queues a reminder.
  const past = addDays(now, -9);
  omar.birthday = { month: past.getMonth() + 1, day: past.getDate() };
  const pastWindow = birthdayWindow(restaurant, omar.birthday, past);
  const omarCode = issueVoucher(store, omar, "birthday", pastWindow.from, pastWindow.until, pastWindow.from);
  queueMessage(store, restaurant, omar, "birthday", omarCode, pastWindow.from, "sent");

  // Hadi invited two friends; one already came with him.
  const friends = store.customers.slice(6, 8);
  friends.forEach((friend, index) => {
    friend.referredBy = hadi.id;
    const welcome = store.vouchers.find((voucher) => voucher.customerId === friend.id)!;
    welcome.kind = "friend";
    welcome.validFrom = friend.createdAt;
    if (index === 0) {
      welcome.code = "FRIEND";
      welcome.status = "active";
      welcome.extended = false;
      welcome.expiresAt = endOfDay(addDays(now, 10)).toISOString();
      welcome.redeemedAt = undefined;
      welcome.redeemedTable = undefined;
    } else {
      welcome.status = "redeemed";
      welcome.redeemedAt = addDays(new Date(friend.createdAt), 1).toISOString();
      const thanks = issueVoucher(
        store,
        hadi,
        "friend_thanks",
        startOfDay(addDays(new Date(welcome.redeemedAt), 1)),
        endOfDay(addDays(new Date(welcome.redeemedAt), validDays)),
        new Date(welcome.redeemedAt),
      );
      queueMessage(store, restaurant, hadi, "friend_thanks", thanks, new Date(welcome.redeemedAt), "sent");
    }
    store.messages = store.messages.filter((message) => !(message.customerId === friend.id && message.kind === "welcome"));
  });

  store.messages.sort((first, second) => second.createdAt.localeCompare(first.createdAt));
}
