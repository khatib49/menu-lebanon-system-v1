import type {
  Brand,
  BusinessType,
  EntityAccess,
  FeatureKey,
  LocalizedText,
  MenuCategory,
  Plan,
  Restaurant,
  Subscription,
  VenueOptions,
} from "./types";

const DAY = 24 * 60 * 60 * 1000;

export type BusinessTypeInfo = {
  label: LocalizedText;
  emoji: string;
  /** What the business calls its list of things to order. */
  menuWord: LocalizedText;
  /** What the business calls the place a QR code sits on. */
  spotWord: LocalizedText;
  brand: Pick<Brand, "primary" | "accent" | "surface" | "font">;
  categories: Array<Pick<MenuCategory, "name">>;
};

export const businessTypes: Record<BusinessType, BusinessTypeInfo> = {
  restaurant: {
    label: { ar: "مطعم", en: "Restaurant" },
    emoji: "🍽️",
    menuWord: { ar: "المنيو", en: "Menu" },
    spotWord: { ar: "طاولة", en: "Table" },
    brand: { primary: "#1f6f4a", accent: "#d9a441", surface: "#faf6ef", font: "modern" },
    categories: [
      { name: { ar: "مقبلات", en: "Starters" } },
      { name: { ar: "أطباق رئيسية", en: "Main dishes" } },
      { name: { ar: "حلويات", en: "Desserts" } },
      { name: { ar: "مشروبات", en: "Drinks" } },
    ],
  },
  cafe: {
    label: { ar: "مقهى", en: "Coffee shop" },
    emoji: "☕",
    menuWord: { ar: "المنيو", en: "Menu" },
    spotWord: { ar: "طاولة", en: "Table" },
    brand: { primary: "#6b3e26", accent: "#e0a458", surface: "#fbf7f2", font: "rounded" },
    categories: [
      { name: { ar: "قهوة", en: "Coffee" } },
      { name: { ar: "مشروبات باردة", en: "Cold drinks" } },
      { name: { ar: "حلويات ومعجنات", en: "Pastries" } },
    ],
  },
  bakery: {
    label: { ar: "فرن وحلويات", en: "Bakery & sweets" },
    emoji: "🥐",
    menuWord: { ar: "المنيو", en: "Menu" },
    spotWord: { ar: "طاولة", en: "Table" },
    brand: { primary: "#a4492f", accent: "#f0b44c", surface: "#fdf8f1", font: "rounded" },
    categories: [
      { name: { ar: "مناقيش", en: "Manakish" } },
      { name: { ar: "حلويات", en: "Sweets" } },
      { name: { ar: "مشروبات", en: "Drinks" } },
    ],
  },
  bar: {
    label: { ar: "بار", en: "Bar" },
    emoji: "🍸",
    menuWord: { ar: "المنيو", en: "Menu" },
    spotWord: { ar: "طاولة", en: "Table" },
    brand: { primary: "#3a2a5c", accent: "#e8b04a", surface: "#f6f3fa", font: "elegant" },
    categories: [
      { name: { ar: "كوكتيلات", en: "Cocktails" } },
      { name: { ar: "مشروبات", en: "Drinks" } },
      { name: { ar: "مقبلات", en: "Bites" } },
    ],
  },
  pharmacy: {
    label: { ar: "صيدلية", en: "Pharmacy" },
    emoji: "💊",
    menuWord: { ar: "المنتجات", en: "Products" },
    spotWord: { ar: "كاونتر", en: "Counter" },
    brand: { primary: "#0f6b78", accent: "#3fb39b", surface: "#f4f9fa", font: "modern" },
    categories: [
      { name: { ar: "عناية بالبشرة", en: "Skin care" } },
      { name: { ar: "فيتامينات", en: "Vitamins" } },
      { name: { ar: "الأم والطفل", en: "Mother & baby" } },
    ],
  },
  retail: {
    label: { ar: "متجر", en: "Shop" },
    emoji: "🛍️",
    menuWord: { ar: "المنتجات", en: "Products" },
    spotWord: { ar: "كاونتر", en: "Counter" },
    brand: { primary: "#26415e", accent: "#e76f51", surface: "#f7f7f5", font: "modern" },
    categories: [{ name: { ar: "الأكثر مبيعا", en: "Best sellers" } }, { name: { ar: "جديد", en: "New in" } }],
  },
  other: {
    label: { ar: "نشاط آخر", en: "Other" },
    emoji: "🏪",
    menuWord: { ar: "القائمة", en: "Catalogue" },
    spotWord: { ar: "طاولة", en: "Spot" },
    brand: { primary: "#1f6f4a", accent: "#d9a441", surface: "#faf6ef", font: "modern" },
    categories: [{ name: { ar: "الكل", en: "All" } }],
  },
};

export const businessTypeKeys = Object.keys(businessTypes) as BusinessType[];

