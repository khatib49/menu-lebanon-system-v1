export type Locale = "ar" | "en";

/** Text stored in both supported languages. */
export type LocalizedText = Record<Locale, string>;

export type ModifierOption = {
  id: string;
  name: LocalizedText;
  priceDelta: number;
};

export type ModifierGroup = {
  id: string;
  name: LocalizedText;
  required: boolean;
  multiple: boolean;
  options: ModifierOption[];
};

/** Where a photo comes from, for licences that require credit. */
export type MediaCredit = { author: string; license: string; source: string };

export type DishPhoto = { url: string; credit?: MediaCredit };

/**
 * A real 3D scan of the dish (e.g. Polycam, Luma, KIRI or Apple Object Capture), at real size.
 * `glb` is shown in the browser and Android AR; `usdz` (optional) is used by iPhone AR Quick Look,
 * otherwise the phone converts the GLB itself.
 */
export type DishModel3d = { glb: string; usdz?: string };

export type MenuItem = {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  ingredients: LocalizedText;
  price: number;
  emoji: string;
  /** Real photo of the dish, shown in the menu. */
  photo?: DishPhoto;
  model3d?: DishModel3d;
  available: boolean;
  popular?: boolean;
  tags?: Array<"vegetarian" | "spicy" | "gluten-free" | "nuts">;
  modifierGroups?: ModifierGroup[];
};

export type MenuCategory = {
  id: string;
  name: LocalizedText;
};

export type Restaurant = {
  slug: string;
  name: LocalizedText;
  tagline: LocalizedText;
  address: LocalizedText;
  /** Lebanese pounds per one US dollar. */
  lbpRate: number;
  /** VAT percentage already included in menu prices. */
  vatPercent: number;
  tipPresets: number[];
  tableCount: number;
  rewards: RewardSettings;
  categories: MenuCategory[];
  items: MenuItem[];
};

export type BillLine = {
  id: string;
  orderId: string;
  itemId: string;
  name: LocalizedText;
  modifiers: LocalizedText[];
  unitPrice: number;
  quantity: number;
  paidQuantity: number;
  note?: string;
  orderedAt: string;
};

export type OrderStatus = "new" | "preparing" | "ready" | "served" | "cancelled";

export type OrderLine = {
  itemId: string;
  name: LocalizedText;
  modifiers: LocalizedText[];
  unitPrice: number;
  quantity: number;
  note?: string;
};

export type Order = {
  id: string;
  number: number;
  table: number;
  status: OrderStatus;
  lines: OrderLine[];
  total: number;
  createdAt: string;
  updatedAt: string;
};

export type SplitMode = "full" | "equal" | "items" | "custom";

export type PaymentMethod = "card" | "apple_pay" | "google_pay" | "wallet";

export type Payment = {
  id: string;
  table: number;
  amount: number;
  tip: number;
  total: number;
  method: PaymentMethod;
  splitMode: SplitMode;
  lines?: Array<{ lineId: string; quantity: number }>;
  createdAt: string;
};

/** A reward code applied to a bill. `amount` is worked out when the bill is summarised. */
export type BillDiscount = {
  id: string;
  voucherId: string;
  code: string;
  kind: VoucherKind;
  label: LocalizedText;
  /** Fixed amount (free dish), or a percentage of the dishes on the bill. */
  amount?: number;
  percent?: number;
  lineId?: string;
};

export type Bill = {
  id: string;
  table: number;
  status: "open" | "paid";
  guests: number;
  lines: BillLine[];
  discounts: BillDiscount[];
  payments: Payment[];
  openedAt: string;
  closedAt?: string;
};

export type Review = {
  id: string;
  table: number;
  rating: number;
  comment?: string;
  createdAt: string;
};

export type BillSummary = {
  /** Dishes before reward discounts. */
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  remaining: number;
  tips: number;
};

export type BillView = Bill & { summary: BillSummary };

export type TableState = {
  table: number;
  bill: BillView | null;
};

