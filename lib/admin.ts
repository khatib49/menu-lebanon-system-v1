import { DEMO_PREFIX } from "./demo-slug";
import { generatePassword, hashPassword } from "./password";
import { accessFor, addDaysIso, addPeriod, businessTypeKeys, businessTypes, featureKeys, newReferralCode, slugify } from "./platform";
import { buildEntity } from "./seed";
import { isUnconfirmed } from "./whatsapp-order";
import { createVenue, getPlatform, getStore, newId, roundMoney, StoreError, type Store } from "./store";
import type {
  BillingCycle,
  BusinessType,
  EntityAccess,
  EntityOwner,
  FeatureKey,
  LocalizedText,
  Plan,
  Subscription,
  SubscriptionPayment,
} from "./types";

/** Super admin: every business on the platform, its trial or subscription, and the plans. */

export type EntitySummary = {
  slug: string;
  type: BusinessType;
  name: LocalizedText;
  logo?: string;
  primary: string;
  createdAt: string;
  owner: EntityOwner;
  subscription: Subscription;
  access: EntityAccess;
  tableCount: number;
  itemCount: number;
  ordersLast30Days: number;
  salesLast30Days: number;
  referralCode: string;
  /** Name of the business that referred this one. */
  referredBy?: LocalizedText;
  selfSignup: boolean;
};

export type AdminOverview = {
  entities: EntitySummary[];
  plans: Plan[];
  stats: {
    entities: number;
    active: number;
    trials: number;
    expired: number;
    suspended: number;
    /** Monthly recurring revenue from paying businesses (yearly plans counted as 1/12). */
    mrr: number;
    /** Subscription payments recorded in the last 30 days. */
    collectedLast30Days: number;
    trialsEndingThisWeek: number;
  };
};

const DAY = 24 * 60 * 60 * 1000;

/** Top-level pages: a business's public link (tawla.app/<slug>) cannot take their names. */
const reservedSlugs = ["admin", "demo", "login", "api", "dashboard", "staff", "discover", "signup", "wallet", "play", "menu", "help", "about", "terms", "privacy"];

function summarize(store: Store, plans: Plan[], now: Date): EntitySummary {
  const since = now.getTime() - 30 * DAY;
  const recentPayments = store.payments.filter((payment) => new Date(payment.createdAt).getTime() >= since);
  return {
    slug: store.entity.slug,
    type: store.entity.type,
    name: store.entity.name,
    logo: store.entity.brand.logo,
    primary: store.entity.brand.primary,
    createdAt: store.entity.createdAt,
    owner: store.account.owner,
    subscription: store.account.subscription,
    access: accessFor(store.entity, store.account.subscription, plans, now),
    tableCount: store.entity.tableCount,
    itemCount: store.entity.items.length,
    ordersLast30Days: store.orders.filter((order) => new Date(order.createdAt).getTime() >= since && !isUnconfirmed(order)).length,
    salesLast30Days: roundMoney(recentPayments.reduce((sum, payment) => sum + payment.amount, 0)),
    referralCode: store.account.referralCode,
    referredBy: store.account.referredBy ? getPlatform().venues.get(store.account.referredBy)?.entity.name : undefined,
    selfSignup: Boolean(store.account.selfSignup),
  };
}

export function getAdminOverview(now = new Date()): AdminOverview {
  const { venues, plans } = getPlatform();
  const entities = [...venues.values()]
    .map((store) => summarize(store, plans, now))
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  const since = now.getTime() - 30 * DAY;
  const paying = entities.filter((entity) => entity.access.status === "active" || entity.access.status === "cancelled");
  const mrr = paying.reduce((sum, entity) => {
    const plan = plans.find((candidate) => candidate.id === entity.subscription.planId);
    if (!plan) {
      return sum;
    }
    return sum + (entity.subscription.cycle === "yearly" ? plan.yearlyPrice / 12 : plan.monthlyPrice);
  }, 0);
  return {
    entities,
    plans,
    stats: {
      entities: entities.length,
      active: entities.filter((entity) => entity.access.status === "active" || entity.access.status === "cancelled").length,
      trials: entities.filter((entity) => entity.access.status === "trial").length,
      expired: entities.filter((entity) => entity.access.status === "expired").length,
      suspended: entities.filter((entity) => entity.access.status === "suspended").length,
      mrr: roundMoney(mrr),
      collectedLast30Days: roundMoney(
        entities
          .flatMap((entity) => entity.subscription.payments)
          .filter((payment) => new Date(payment.paidAt).getTime() >= since)
          .reduce((sum, payment) => sum + payment.amount, 0),
      ),
      trialsEndingThisWeek: entities.filter(
        (entity) => entity.access.status === "trial" && (entity.access.daysLeft ?? 99) <= 7,
      ).length,
    },
  };
}