export const featureInfo: Record<FeatureKey, { name: LocalizedText; description: LocalizedText }> = {
  ordering: {
    name: { ar: "الطلب من الطاولة", en: "Ordering from the table" },
    description: { ar: "الزبون يطلب من هاتفه والطلب يصل للمطبخ", en: "Guests order from their phone, straight to the kitchen" },
  },
  payments: {
    name: { ar: "الدفع وتقسيم الفاتورة", en: "Pay & split the bill" },
    description: { ar: "دفع من الهاتف، تقسيم وإكرامية", en: "Pay from the phone, split and tip" },
  },
  table_service: {
    name: { ar: "خدمة الطاولة", en: "Table service" },
    description: { ar: "نداء النادل، طلب الفاتورة وقالب عيد الميلاد", en: "Call the waiter, ask for the bill, birthday cake" },
  },
  rewards: {
    name: { ar: "برنامج الولاء", en: "Loyalty & rewards" },
    description: { ar: "مقبلات مجانية، أعياد ميلاد، جيب صديق وتذكيرات", en: "Free appetizer, birthdays, bring a friend, reminders" },
  },
  menu_3d: {
    name: { ar: "منيو ثلاثي الأبعاد وAR", en: "3D menu & AR" },
    description: { ar: "الأطباق بالأبعاد الثلاثة وعلى الطاولة", en: "Dishes in 3D and on the table in AR" },
  },
  ai_menu_assistant: {
    name: { ar: "مساعد ذكي للزبائن", en: "AI menu assistant" },
    description: { ar: "يجيب الزبائن ويقترح الأطباق", en: "Answers guests and suggests dishes" },
  },
  ai_business_assistant: {
    name: { ar: "مساعد ذكي للإدارة", en: "AI business assistant" },
    description: { ar: "أسئلة عن المبيعات والتقييمات", en: "Questions about sales and reviews" },
  },
  custom_branding: {
    name: { ar: "تصميم بهوية العلامة", en: "Custom branding" },
    description: { ar: "الشعار والألوان والخط، مع مساعد تصميم ذكي", en: "Logo, colours and font, with an AI design helper" },
  },
  pickup: {
    name: { ar: "الطلب المسبق والاستلام", en: "Order ahead & pick up" },
    description: { ar: "الزبون يطلب ويستلم من الكاونتر", en: "Guests order ahead and collect at the counter" },
  },
  reservations: {
    name: { ar: "الحجوزات والفعاليات", en: "Bookings & events" },
    description: { ar: "حجز طاولة، سهرات ومباريات", en: "Table bookings, live music and match nights" },
  },
  promotions: {
    name: { ar: "العروض والنمو", en: "Promotions & growth" },
    description: { ar: "ساعة سعيدة، بطاقة أختام، تقييمات Google واختبار الصور", en: "Happy hour, stamp card, Google reviews and photo tests" },
  },
  gift_cards: {
    name: { ar: "بطاقات الهدايا", en: "Gift cards" },
    description: { ar: "هدايا للعائلة من أي مكان بالعالم", en: "Gifts for family, bought from anywhere in the world" },
  },
};

export const featureKeys = Object.keys(featureInfo) as FeatureKey[];

export function createDefaultPlans(): Plan[] {
  return [
    {
      id: "starter",
      name: { ar: "أساسي", en: "Starter" },
      description: { ar: "منيو رقمي بهويتك مع الطلب من الطاولة", en: "Your branded digital menu with table ordering" },
      monthlyPrice: 19,
      yearlyPrice: 190,
      features: ["ordering", "custom_branding", "pickup"],
      maxTables: 10,
    },
    {
      id: "pro",
      name: { ar: "احترافي", en: "Pro" },
      description: { ar: "الطلب والدفع وخدمة الطاولة وبرنامج الولاء", en: "Ordering, payments, table service and loyalty" },
      monthlyPrice: 49,
      yearlyPrice: 490,
      features: ["ordering", "payments", "table_service", "rewards", "custom_branding", "pickup", "reservations", "promotions"],
      maxTables: 30,
    },
    {
      id: "premium",
      name: { ar: "بريميوم", en: "Premium" },
      description: { ar: "كل شيء، مع المنيو ثلاثي الأبعاد والمساعد الذكي", en: "Everything, including the 3D menu and AI assistants" },
      monthlyPrice: 99,
      yearlyPrice: 990,
      features: [...featureKeys],
      maxTables: 100,
    },
  ];
}

export function addDaysIso(from: Date, days: number): string {
  return new Date(from.getTime() + days * DAY).toISOString();
}

/** Adds one billing period (a calendar month or year). */
export function addPeriod(from: Date, cycle: "monthly" | "yearly"): Date {
  const next = new Date(from);
  if (cycle === "monthly") {
    next.setMonth(next.getMonth() + 1);
  } else {
    next.setFullYear(next.getFullYear() + 1);
  }
  return next;
}

/** Works out what a business may use now: trial, paid period, expired or suspended. */
export function accessFor(entity: Restaurant, subscription: Subscription, plans: Plan[], now = new Date()): EntityAccess {
  const plan = plans.find((candidate) => candidate.id === subscription.planId) ?? plans[0];
  const endsAt = subscription.status === "trial" ? subscription.trialEndsAt : subscription.currentPeriodEnd;
  const running = endsAt !== undefined && new Date(endsAt).getTime() > now.getTime();
  const status: EntityAccess["status"] = entity.suspended ? "suspended" : running ? subscription.status : "expired";
  const usable = status === "trial" || status === "active" || status === "cancelled";
  return {
    status,
    planId: plan.id,
    planName: plan.name,
    cycle: subscription.cycle,
    endsAt,
    daysLeft: running && endsAt ? Math.ceil((new Date(endsAt).getTime() - now.getTime()) / DAY) : undefined,
    features: usable ? plan.features : [],
    maxTables: plan.maxTables,
  };
}

/** Which extra services a new business starts with, by type. */
export function defaultOptions(type: BusinessType): VenueOptions {
  return {
    pickup: type !== "bar",
    reservations: type === "restaurant" || type === "bar",
    coalService: false,
    prescriptions: type === "pharmacy",
    stampCard: { enabled: type === "cafe" || type === "bakery", stampsNeeded: 6, categoryIds: [] },
    games: { enabled: type !== "pharmacy" && type !== "retail" },
  };
}

/** Code a business shares with other businesses: a free month when they first pay. */
export function newReferralCode(): string {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
}

export function defaultBrand(type: BusinessType): Brand {
  return { ...businessTypes[type].brand };
}

/** Lowercase latin slug for URLs, from the English name. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}
