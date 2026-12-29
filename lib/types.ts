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
 * otherwise the phone converts the GLB itself. `credit` is shown in the 3D view when the scan's licence asks for it.
 */
export type DishModel3d = { glb: string; usdz?: string; credit?: MediaCredit };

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
  /** The dish on a transparent background (PNG), shown around the logo on the guest's opening screen. */
  cutout?: string;
  model3d?: DishModel3d;
  available: boolean;
  popular?: boolean;
  /** Hot offer: the price guests pay instead of `price` while the offer runs. */
  offerPrice?: number;
  tags?: Array<"vegetarian" | "spicy" | "gluten-free" | "nuts">;
  modifierGroups?: ModifierGroup[];
  /** What the dish contains, for the guests' allergy filter. */
  allergens?: Allergen[];
  /** The chef's note: where the recipe comes from, how it is made. */
  story?: LocalizedText;
  /** Short video of the dish (https link, e.g. a hosted MP4). */
  videoUrl?: string;
  /** Minutes the kitchen needs, for the guest's wait time. */
  prepMinutes?: number;
  /** A combo or set menu: the dishes it includes. */
  comboItemIds?: string[];
  /** Product barcode (EAN / UPC), for shops and pharmacies. */
  barcode?: string;
  /** Second photo for an A/B test: half the guests see it instead of `photo`. */
  photoB?: DishPhoto;
  /** Set by a running promotion (happy hour, end-of-day sale): its name, shown on the price. */
  promoLabel?: LocalizedText;
  /** When the dish joined the menu; missing on dishes from before this was kept. */
  addedAt?: string;
};

export type Allergen = "nuts" | "gluten" | "dairy" | "egg" | "sesame" | "fish";

export type MenuCategory = {
  id: string;
  name: LocalizedText;
  /** Short line shown on the category banner. */
  tagline?: LocalizedText;
  /** Banner photo of the category; otherwise a dish photo or the brand colours are used. */
  banner?: string;
};

/** Why a price in an imported menu needs a look: it is left empty unless the AI read it clearly. */
export type ImportPriceNote =
  /** No price is printed next to the dish. */
  | "missing"
  /** A price is printed but the AI could not read it with confidence. */
  | "unclear"
  /** Printed in a currency the app does not use. */
  | "other-currency"
  /** A bare number: the owner says whether the menu is in dollars or pounds. */
  | "ask-currency"
  /** Worked out from Lebanese pounds with the business's rate. */
  | "from-lbp";

export type MenuImportItem = {
  id: string;
  /** Ticked: goes on the menu when the owner publishes. */
  include: boolean;
  name: LocalizedText;
  description: LocalizedText;
  /** The menu had no description, so the AI wrote this one. */
  descriptionWritten: boolean;
  emoji: string;
  /** US dollars; null until it is known. */
  price: number | null;
  /** The price exactly as printed, for the owner to compare. */
  printedPrice: string;
  priceNote?: ImportPriceNote;
  /** The bare number read from the menu, while its currency is not known. */
  amount?: number;
};

export type MenuImportCategory = { id: string; name: LocalizedText; items: MenuImportItem[] };

export type MenuImportError =
  /** The AI is not set up on this server. */
  | "off"
  | "busy"
  /** The files are not a menu, or nothing could be read. */
  | "unreadable"
  /** More dishes than fit in one import. */
  | "too-long"
  /** The server restarted while reading. */
  | "interrupted"
  | "failed";

/** A menu read by the AI from photos or a PDF. Guests see none of it until the owner publishes it. */
export type MenuImport = {
  id: string;
  status: "reading" | "review" | "failed";
  startedAt: string;
  error?: MenuImportError;
  categories: MenuImportCategory[];
};

/** Kind of business. It sets the words the app uses (menu or products, table or counter) and the defaults. */
export type BusinessType = "restaurant" | "cafe" | "bakery" | "bar" | "pharmacy" | "retail" | "other";

/** What a subscription plan can switch on. The digital menu itself is always included. */
export type FeatureKey =
  | "ordering"
  | "payments"
  | "table_service"
  | "rewards"
  | "menu_3d"
  | "ai_menu_assistant"
  | "ai_business_assistant"
  | "custom_branding"
  | "reservations"
  | "pickup"
  | "promotions"
  | "gift_cards";