export function getAdminEntity(slug: string, now = new Date()): EntitySummary {
  return summarize(getStore(slug), getPlatform().plans, now);
}

function readString(value: unknown, field: string, max = 80): string {
  const text = typeof value === "string" ? value.trim().slice(0, max) : "";
  if (!text) {
    throw new StoreError(`Enter the ${field}`);
  }
  return text;
}

function readPlan(value: unknown): Plan {
  const plan = getPlatform().plans.find((candidate) => candidate.id === value);
  if (!plan) {
    throw new StoreError("Choose a plan");
  }
  return plan;
}

function readCycle(value: unknown): BillingCycle {
  if (value !== "monthly" && value !== "yearly") {
    throw new StoreError("Choose monthly or yearly");
  }
  return value;
}

function readDays(value: unknown, field: string, max = 365): number {
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > max) {
    throw new StoreError(`${field} must be between 1 and ${max} days`);
  }
  return days;
}

function emailInUse(email: string, exceptSlug?: string): boolean {
  return [...getPlatform().venues.values()].some(
    (store) => store.entity.slug !== exceptSlug && store.login.email.toLowerCase() === email.toLowerCase(),
  );
}

function readEmail(value: unknown, exceptSlug?: string): string {
  const email = readString(value, "owner's email", 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new StoreError("Enter a valid email");
  }
  if (emailInUse(email, exceptSlug)) {
    throw new StoreError("Another business already uses this email");
  }
  return email;
}

/**
 * Adds a business with a free trial (or straight onto a paid plan) and its owner's sign-in.
 * Returns the owner's first password: it is shown once and never stored in clear.
 */
export function createEntity(
  body: Record<string, unknown>,
  now = new Date(),
  options: { ownerPassword?: string; selfSignup?: boolean } = {},
): { entity: EntitySummary; ownerPassword: string } {
  const type = body.type as BusinessType;
  if (!businessTypeKeys.includes(type)) {
    throw new StoreError("Choose the type of business");
  }
  const nameEn = readString(body.nameEn, "name in English", 60);
  const nameAr = typeof body.nameAr === "string" && body.nameAr.trim() ? body.nameAr.trim().slice(0, 60) : nameEn;
  const slug = slugify(typeof body.slug === "string" && body.slug.trim() ? body.slug : nameEn);
  if (slug.length < 3) {
    throw new StoreError("The link name needs at least 3 letters or numbers");
  }
  if (getPlatform().venues.has(slug) || reservedSlugs.includes(slug) || slug.startsWith(DEMO_PREFIX)) {
    throw new StoreError("This link name is taken");
  }
  const plan = readPlan(body.planId);
  const cycle = readCycle(body.cycle ?? "monthly");
  const trialDays = body.trialDays === 0 || body.trialDays === "0" ? 0 : readDays(body.trialDays ?? 14, "The trial", 90);
  const owner: EntityOwner = {
    name: readString(body.ownerName, "owner's name"),
    email: readEmail(body.ownerEmail),
    phone: typeof body.ownerPhone === "string" && body.ownerPhone.trim() ? body.ownerPhone.trim().slice(0, 20) : undefined,
  };
  const tableCount = Math.min(Number(body.tableCount) || 10, plan.maxTables);

  const entity = buildEntity({
    slug,
    type,
    name: { ar: nameAr, en: nameEn },
    tableCount: Math.max(1, Math.round(tableCount)),
    categories: businessTypes[type].categories,
    now,
  });
  const subscription: Subscription =
    trialDays > 0
      ? { planId: plan.id, cycle, status: "trial", startedAt: now.toISOString(), trialEndsAt: addDaysIso(now, trialDays), payments: [] }
      : {
          planId: plan.id,
          cycle,
          status: "active",
          startedAt: now.toISOString(),
          currentPeriodEnd: addPeriod(now, cycle).toISOString(),
          payments: [paymentFor(plan, cycle, now, now)],
        };
  const ownerPassword = options.ownerPassword ?? generatePassword();
  const referrer = typeof body.referralCode === "string" ? findByReferralCode(body.referralCode) : undefined;
  if (typeof body.referralCode === "string" && body.referralCode.trim() && !referrer) {
    throw new StoreError("This referral code does not exist");
  }
  getPlatform().venues.set(
    slug,
    createVenue(
      entity,
      { owner, subscription, referralCode: uniqueReferralCode(), referredBy: referrer?.entity.slug, selfSignup: options.selfSignup || undefined },
      { email: owner.email, passwordHash: hashPassword(ownerPassword) },
    ),
  );
  return { entity: getAdminEntity(slug, now), ownerPassword };
}

