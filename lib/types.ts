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

/** Shape family used to build a dish's 3D model. */
export type DishKind =
  | "dip"
  | "salad"
  | "balls"
  | "fries"
  | "pastries"
  | "flatbread"
  | "skewers"
  | "wrap"
  | "cake"
  | "pudding"
  | "glass"
  | "coffee";

export type DishModel = {
  kind: DishKind;
  /** Main food colour, then an accent colour (hex). */
  colors: [string, string];
};

export type MenuItem = {
  id: string;
  categoryId: string;
  name: LocalizedText;
  description: LocalizedText;
  ingredients: LocalizedText;
  price: number;
  emoji: string;
  model: DishModel;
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