export type Plan = {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  /** US dollars. */
  monthlyPrice: number;
  yearlyPrice: number;
  features: FeatureKey[];
  /** Most tables (or counters) the business can have on this plan. */
  maxTables: number;
};

export type BillingCycle = "monthly" | "yearly";

export type SubscriptionPayment = {
  id: string;
  amount: number;
  cycle: BillingCycle;
  periodStart: string;
  periodEnd: string;
  paidAt: string;
  note?: string;
};

export type Subscription = {
  planId: string;
  cycle: BillingCycle;
  /** `trial` until the first payment, `active` once paid, `cancelled` stops renewing at the end of the paid period. */
  status: "trial" | "active" | "cancelled";
  trialEndsAt?: string;
  currentPeriodEnd?: string;
  startedAt: string;
  payments: SubscriptionPayment[];
};

/** What the business can use right now, worked out from its subscription. */
export type EntityAccess = {
  status: "trial" | "active" | "cancelled" | "expired" | "suspended";
  planId: string;
  planName: LocalizedText;
  cycle: BillingCycle;
  /** End of the trial or of the paid period. */
  endsAt?: string;
  daysLeft?: number;
  features: FeatureKey[];
  maxTables: number;
};

export type BrandFont = "modern" | "rounded" | "elegant";

/** The business's own look for its guest menu. */
export type Brand = {
  logo?: string;
  /** Wide photo at the top of the menu. */
  cover?: string;
  /** Buttons, highlights and headers. */
  primary: string;
  /** Badges, offers and small accents. */
  accent: string;
  /** Page background. */
  surface: string;
  font: BrandFont;
  /** The guest's opening screen: the dishes around the logo and the speciality of the house. */
  showcase?: BrandShowcase;
};

/** Chosen by the owner; left empty, the app picks from the dishes with cut-outs and the popular ones. */
export type BrandShowcase = {
  /** Up to 8 dishes turning around the logo, in order. */
  itemIds: string[];
  /** The dish shown big under the opening as the speciality of the house. */
  signatureId?: string;
};

export type EntityOwner = { name: string; email: string; phone?: string };

export type Restaurant = {
  slug: string;
  type: BusinessType;
  brand: Brand;
  /** Paused by the platform: guests see that the menu is unavailable. */
  suspended: boolean;
  createdAt: string;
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
  /** Extra services the owner switches on (see `VenueOptions`). */
  options: VenueOptions;
};

/** Owner switches for the extra guest services. */
export type VenueOptions = {
  /** Guests can order ahead and pick up at the counter. */
  pickup: boolean;
  /** Guests can book a table or a spot at an event. */
  reservations: boolean;
  /** Arguileh: guests can call for fresh coal. */
  coalService: boolean;
  /** Pharmacies: guests can send a prescription photo. */
  prescriptions: boolean;
  /** WhatsApp number guests can reach (international format). */
  whatsapp?: string;
  /** Table orders are sent to `whatsapp` by the guest, instead of straight to the orders board (see lib/whatsapp-order.ts). */
  whatsappOrders?: boolean;
  /** Google review page: happy guests are invited to post there. */
  googleReviewUrl?: string;
  stampCard: StampCardSettings;
  /** Whish account guests send money to by hand, until a Whish merchant connection exists. */
  whish?: WhishAccount;
  /** "While you wait" mini games on the menu and order pages. */
  games: GameSettings;
  /** How takeaway works here; missing = the defaults in lib/takeaway-rules.ts. */
  takeaway?: TakeawaySettings;
};

/** The owner's takeaway rules. Times are Beirut time. */
export type TakeawaySettings = {
  /** Minutes the kitchen needs: the earliest pick-up time is now plus this. */
  prepMinutes: number;
  /** Minutes between the pick-up times guests can choose. */
  slotMinutes: 15 | 30;
  /** Takeaway hours ("HH:MM"); missing = any time. */
  hours?: { from: string; to: string };
  /** Stopped for now (a rush, out of stock): guests can still read the menu and dine in. */
  paused: boolean;
  /** Smallest takeaway order, in USD. */
  minOrder?: number;
  /** Where and how to collect, shown to the guest ("Side door on Armenia Street"). */
  instructions?: string;
  /** Guests can ask for the order to be brought out to their car. */
  curbside: boolean;
};