function findByReferralCode(code: string): Store | undefined {
  const wanted = code.trim().toUpperCase();
  return wanted ? [...getPlatform().venues.values()].find((store) => store.account.referralCode === wanted) : undefined;
}

function uniqueReferralCode(): string {
  for (;;) {
    const code = newReferralCode();
    if (!findByReferralCode(code)) {
      return code;
    }
  }
}

const signupTypes: BusinessType[] = ["restaurant", "cafe", "bakery", "bar", "pharmacy", "retail", "other"];

/**
 * Public sign-up: a business starts a 14-day Pro trial on its own, with the password it chose.
 * A referral code from another business is optional.
 */
export function signupEntity(body: Record<string, unknown>, now = new Date()): { slug: string; email: string } {
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < 8 || password.length > 200) {
    throw new StoreError("Choose a password of at least 8 characters");
  }
  if (!signupTypes.includes(body.type as BusinessType)) {
    throw new StoreError("Choose the type of business");
  }
  const { entity } = createEntity(
    {
      type: body.type,
      nameEn: body.name,
      nameAr: body.nameAr,
      ownerName: body.ownerName,
      ownerEmail: body.email,
      ownerPhone: body.phone,
      planId: "pro",
      cycle: "monthly",
      trialDays: 14,
      tableCount: body.tableCount ?? 10,
      referralCode: body.referralCode,
    },
    now,
    { ownerPassword: password, selfSignup: true },
  );
  return { slug: entity.slug, email: entity.owner.email };
}

/** The referring business's free month, given once when the business it referred first pays. */
function rewardReferrer(store: Store, now: Date): void {
  const referrer = store.account.referredBy ? getPlatform().venues.get(store.account.referredBy) : undefined;
  if (!referrer || store.account.referralRewarded) {
    return;
  }
  store.account.referralRewarded = true;
  const subscription = referrer.account.subscription;
  const key = subscription.status === "trial" ? "trialEndsAt" : "currentPeriodEnd";
  const current = subscription[key] ? new Date(subscription[key]!) : now;
  subscription[key] = addPeriod(current > now ? current : now, "monthly").toISOString();
  if (subscription.status !== "trial") {
    subscription.payments.unshift({ ...paymentFor(readPlan(subscription.planId), "monthly", current > now ? current : now, now, `Referral: ${store.entity.name.en}`), amount: 0 });
  }
}

function paymentFor(plan: Plan, cycle: BillingCycle, periodStart: Date, now: Date, note?: string): SubscriptionPayment {
  return {
    id: newId("sub"),
    amount: cycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice,
    cycle,
    periodStart: periodStart.toISOString(),
    periodEnd: addPeriod(periodStart, cycle).toISOString(),
    paidAt: now.toISOString(),
    note,
  };
}

/**
 * Changes a business: `action` is one of
 * - `change_plan` (planId, cycle): takes effect now, for the trial or the paid period
 * - `extend_trial` (days)
 * - `cancel`: stops renewing; features stay until the end of the paid period
 * - `suspend` / `resume`: hides the menu from guests and blocks the owner's features
 * - `update_owner` (ownerName, ownerEmail, ownerPhone)
 */
