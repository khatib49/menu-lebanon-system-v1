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

export type MenuItem = {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  price: number;
  emoji: string;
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
  categories: MenuCategory[];
  items: MenuItem[];
};

export type BillLine = {
  id: string;
  itemId: string;
  name: LocalizedText;
  modifiers: LocalizedText[];
  unitPrice: number;
  quantity: number;
  paidQuantity: number;
  note?: string;
  orderedAt: string;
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

export type Bill = {
  id: string;
  table: number;
  status: "open" | "paid";
  guests: number;
  lines: BillLine[];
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

export type DashboardData = {
  restaurant: Restaurant;
  tables: TableState[];
  payments: Payment[];
  reviews: Review[];
  stats: {
    salesToday: number;
    tipsToday: number;
    paymentsToday: number;
    averageRating: number | null;
    openTables: number;
    outstanding: number;
  };
};