/** The business's Whish account, shown to guests who pay with Whish. */
export type WhishAccount = {
  /** International format, e.g. +96170123456. */
  number: string;
  /** Name on the Whish account, so guests know they send to the right place. */
  name?: string;
  /** Photo of the business's Whish QR code. */
  qr?: string;
};

export type GameId = "falafel-hop" | "olive-trail" | "souk-dash" | "kaak-stack";

export type GameSettings = {
  enabled: boolean;
  /** A score in any game at or above this wins one stamp on the stamp card; none = no prize. */
  stampScore?: number;
};

/** "Buy 5, the 6th is free": one stamp per paid visit. */
export type StampCardSettings = {
  enabled: boolean;
  /** Stamps needed for the reward. */
  stampsNeeded: number;
  /** The reward is a free dish from these categories. */
  categoryIds: string[];
};

/** Any business on the platform (restaurant, coffee shop, pharmacy…). */
export type Entity = Restaurant;

/** The business as guests and owners receive it: its current access, without private platform data. */
export type PublicEntity = Restaurant & {
  access: EntityAccess;
  /** Guests can get the Wi-Fi with their number. The network and its password come only from the sign-in (see lib/wifi.ts). */
  wifi?: boolean;
};

/** What the platform keeps about a business, besides its menu: owner and subscription. Super admin only. */
export type EntityAccount = {
  owner: EntityOwner;
  subscription: Subscription;
  /** Code other businesses sign up with; the referrer gets a free month when they first pay. */
  referralCode: string;
  /** Slug of the business that referred this one. */
  referredBy?: string;
  referralRewarded?: boolean;
  /** Signed up on their own from the public sign-up page. */
  selfSignup?: boolean;
};

export type BillLine = {
  id: string;
  /** Who ordered it, when the table ordered together from several phones. */
  guestId?: string;
  guestName?: string;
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

/** An order to collect at the counter instead of a table order. */
export type PickupInfo = {
  name: string;
  phone: string;
  /** Short code the guest shows at the counter. */
  code: string;
  /** Pick-up time asked for (ISO); none = as soon as possible. */
  at?: string;
  /** Bring it to the car: how to spot it ("White Kia, 123456"). */
  car?: string;
  /** When the guest said they are outside, waiting in the car. */
  arrivedAt?: string;
};

/** Paid at the counter in cash, or sent by hand with Whish and confirmed by the owner. */
export type OrderPaymentChoice = {
  method: "cash" | "whish";
  /** `unpaid` until the guest says they sent it; then the owner confirms or rejects it. */
  status: "unpaid" | "awaiting" | "confirmed" | "rejected";
  /** Short code the guest writes in the Whish note, so the owner can match the transfer. */
  reference: string;
  sentAt?: string;
  decidedAt?: string;
};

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
  /** Minutes the kitchen expects to need, worked out when the order is placed. */
  etaMinutes?: number;
  /** Table 0 orders are pick-up (takeaway) orders. */
  pickup?: PickupInfo;
  /** Takeaway orders: how the guest pays. */
  payment?: OrderPaymentChoice;
  /** Set by the guest's phone, so an order resent after a lost reply is not placed twice. */
  clientId?: string;
  /** Placed from the business's public menu link (Instagram, WhatsApp) rather than a table QR code. */
  fromLink?: boolean;
  /** Sent by the guest on WhatsApp: not on the bill until the staff accept it. */
  whatsapp?: WhatsappOrderInfo;
};

export type WhatsappOrderInfo = {
  /** Also written in the WhatsApp message, to match the two. */
  code: string;
  /** Who ordered each line, in the order of `lines`, for the bill. */
  guests: Array<{ guestId?: string; guestName?: string }>;
  /** When the staff accepted it. */
  confirmedAt?: string;
};

export type SplitMode = "full" | "equal" | "items" | "custom";

export type PaymentMethod = "card" | "apple_pay" | "google_pay" | "wallet" | "whish" | "omt" | "cash";

/** Cash given at the table, in dollars and/or Lebanese pounds, and the change to give back. */
export type CashDetails = { usd: number; lbp: number; changeUsd: number; changeLbp: number };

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
  /** The waiter serving the table: the tip goes to them. */
  staffId?: string;
  cash?: CashDetails;
};