export function updateEntity(slug: string, body: Record<string, unknown>, now = new Date()): EntitySummary {
  const store = getStore(slug);
  const subscription = store.account.subscription;
  switch (body.action) {
    case "change_plan": {
      subscription.planId = readPlan(body.planId).id;
      subscription.cycle = readCycle(body.cycle ?? subscription.cycle);
      break;
    }
    case "extend_trial": {
      const days = readDays(body.days, "The extension", 90);
      if (subscription.status !== "trial") {
        throw new StoreError("Only a trial can be extended");
      }
      const from = Math.max(now.getTime(), new Date(subscription.trialEndsAt ?? now).getTime());
      subscription.trialEndsAt = addDaysIso(new Date(from), days);
      break;
    }
    case "cancel": {
      if (subscription.status !== "active") {
        throw new StoreError("Only a paid subscription can be cancelled");
      }
      subscription.status = "cancelled";
      break;
    }
    case "suspend":
      store.entity.suspended = true;
      break;
    case "resume":
      store.entity.suspended = false;
      break;
    case "update_owner": {
      const owner = store.account.owner;
      owner.name = body.ownerName !== undefined ? readString(body.ownerName, "owner's name") : owner.name;
      if (body.ownerEmail !== undefined) {
        owner.email = readEmail(body.ownerEmail, slug);
        store.login.email = owner.email;
      }
      if (body.ownerPhone !== undefined) {
        owner.phone = typeof body.ownerPhone === "string" && body.ownerPhone.trim() ? body.ownerPhone.trim().slice(0, 20) : undefined;
      }
      break;
    }
    default:
      throw new StoreError("Unknown action");
  }
  return getAdminEntity(slug, now);
}

/**
 * Records a subscription payment (cash, bank transfer, OMT…) and starts or extends the paid period.
 * A payment while a period is still running starts the new period when the current one ends.
 */
export function recordPayment(slug: string, body: Record<string, unknown>, now = new Date()): EntitySummary {
  const store = getStore(slug);
  const subscription = store.account.subscription;
  const plan = readPlan(body.planId ?? subscription.planId);
  const cycle = readCycle(body.cycle ?? subscription.cycle);
  const running =
    subscription.status !== "trial" && subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd).getTime() > now.getTime();
  const periodStart = running ? new Date(subscription.currentPeriodEnd!) : now;
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 120) : undefined;
  const payment = paymentFor(plan, cycle, periodStart, now, note);
  if (body.amount !== undefined && body.amount !== "") {
    const amount = roundMoney(Number(body.amount));
    if (!Number.isFinite(amount) || amount < 0) {
      throw new StoreError("Enter the amount received");
    }
    payment.amount = amount;
  }
  subscription.payments.unshift(payment);
  subscription.planId = plan.id;
  subscription.cycle = cycle;
  subscription.status = "active";
  subscription.trialEndsAt = undefined;
  subscription.currentPeriodEnd = payment.periodEnd;
  if (payment.amount > 0) {
    rewardReferrer(store, now);
  }
  return getAdminEntity(slug, now);
}

export function deleteEntity(slug: string): { deleted: true } {
  getStore(slug);
  getPlatform().venues.delete(slug);
  return { deleted: true };
}

export function resetOwnerPassword(slug: string): { ownerPassword: string; email: string } {
  const store = getStore(slug);
  const ownerPassword = generatePassword();
  store.login.passwordHash = hashPassword(ownerPassword);
  return { ownerPassword, email: store.login.email };
}

/** Edits a plan's prices, features and table limit. Changes apply to every business on the plan. */
export function updatePlan(planId: string, body: Record<string, unknown>): Plan {
  const plan = readPlan(planId);
  if (body.monthlyPrice !== undefined) {
    plan.monthlyPrice = readMoney(body.monthlyPrice, "The monthly price");
  }
  if (body.yearlyPrice !== undefined) {
    plan.yearlyPrice = readMoney(body.yearlyPrice, "The yearly price");
  }
  if (body.maxTables !== undefined) {
    const max = Number(body.maxTables);
    if (!Number.isInteger(max) || max < 1 || max > 1000) {
      throw new StoreError("Tables must be between 1 and 1000");
    }
    plan.maxTables = max;
  }
  if (body.features !== undefined) {
    if (!Array.isArray(body.features)) {
      throw new StoreError("Choose the features");
    }
    plan.features = featureKeys.filter((key) => (body.features as unknown[]).includes(key)) as FeatureKey[];
  }
  return plan;
}

function readMoney(value: unknown, field: string): number {
  const amount = roundMoney(Number(value));
  if (!Number.isFinite(amount) || amount < 0 || amount > 100000) {
    throw new StoreError(`${field} is not valid`);
  }
  return amount;
}