export type ItemSales = {
  itemId: string;
  name: LocalizedText;
  emoji: string;
  quantity: number;
  revenue: number;
};

export type DashboardData = {
  restaurant: Restaurant;
  tables: TableState[];
  /** Orders the kitchen still has to handle, plus ones served in the last hour. */
  orders: Order[];
  topItemsToday: ItemSales[];
  /** Open waiter / bill / cake calls, plus ones handled in the last 15 minutes. */
  serviceRequests: ServiceRequest[];
  payments: Payment[];
  reviews: Review[];
  stats: {
    salesToday: number;
    tipsToday: number;
    paymentsToday: number;
    averageRating: number | null;
    openTables: number;
    outstanding: number;
    /** Rewards reminders waiting to be sent from the Customers page. */
    pendingMessages: number;
  };
};

/** Owner-editable rules of the customer retention programme. */
export type RewardSettings = {
  /** Dish categories a "free appetizer" can be taken from. */
  appetizerCategoryIds: string[];
  dessertCategoryIds: string[];
  /** Days a welcome or friend code stays valid. */
  validDays: number;
  /** Extra days given once, with a reminder, when a code runs out unused. */
  extensionDays: number;
  /** The birthday dessert works this many days before and after the birthday. */
  birthdayWindowDays: number;
  friendPercent: number;
};

export type Birthday = { month: number; day: number };

export type Customer = {
  id: string;
  name: string;
  /** International format, e.g. +96170123456. */
  phone: string;
  birthday?: Birthday;
  locale: Locale;
  /** Agreed to receive offers and reminders on WhatsApp / SMS. */
  marketingConsent: boolean;
  /** Code friends use to join through this customer. */
  inviteCode: string;
  referredBy?: string;
  joinedTable?: number;
  createdAt: string;
};

export type VoucherKind = "welcome" | "birthday" | "friend" | "friend_thanks";

export type VoucherStatus = "active" | "redeemed" | "expired";

export type Voucher = {
  id: string;
  code: string;
  customerId: string;
  kind: VoucherKind;
  validFrom: string;
  expiresAt: string;
  /** Already given its one extra week. */
  extended: boolean;
  status: VoucherStatus;
  redeemedAt?: string;
  redeemedTable?: number;
  createdAt: string;
};

/** What a guest's phone may see about a code. */
export type PublicVoucher = Pick<Voucher, "code" | "kind" | "validFrom" | "expiresAt" | "extended" | "status"> & {
  firstName: string;
  percent?: number;
};

export type MessageKind = "welcome" | "extension" | "birthday" | "birthday_extension" | "friend_thanks";

/** A WhatsApp / SMS message waiting to be sent to a customer. */
export type OutboxMessage = {
  id: string;
  customerId: string;
  voucherId?: string;
  kind: MessageKind;
  body: string;
  status: "pending" | "sent";
  createdAt: string;
  sentAt?: string;
};

export type CustomerView = Customer & { vouchers: Voucher[]; friendsInvited: number };

export type CustomersData = {
  customers: CustomerView[];
  messages: Array<OutboxMessage & { customerName: string; phone: string }>;
  stats: {
    customers: number;
    joinedThisWeek: number;
    activeCodes: number;
    redeemed: number;
    redemptionRate: number | null;
    birthdaysThisWeek: number;
    pendingMessages: number;
  };
};

export type ServiceRequestType = "waiter" | "bill" | "cake";

export type ServiceRequest = {
  id: string;
  table: number;
  type: ServiceRequestType;
  /** Cake: who it is for. */
  personName?: string;
  /** Cake: when to bring it ("now" or "dessert"). */
  timing?: "now" | "dessert";
  note?: string;
  status: "open" | "done";
  createdAt: string;
  doneAt?: string;
};

/** Someone who joined the rewards programme from this table during the current visit. */
export type TablePerson = { customerId: string; name: string; birthdaySoon: boolean };