/** A reward code applied to a bill. `amount` is worked out when the bill is summarised. */
export type BillDiscount = {
  id: string;
  voucherId: string;
  code: string;
  kind: VoucherKind | "gift";
  label: LocalizedText;
  /** Fixed amount (free dish), or a percentage of the dishes on the bill. */
  amount?: number;
  percent?: number;
  lineId?: string;
};

/** A table payment the guest sent by hand with Whish; it counts once the owner confirms it. */
export type PendingPayment = {
  id: string;
  /** Short code the guest writes in the Whish note. */
  reference: string;
  method: "whish";
  amount: number;
  tip: number;
  total: number;
  splitMode: SplitMode;
  lines?: Array<{ lineId: string; quantity: number }>;
  /** `unsent` until the guest says they sent it; only `awaiting` ones are held back from the bill. */
  status: "unsent" | "awaiting" | "confirmed" | "rejected";
  createdAt: string;
  sentAt?: string;
  decidedAt?: string;
  /** The payment recorded when the owner confirmed it. */
  paymentId?: string;
};

export type Bill = {
  id: string;
  table: number;
  status: "open" | "paid";
  guests: number;
  lines: BillLine[];
  discounts: BillDiscount[];
  payments: Payment[];
  /** Whish payments waiting for the owner's confirmation. */
  pending?: PendingPayment[];
  openedAt: string;
  closedAt?: string;
};

export type Review = {
  id: string;
  table: number;
  rating: number;
  comment?: string;
  createdAt: string;
  staffId?: string;
  /** The guest's rating of their waiter. */
  staffRating?: number;
};

export type BillSummary = {
  /** Dishes before reward discounts. */
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  remaining: number;
  tips: number;
  /** Whish payments sent but not confirmed yet (amount without tip). */
  awaiting: number;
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
  restaurant: PublicEntity;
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
    /** New pick-up orders and prescriptions. */
    inbox: number;
    /** Bookings waiting for the owner's answer. */
    pendingBookings: number;
    /** Whish payments the owner still has to confirm. */
    whishToConfirm: number;
  };
  /** Whish payments the guests say they sent, oldest first. */
  whish: WhishToConfirm[];
};

/** One Whish transfer for the owner to check in their Whish app. */
export type WhishToConfirm = {
  id: string;
  kind: "bill" | "order";
  table: number;
  orderNumber?: number;
  name?: string;
  total: number;
  reference: string;
  sentAt: string;
};

/** How the guest is told to pay with Whish. v1 is "manual": send to the number, the owner confirms. */
export type WhishInstructions = {
  mode: "manual";
  number: string;
  name?: string;
  qr?: string;
  amount: number;
  reference: string;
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

export type VoucherKind = "welcome" | "birthday" | "friend" | "friend_thanks" | "stamp";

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

export type MessageKind = "welcome" | "extension" | "birthday" | "birthday_extension" | "friend_thanks" | "stamp" | "back_in_stock" | "gift";

/** A WhatsApp / SMS message waiting to be sent to a customer. */
export type OutboxMessage = {
  id: string;
  /** Rewards member; other messages (back in stock, gift cards) carry `to` instead. */
  customerId?: string;
  to?: { name: string; phone: string };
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

/** The owner's guest Wi-Fi. Private: never part of `PublicEntity`. */
export type WifiSettings = {
  enabled: boolean;
  network: string;
  /** Empty for a network without one. */
  password: string;
};

/** A number left to get the Wi-Fi. Not a rewards member, and not checked with a code. */
export type WifiGuest = {
  id: string;
  /** International format, e.g. +96170123456. */
  phone: string;
  locale: Locale;
  /** Table of the last visit. */
  table: number;
  visits: number;
  firstAt: string;
  lastAt: string;
  /** When they agreed to receive offers. Missing: they only wanted the Wi-Fi. */
  offersAt?: string;
};

/** How a guest gets online once they gave their number. */
export type WifiAccess = { kind: "password"; network: string; password: string };

export type WifiData = {
  settings: WifiSettings;
  /** `name`: the rewards member with the same number. */
  guests: Array<WifiGuest & { name?: string }>;
};

export type ServiceRequestType = "waiter" | "bill" | "cake" | "coal";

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

export type Staff = {
  id: string;
  name: string;
  /** Tables this person serves (waiters only). */
  tables: number[];
  /** On shift: tips and ratings of their tables go to them. Signing in is separate, see `login`. */
  active: boolean;
  /** Missing on people added before staff logins existed: they are waiters. */
  role?: StaffRole;
  /** Missing until the owner gives them a login (see lib/staff-login.ts). */
  login?: StaffLogin;
};

/** What a staff login may see and do is in lib/staff-board.ts. */
export type StaffRole = "waiter" | "kitchen";

/** Never sent to a browser: the owner sees `StaffView`. */
export type StaffLogin = {
  /** What they type to sign in, unique within the business. */
  username: string;
  codeHash: string;
  enabled: boolean;
  /** Part of every session of this login. A new value signs all of them out at once. */
  sessionKey: string;
  lastSignInAt?: string;
};

export type StaffView = Omit<Staff, "role" | "login"> & {
  role: StaffRole;
  login: Pick<StaffLogin, "username" | "enabled" | "lastSignInAt"> | null;
  tipsToday: number;
  tipsTotal: number;
  ratings: number;
  averageRating: number | null;
};

/** An order as staff see it: no prices, no payment, no customer details, and no id (guest pages open orders by id). */
export type StaffOrder = {
  number: number;
  table: number;
  status: OrderStatus;
  lines: Array<Pick<OrderLine, "name" | "modifiers" | "quantity" | "note">>;
  createdAt: string;
  /** Takeaway: the code the guest shows, and the pick-up time they chose. */
  takeaway?: { code: string; at?: string };
};

export type StaffCall = Pick<ServiceRequest, "id" | "table" | "type" | "personName" | "timing" | "note" | "createdAt">;

/** A table's bill as its waiter needs it: what to bring, what is left to pay, and cash to collect. */
export type StaffTable = {
  table: number;
  bill: {
    status: Bill["status"];
    lines: Array<Pick<BillLine, "id" | "name" | "modifiers" | "quantity" | "unitPrice" | "guestName">>;
    discount: number;
    total: number;
    paid: number;
    remaining: number;
    /** Whish payments the owner still has to confirm. */
    awaiting: number;
    cash: Array<{ id: string; total: number; change: number; createdAt: string }>;
  } | null;
};

/** Everything the staff screen shows, already limited to the person's role. */
export type StaffBoard = {
  place: { name: LocalizedText; logo?: string };
  me: { name: string; role: StaffRole };
  orders: StaffOrder[];
  /** Waiters only. */
  floor?: { myTables: number[]; tipsToday: number; lbpRate: number; calls: StaffCall[]; tables: StaffTable[] };
};

export type PromotionTarget = { kind: "all" } | { kind: "categories"; ids: string[] } | { kind: "items"; ids: string[] };

/** A scheduled discount: happy hour on slow afternoons, an end-of-day sale… */
export type Promotion = {
  id: string;
  name: LocalizedText;
  percent: number;
  target: PromotionTarget;
  /** Days of the week it runs (0 = Sunday). */
  days: number[];
  /** Hours it runs, e.g. 15 to 18 (end not included). */
  startHour: number;
  endHour: number;
  active: boolean;
  /** End-of-day sale: pick-up only, shown on the Discover page. */
  kind: "happy_hour" | "end_of_day";
  createdAt: string;
};

export type PromotionSuggestion = {
  name: LocalizedText;
  percent: number;
  days: number[];
  startHour: number;
  endHour: number;
  reason: LocalizedText;
  source: "ai" | "data";
};

export type VenueEvent = {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  startsAt: string;
  /** Places that can be booked; 0 = no limit. */
  capacity: number;
  /** Per person, US dollars; 0 = free entry. */
  price: number;
  photo?: string;
  createdAt: string;
};

export type ReservationStatus = "pending" | "confirmed" | "declined" | "cancelled" | "seated";

export type Reservation = {
  id: string;
  name: string;
  phone: string;
  people: number;
  at: string;
  note?: string;
  eventId?: string;
  status: ReservationStatus;
  /** Short code the guest keeps to check or cancel. */
  code: string;
  createdAt: string;
};

export type PrescriptionRequest = {
  id: string;
  name: string;
  phone: string;
  note?: string;
  photo: string;
  status: "new" | "ready" | "done";
  createdAt: string;
};

export type StockAlert = {
  id: string;
  itemId: string;
  name: string;
  phone: string;
  locale: Locale;
  createdAt: string;
  notifiedAt?: string;
};

export type GiftCard = {
  id: string;
  code: string;
  amount: number;
  balance: number;
  fromName: string;
  toName: string;
  toPhone?: string;
  message?: string;
  method: PaymentMethod;
  createdAt: string;
};

/** What anyone holding a gift code may see. */
export type PublicGiftCard = Pick<GiftCard, "code" | "amount" | "balance" | "fromName" | "toName" | "message" | "createdAt">;

export type AbVariant = "a" | "b";

export type AbStats = Record<AbVariant, { views: number; orders: number }>;

/** One line someone at the table put in the shared table cart. */
export type TableCartLine = {
  id: string;
  guestId: string;
  guestName: string;
  itemId: string;
  quantity: number;
  optionIds: string[];
  note?: string;
  addedAt: string;
};

export type StampStatus = { stamps: number; stampsNeeded: number; rewardCode?: string };

/** A business on the Discover page. */
export type DiscoverEntry = {
  slug: string;
  type: BusinessType;
  name: LocalizedText;
  tagline: LocalizedText;
  address: LocalizedText;
  logo?: string;
  cover?: string;
  primary: string;
  offers: Array<{ itemId: string; name: LocalizedText; price: number; offerPrice: number; photo?: string; promoLabel?: LocalizedText }>;
  events: Array<Pick<VenueEvent, "id" | "title" | "startsAt" | "price">>;
  pickup: boolean;
  reservations: boolean;
  giftCards: boolean;
};

export type GrowthData = {
  promotions: Promotion[];
  activePromotionIds: string[];
  giftCards: GiftCard[];
  abTests: Array<{ itemId: string; name: LocalizedText; photo?: string; photoB?: string; stats: AbStats }>;
  stamps: { members: number; stampsGiven: number; rewardsEarned: number };
  referral: { code: string; referred: Array<{ name: LocalizedText; status: string; rewarded: boolean }> };
  /** 4-5 stars are invited to Google when a review link is set; 1-3 stars stay private. */
  reviews: { total: number; happy: number; unhappy: number; googleInvites: number };
};

/** How many times guests opened each dish, by Beirut day ("YYYY-MM-DD") and dish id. Counts only: nothing says who. */
export type DishViews = {
  /** When counting started for this business: its first opened dish. */
  since: string;
  days: Record<string, Record<string, number>>;
};

/** How far back the insights page looks: a week, 30 days or 13 weeks. Today is included. */
export type InsightsPeriod = 7 | 30 | 91;

export type InsightsDish = ItemSales & {
  /** Orders with this dish, however many portions. */
  orders: number;
  /** Still on the menu. */
  onMenu: boolean;
};

/** The owner's insights page (see lib/insights.ts). Days are Beirut days, "YYYY-MM-DD". */
export type InsightsData = {
  period: InsightsPeriod;
  updatedAt: string;
  today: string;
  /** The first day counted: the start of the period, or the first order ever when that is later. */
  from: string;
  totals: {
    orders: number;
    sales: number;
    averageOrder: number;
    /** Over full days only (today isn't over); null on the first day. */
    ordersPerDay: number | null;
  };
  /** The same length of time just before; null when the business has no orders that old. */
  previous: { orders: number; sales: number; averageOrder: number } | null;
  /** Orders per day, or per week for the longest period. */
  chart: Array<{ from: string; to: string; orders: number; sales: number }>;
  /** Orders in each hour of the day, 0 to 23. */
  hours: number[];
  /** Average orders on each weekday (0 = Sunday), over full days; null until there are two weeks of them. */
  weekdays: number[] | null;
  /** Null until there are enough orders to say. */
  busiestHour: number | null;
  best: InsightsDish[];
  /** Null until there are enough days and orders to call a dish slow. */
  slow: { dishes: InsightsDish[]; newDishes: number; soldOut: number } | null;
  /** Orders and days needed before `slow` and `busiestHour` say anything. */
  needed: { orders: number; days: number };
  opened: {
    /** Null until a guest opens a dish. */
    since: string | null;
    /** Dishes opened in the period, all together. */
    total: number;
    /** Opened often and rarely ordered, most opened first. */
    dishes: Array<{ itemId: string; name: LocalizedText; emoji: string; opened: number; orders: number }>;
  };
  /** Orders sent on WhatsApp that the staff didn't confirm: not in any figure here. */
  unconfirmed: number;
};
