import { dishMedia } from "./dish-media";
import { addDaysIso, addPeriod, defaultBrand, defaultOptions } from "./platform";
import type { Allergen, BusinessType, EntityAccount, LocalizedText, MenuItem, ModifierGroup, Restaurant } from "./types";

/** The sample restaurant with full demo data (history, customers, open tables). */
export const DEMO_SLUG = "beit-beirut";

const spiceLevel: ModifierGroup = {
  id: "spice",
  name: { ar: "درجة الحرّ", en: "Spice level" },
  required: true,
  multiple: false,
  options: [
    { id: "mild", name: { ar: "عادي", en: "Mild" }, priceDelta: 0 },
    { id: "medium", name: { ar: "وسط", en: "Medium" }, priceDelta: 0 },
    { id: "hot", name: { ar: "حار", en: "Hot" }, priceDelta: 0 },
  ],
};

const sandwichExtras: ModifierGroup = {
  id: "extras",
  name: { ar: "إضافات", en: "Extras" },
  required: false,
  multiple: true,
  options: [
    { id: "garlic", name: { ar: "ثوم إضافي", en: "Extra garlic" }, priceDelta: 0.5 },
    { id: "fries", name: { ar: "بطاطا داخل الساندويش", en: "Fries inside" }, priceDelta: 1 },
    { id: "pickles", name: { ar: "كبيس", en: "Pickles" }, priceDelta: 0 },
  ],
};

const portion: ModifierGroup = {
  id: "portion",
  name: { ar: "الحجم", en: "Portion" },
  required: true,
  multiple: false,
  options: [
    { id: "regular", name: { ar: "عادي", en: "Regular" }, priceDelta: 0 },
    { id: "large", name: { ar: "كبير", en: "Large" }, priceDelta: 3 },
  ],
};

/** Dishes cut out of their own photos (public/images/beit-beirut/cutouts), for the opening screen's ring around the logo. */
const cutouts = ["mixed-grill", "hummus", "knefeh", "kafta", "moutabal", "shawarma-chicken"];

/** Demo restaurant used until a real backend is connected. */
export function createDemoRestaurant(): Restaurant {
  const restaurant: Restaurant = {
    slug: DEMO_SLUG,
    type: "restaurant",
    brand: {
      ...defaultBrand("restaurant"),
      logo: "/images/beit-beirut/logo.png",
      cover: "/photos/mixed-grill.jpg",
      showcase: { itemIds: cutouts, signatureId: "kafta" },
    },
    suspended: false,
    createdAt: "2026-08-01T09:00:00.000Z",
    name: { ar: "بيت بيروت", en: "Beit Beirut" },
    tagline: { ar: "مطبخ لبناني بيتي", en: "Lebanese home kitchen" },
    address: { ar: "مار مخايل، بيروت", en: "Mar Mikhael, Beirut" },
    lbpRate: 89500,
    vatPercent: 11,
    tipPresets: [0, 5, 10, 15],
    tableCount: 12,
    rewards: {
      appetizerCategoryIds: ["cold-mezze", "hot-mezze"],
      dessertCategoryIds: ["desserts"],
      validDays: 14,
      extensionDays: 7,
      birthdayWindowDays: 7,
      friendPercent: 20,
    },
    categories: [
      { id: "cold-mezze", name: { ar: "مازة باردة", en: "Cold mezze" }, tagline: { ar: "طازة ومنعشة", en: "Fresh and zesty" }, banner: "/photos/fattoush.jpg" },
      { id: "hot-mezze", name: { ar: "مازة سخنة", en: "Hot mezze" }, tagline: { ar: "مقرمشة وسخنة", en: "Crispy and hot" }, banner: "/photos/kibbeh.jpg" },
      { id: "manakish", name: { ar: "مناقيش", en: "Manakish" }, tagline: { ar: "من الفرن عالطاولة", en: "Straight from the oven" }, banner: "/photos/zaatar.jpg" },
      { id: "grills", name: { ar: "مشاوي", en: "Grills" }, tagline: { ar: "على الفحم", en: "Over charcoal" }, banner: "/photos/mixed-grill.jpg" },
      { id: "sandwiches", name: { ar: "سندويشات", en: "Sandwiches" }, tagline: { ar: "عالسريع وطيبة", en: "Quick and tasty" }, banner: "/photos/shawarma-chicken.jpg" },
      { id: "desserts", name: { ar: "حلويات", en: "Desserts" }, tagline: { ar: "ختمها بحلو", en: "Finish on something sweet" }, banner: "/photos/knefeh.jpg" },
      { id: "drinks", name: { ar: "مشروبات", en: "Drinks" }, tagline: { ar: "باردة وسخنة", en: "Cold and hot" }, banner: "/photos/lemonade.jpg" },
    ],
    items: [
      {
        id: "hummus",
        categoryId: "cold-mezze",
        name: { ar: "حمّص", en: "Hummus" },
        description: { ar: "حمّص بالطحينة وزيت الزيتون", en: "Chickpeas, tahini, lemon and olive oil" },
        ingredients: { ar: "حمص، طحينة، حامض، ثوم، زيت زيتون", en: "chickpeas, tahini, lemon juice, garlic, olive oil" },
        price: 5,
        emoji: "🥣",
        available: true,
        popular: true,
        tags: ["vegetarian", "gluten-free"],
      },
      {
        id: "tabbouleh",
        categoryId: "cold-mezze",
        name: { ar: "تبّولة", en: "Tabbouleh" },
        description: { ar: "بقدونس، برغل، بندورة وحامض", en: "Parsley, bulgur, tomato and lemon" },
        ingredients: { ar: "بقدونس، برغل، بندورة، بصل، نعنع، حامض، زيت زيتون", en: "parsley, bulgur wheat, tomato, onion, mint, lemon juice, olive oil" },
        price: 6,
        emoji: "🥗",
        available: true,
        popular: true,
        tags: ["vegetarian"],
      },
      {
        id: "fattoush",
        categoryId: "cold-mezze",
        name: { ar: "فتّوش", en: "Fattoush" },
        description: { ar: "خضار موسمية مع خبز محمّص ودبس رمّان", en: "Seasonal greens, toasted bread, pomegranate molasses" },
        ingredients: { ar: "خس، بندورة، خيار، فجل، خبز محمص، سماق، دبس رمان", en: "lettuce, tomato, cucumber, radish, toasted pita, sumac, pomegranate molasses" },
        price: 6,
        emoji: "🥬",
        available: true,
        tags: ["vegetarian"],
      },
      {
        id: "moutabal",
        categoryId: "cold-mezze",
        name: { ar: "متبّل", en: "Moutabal" },
        description: { ar: "باذنجان مشوي مع طحينة", en: "Smoky eggplant with tahini" },
        ingredients: { ar: "باذنجان مشوي، طحينة، لبن، ثوم، حامض", en: "roasted eggplant, tahini, yoghurt, garlic, lemon juice" },
        price: 5.5,
        emoji: "🍆",
        available: true,
        tags: ["vegetarian", "gluten-free"],
      },
      {
        id: "kibbeh",
        categoryId: "hot-mezze",
        name: { ar: "كبّة مقلية", en: "Fried kibbeh" },
        description: { ar: "٤ قطع محشوة لحمة وصنوبر", en: "4 pieces stuffed with meat and pine nuts" },
        ingredients: { ar: "برغل، لحم غنم مفروم، بصل، صنوبر، بهارات", en: "bulgur wheat, minced lamb, onion, pine nuts, seven spices" },
        price: 7,
        emoji: "🧆",
        available: true,
        popular: true,
        tags: ["nuts"],
      },
      {
        id: "batata-harra",
        categoryId: "hot-mezze",
        name: { ar: "بطاطا حرّة", en: "Batata harra" },
        description: { ar: "بطاطا مع كزبرة وثوم وفليفلة", en: "Potatoes with coriander, garlic and chili" },
        ingredients: { ar: "بطاطا، كزبرة، ثوم، فليفلة حارة، حامض", en: "potatoes, coriander, garlic, chili, lemon juice" },
        price: 5,
        emoji: "🥔",
        available: true,
        tags: ["vegetarian", "spicy"],
        modifierGroups: [spiceLevel],
      },
      {
        id: "sambousek",
        categoryId: "hot-mezze",
        name: { ar: "سمبوسك جبنة", en: "Cheese sambousek" },
        description: { ar: "٥ قطع", en: "5 pieces" },
        ingredients: { ar: "عجين، جبنة عكاوي، بقدونس", en: "pastry dough, akkawi cheese, parsley" },
        price: 6,
        emoji: "🥟",
        available: true,
        tags: ["vegetarian"],
      },
      {
        id: "zaatar",
        categoryId: "manakish",
        name: { ar: "منقوشة زعتر", en: "Zaatar manousheh" },
        description: { ar: "زعتر وزيت زيتون على الصاج", en: "Thyme and olive oil on saj bread" },
        ingredients: { ar: "عجين، زعتر، سمسم، سماق، زيت زيتون", en: "dough, thyme, sesame, sumac, olive oil" },
        price: 3,
        emoji: "🫓",
        available: true,
        popular: true,
        tags: ["vegetarian"],
      },
      {
        id: "cheese-manousheh",
        categoryId: "manakish",
        name: { ar: "منقوشة جبنة", en: "Cheese manousheh" },
        description: { ar: "جبنة عكّاوي وقشقوان", en: "Akkawi and kashkaval cheese" },
        ingredients: { ar: "عجين، جبنة عكاوي، قشقوان", en: "dough, akkawi cheese, kashkaval cheese" },
        price: 4.5,
        emoji: "🧀",
        available: true,
        tags: ["vegetarian"],
      },
      {
        id: "lahm-baajine",
        categoryId: "manakish",
        name: { ar: "لحم بعجين", en: "Lahm bi ajine" },
        description: { ar: "لحمة مفرومة، بندورة وبصل", en: "Minced meat, tomato and onion" },
        ingredients: { ar: "عجين، لحم مفروم، بندورة، بصل، دبس رمان", en: "dough, minced meat, tomato, onion, pomegranate molasses" },
        price: 5,
        emoji: "🍕",
        available: true,
      },
      {
        id: "mixed-grill",
        categoryId: "grills",
        name: { ar: "مشاوي مشكّلة", en: "Mixed grill" },
        description: { ar: "شيش طاووق، كفتة ولحم مع بطاطا وثوم", en: "Shish taouk, kafta and lamb with fries and garlic" },
        ingredients: { ar: "دجاج، كفتة، لحم غنم، بطاطا، ثوم، خبز", en: "chicken, kafta, lamb, fries, garlic sauce, bread" },
        price: 18,
        offerPrice: 15,
        emoji: "🍢",
        available: true,
        popular: true,
        modifierGroups: [portion],
      },
      {
        id: "shish-taouk",
        categoryId: "grills",
        name: { ar: "شيش طاووق", en: "Shish taouk" },
        description: { ar: "دجاج متبّل مشوي على الفحم", en: "Charcoal-grilled marinated chicken" },
        ingredients: { ar: "صدر دجاج، لبن، ثوم، حامض، بهارات", en: "chicken breast, yoghurt, garlic, lemon, spices" },
        price: 13,
        emoji: "🍗",
        available: true,
        modifierGroups: [portion],
      },
      {
        id: "kafta",
        categoryId: "grills",
        name: { ar: "كفتة مشوية", en: "Grilled kafta" },
        description: { ar: "لحمة مع بقدونس وبصل", en: "Minced meat with parsley and onion" },
        ingredients: { ar: "لحم مفروم، بقدونس، بصل، بهارات", en: "minced beef and lamb, parsley, onion, spices" },
        price: 14,
        emoji: "🥩",
        available: true,
      },
      {
        id: "shawarma-chicken",
        categoryId: "sandwiches",
        name: { ar: "شاورما دجاج", en: "Chicken shawarma" },
        description: { ar: "مع ثوم وكبيس", en: "With garlic sauce and pickles" },
        ingredients: { ar: "دجاج متبل، خبز، ثوم، كبيس، بطاطا", en: "marinated chicken, pita, garlic sauce, pickles, fries" },
        price: 5,
        emoji: "🌯",
        available: true,
        popular: true,
        modifierGroups: [sandwichExtras],
      },
      {
        id: "falafel",
        categoryId: "sandwiches",
        name: { ar: "فلافل", en: "Falafel" },
        description: { ar: "مع طحينة وخضار", en: "With tahini and vegetables" },
        ingredients: { ar: "فلافل (حمص وفول)، طحينة، بندورة، بقدونس، كبيس", en: "falafel (chickpeas and fava beans), tahini, tomato, parsley, pickles" },
        price: 3.5,
        emoji: "🥙",
        available: true,
        tags: ["vegetarian"],
        modifierGroups: [sandwichExtras],
      },
      {
        id: "knefeh",
        categoryId: "desserts",
        name: { ar: "كنافة بالجبن", en: "Knefeh" },
        description: { ar: "بالكعكة والقطر", en: "Cheese knefeh in sesame bread with syrup" },
        ingredients: { ar: "سميد، جبنة عكاوي، قطر، كعكة بالسمسم", en: "semolina, akkawi cheese, sugar syrup, sesame bread" },
        price: 5,
        offerPrice: 4,
        emoji: "🍰",
        available: true,
        popular: true,
      },
      {
        id: "mouhalabieh",
        categoryId: "desserts",
        name: { ar: "مهلبية", en: "Mouhalabieh" },
        description: { ar: "بماء الزهر والفستق", en: "Milk pudding with orange blossom and pistachio" },
        ingredients: { ar: "حليب، نشاء، سكر، ماء الزهر، فستق حلبي", en: "milk, starch, sugar, orange blossom water, pistachio" },
        price: 4,
        emoji: "🍮",
        available: true,
        tags: ["nuts", "gluten-free"],
      },
      {
        id: "lemonade",
        categoryId: "drinks",
        name: { ar: "ليموناضة بالنعنع", en: "Mint lemonade" },
        description: { ar: "طازجة", en: "Freshly squeezed" },
        ingredients: { ar: "حامض، سكر، نعنع، ثلج", en: "lemon, sugar, mint, ice" },
        price: 3.5,
        offerPrice: 2.5,
        emoji: "🍋",
        available: true,
      },
      {
        id: "jallab",
        categoryId: "drinks",
        name: { ar: "جلّاب", en: "Jallab" },
        description: { ar: "مع صنوبر وزبيب", en: "With pine nuts and raisins" },
        ingredients: { ar: "دبس تمر، عنب، ماء الورد، صنوبر، زبيب", en: "date and grape molasses, rose water, pine nuts, raisins" },
        price: 4,
        emoji: "🥤",
        available: true,
        tags: ["nuts"],
      },
      {
        id: "ayran",
        categoryId: "drinks",
        name: { ar: "عيران", en: "Ayran" },
        description: { ar: "لبن مملّح بارد", en: "Chilled salted yoghurt drink" },
        ingredients: { ar: "لبن، ماء، ملح", en: "yoghurt, water, salt" },
        price: 2,
        emoji: "🥛",
        available: true,
      },
      {
        id: "coffee",
        categoryId: "drinks",
        name: { ar: "قهوة لبنانية", en: "Lebanese coffee" },
        description: { ar: "مع هال", en: "With cardamom" },
        ingredients: { ar: "بن عربي، هال، سكر حسب الطلب", en: "Arabic coffee, cardamom, sugar on request" },
        price: 2.5,
        emoji: "☕",
        available: true,
      },
    ],
    options: {
      ...defaultOptions("restaurant"),
      pickup: true,
      reservations: true,
      coalService: true,
      whatsapp: "+96170000001",
      googleReviewUrl: "https://g.page/r/beit-beirut-demo/review",
      stampCard: { enabled: true, stampsNeeded: 6, categoryIds: ["desserts"] },
      whish: { number: "+96170000001", name: "Beit Beirut" },
      games: { enabled: true, stampScore: 15 },
    },
  };
  // Real photos (and 3D plates made from them) for the sample dishes; see lib/dish-media.ts.
  restaurant.items = restaurant.items.map((item) => ({
    ...item,
    ...dishMedia[item.id],
    ...(cutouts.includes(item.id) ? { cutout: `/images/beit-beirut/cutouts/${item.id}.png` } : {}),
    ...demoDetails[item.id],
  }));
  restaurant.items.push(
    {
      id: "mezze-for-two",
      categoryId: "cold-mezze",
      name: { ar: "مازة لشخصين", en: "Mezze for two" },
      description: { ar: "حمّص، تبولة، كبة وبطاطا حرّة", en: "Hummus, tabbouleh, kibbeh and batata harra" },
      ingredients: { ar: "", en: "" },
      price: 19,
      emoji: "🥙",
      photo: dishMedia.hummus?.photo,
      available: true,
      comboItemIds: ["hummus", "tabbouleh", "kibbeh", "batata-harra"],
      allergens: ["sesame", "gluten"],
      prepMinutes: 12,
    },
    {
      id: "arguileh",
      categoryId: "drinks",
      name: { ar: "أركيلة", en: "Arguileh" },
      description: { ar: "تفاحتين أو عنب ونعنع", en: "Double apple or grape and mint" },
      ingredients: { ar: "", en: "" },
      price: 10,
      emoji: "💨",
      available: true,
      prepMinutes: 8,
    },
  );
  return restaurant;
}

/** Allergens, kitchen times and the chef's stories of the sample dishes. */
const demoDetails: Record<string, Partial<MenuItem>> = {
  hummus: {
    allergens: ["sesame"],
    prepMinutes: 5,
    story: {
      ar: "وصفة تيتا سلمى: الحمّص منقوع ليلة كاملة ومطحون سخن مع طحينة من بعقلين.",
      en: "Teta Salma's recipe: chickpeas soaked overnight, blended warm with tahini from Baakline.",
    },
  },
  tabbouleh: { allergens: ["gluten"], prepMinutes: 6 },
  fattoush: { allergens: ["gluten"], prepMinutes: 6 },
  moutabal: { allergens: ["sesame"], prepMinutes: 5 },
  kibbeh: { allergens: ["gluten", "nuts"], prepMinutes: 10 },
  "batata-harra": { prepMinutes: 9 },
  sambousek: { allergens: ["gluten", "dairy"], prepMinutes: 10 },
  zaatar: { allergens: ["gluten", "sesame"], prepMinutes: 8 },
  "cheese-manousheh": { allergens: ["gluten", "dairy"], prepMinutes: 8 },
  "lahm-baajine": { allergens: ["gluten"], prepMinutes: 9 },
  "mixed-grill": {
    allergens: [],
    prepMinutes: 20,
    story: {
      ar: "مشاوي على فحم السنديان، متبّلة من الصبح باللبن والثوم والبهارات السبعة.",
      en: "Grilled over oak charcoal, marinated since morning in yoghurt, garlic and seven spices.",
    },
  },
  "shish-taouk": { allergens: ["dairy"], prepMinutes: 16 },
  kafta: { prepMinutes: 15 },
  "shawarma-chicken": { allergens: ["gluten", "sesame"], prepMinutes: 7 },
  falafel: { allergens: ["gluten", "sesame"], prepMinutes: 7 },
  knefeh: {
    allergens: ["gluten", "dairy", "nuts"],
    prepMinutes: 8,
    story: {
      ar: "جبنة عكاوي محلاية بالكعك والقطر، متل ما بتنعمل بطرابلس من مية سنة.",
      en: "Sweetened akkawi cheese under semolina crumbs and syrup, the way Tripoli has made it for a century.",
    },
  },
  mouhalabieh: { allergens: ["dairy", "nuts"], prepMinutes: 3 },
  lemonade: { prepMinutes: 3 },
  jallab: { allergens: ["nuts"], prepMinutes: 3 },
  ayran: { allergens: ["dairy"], prepMinutes: 2 },
  coffee: { prepMinutes: 4 },
} satisfies Record<string, Partial<MenuItem> & { allergens?: Allergen[] }>;

type SampleItem = [id: string, categoryIndex: number, name: LocalizedText, description: LocalizedText, price: number, emoji: string, offerPrice?: number];

/** A business as the super admin creates it: default look for its type, default categories, empty history. */
export function buildEntity(input: {
  slug: string;
  type: BusinessType;
  name: LocalizedText;
  tagline?: LocalizedText;
  address?: LocalizedText;
  tableCount: number;
  categories?: Array<{ name: LocalizedText }>;
  items?: SampleItem[];
  now: Date;
}): Restaurant {
  const categories = (input.categories ?? []).map((category, index) => ({ id: `c${index + 1}`, name: category.name }));
  const items: MenuItem[] = (input.items ?? []).map(([id, categoryIndex, name, description, price, emoji, offerPrice]) => ({
    id,
    categoryId: categories[categoryIndex].id,
    name,
    description,
    ingredients: { ar: "", en: "" },
    price,
    offerPrice,
    emoji,
    available: true,
  }));
  return {
    slug: input.slug,
    type: input.type,
    brand: defaultBrand(input.type),
    suspended: false,
    createdAt: input.now.toISOString(),
    name: input.name,
    tagline: input.tagline ?? { ar: "", en: "" },
    address: input.address ?? { ar: "", en: "" },
    lbpRate: 89500,
    vatPercent: 11,
    tipPresets: [0, 5, 10, 15],
    tableCount: input.tableCount,
    rewards: {
      appetizerCategoryIds: categories.slice(0, 1).map((category) => category.id),
      dessertCategoryIds: categories.slice(-1).map((category) => category.id),
      validDays: 14,
      extensionDays: 7,
      birthdayWindowDays: 7,
      friendPercent: 20,
    },
    categories,
    items,
    options: defaultOptions(input.type),
  };
}

/** A few more businesses so the super admin sees different types and subscription states. */
export function createSampleEntities(now: Date): Array<{ entity: Restaurant; account: EntityAccount }> {
  const trialStart = new Date(addDaysIso(now, -5));
  const pharmacyStart = new Date(addDaysIso(now, -40));
  const bakeryStart = new Date(addDaysIso(now, -20));
  const samples: Array<{ entity: Restaurant; account: Omit<EntityAccount, "referralCode"> }> = [
    {
      entity: buildEntity({
        slug: "najmeh-coffee",
        type: "cafe",
        name: { ar: "قهوة نجمة", en: "Najmeh Coffee" },
        tagline: { ar: "قهوة مختصة في الجمّيزة", en: "Specialty coffee in Gemmayze" },
        address: { ar: "الجمّيزة، بيروت", en: "Gemmayze, Beirut" },
        tableCount: 8,
        now: trialStart,
        categories: [
          { name: { ar: "قهوة", en: "Coffee" } },
          { name: { ar: "مشروبات باردة", en: "Cold drinks" } },
          { name: { ar: "حلويات ومعجنات", en: "Pastries" } },
        ],
        items: [
          ["espresso", 0, { ar: "إسبريسو", en: "Espresso" }, { ar: "جرعة مزدوجة", en: "Double shot" }, 3, "☕"],
          ["flat-white", 0, { ar: "فلات وايت", en: "Flat white" }, { ar: "حليب مخملي", en: "Silky milk" }, 4.5, "☕"],
          ["iced-latte", 1, { ar: "آيس لاتيه", en: "Iced latte" }, { ar: "مع حليب الشوفان عند الطلب", en: "Oat milk on request" }, 5, "🧋", 4],
          ["lemon-mint", 1, { ar: "ليموناضة بالنعنع", en: "Mint lemonade" }, { ar: "طازجة", en: "Freshly squeezed" }, 4, "🍋"],
          ["croissant", 2, { ar: "كرواسان زعتر", en: "Za'atar croissant" }, { ar: "زبدة وزعتر", en: "Butter and za'atar" }, 3.5, "🥐"],
          ["cookie", 2, { ar: "كوكيز شوكولا", en: "Chocolate cookie" }, { ar: "طرية من جوّا", en: "Soft inside" }, 2.5, "🍪"],
        ],
      }),
      account: {
        owner: { name: "Nour Khalil", email: "nour@najmeh.demo", phone: "+96171000002" },
        subscription: { planId: "pro", cycle: "monthly", status: "trial", startedAt: trialStart.toISOString(), trialEndsAt: addDaysIso(trialStart, 14), payments: [] },
      },
    },
    {
      entity: buildEntity({
        slug: "pharmacie-hamra",
        type: "pharmacy",
        name: { ar: "صيدلية الحمرا", en: "Pharmacie Hamra" },
        tagline: { ar: "صحتك أولا", en: "Your health first" },
        address: { ar: "الحمرا، بيروت", en: "Hamra, Beirut" },
        tableCount: 2,
        now: pharmacyStart,
        categories: [
          { name: { ar: "عناية بالبشرة", en: "Skin care" } },
          { name: { ar: "فيتامينات", en: "Vitamins" } },
          { name: { ar: "الأم والطفل", en: "Mother & baby" } },
        ],
        items: [
          ["sunscreen", 0, { ar: "واقي شمس SPF 50", en: "Sunscreen SPF 50" }, { ar: "للبشرة الحساسة", en: "For sensitive skin" }, 18, "🧴", 14],
          ["moisturizer", 0, { ar: "كريم مرطب", en: "Moisturising cream" }, { ar: "٥٠ مل", en: "50 ml" }, 12, "🧴"],
          ["vitamin-d", 1, { ar: "فيتامين د ١٠٠٠", en: "Vitamin D 1000 IU" }, { ar: "٦٠ قرص", en: "60 tablets" }, 9, "💊"],
          ["omega-3", 1, { ar: "أوميغا ٣", en: "Omega-3" }, { ar: "٩٠ كبسولة", en: "90 capsules" }, 15, "💊"],
          ["diapers", 2, { ar: "حفاضات مقاس ٣", en: "Diapers size 3" }, { ar: "٤٤ حبة", en: "44 pieces" }, 16, "🍼"],
        ],
      }),
      account: {
        owner: { name: "Dr. Maya Saad", email: "maya@pharmaciehamra.demo", phone: "+96103000003" },
        subscription: {
          planId: "starter",
          cycle: "monthly",
          status: "active",
          startedAt: pharmacyStart.toISOString(),
          currentPeriodEnd: addPeriod(addPeriod(pharmacyStart, "monthly"), "monthly").toISOString(),
          payments: [0, 1].map((index) => {
            const periodStart = index === 0 ? pharmacyStart : addPeriod(pharmacyStart, "monthly");
            return {
              id: `sub_ph${index}`,
              amount: 19,
              cycle: "monthly" as const,
              periodStart: periodStart.toISOString(),
              periodEnd: addPeriod(periodStart, "monthly").toISOString(),
              paidAt: periodStart.toISOString(),
            };
          }),
        },
      },
    },
    {
      entity: buildEntity({
        slug: "furn-el-saha",
        type: "bakery",
        name: { ar: "فرن الساحة", en: "Furn el Saha" },
        tagline: { ar: "مناقيش عالحطب", en: "Wood-fired manakish" },
        address: { ar: "الأشرفية، بيروت", en: "Achrafieh, Beirut" },
        tableCount: 6,
        now: bakeryStart,
        categories: [
          { name: { ar: "مناقيش", en: "Manakish" } },
          { name: { ar: "حلويات", en: "Sweets" } },
        ],
        items: [
          ["zaatar-oven", 0, { ar: "منقوشة زعتر", en: "Za'atar manousheh" }, { ar: "عالحطب", en: "Wood-fired" }, 2, "🫓"],
          ["cheese-oven", 0, { ar: "منقوشة جبنة", en: "Cheese manousheh" }, { ar: "عكاوي", en: "Akkawi cheese" }, 3, "🧀"],
          ["maamoul", 1, { ar: "معمول", en: "Maamoul" }, { ar: "بالتمر", en: "Date-filled" }, 1.5, "🍪"],
        ],
      }),
      account: {
        owner: { name: "Georges Abi Nader", email: "georges@furnelsaha.demo" },
        subscription: { planId: "starter", cycle: "monthly", status: "trial", startedAt: bakeryStart.toISOString(), trialEndsAt: addDaysIso(bakeryStart, 14), payments: [] },
      },
    },
  ];

  const barcodes: Record<string, string> = {
    sunscreen: "3337875597388",
    moisturizer: "3337875545778",
    "vitamin-d": "5000158100657",
    "omega-3": "5021265244709",
    diapers: "8001090950413",
  };
  const codes = ["NAJMEH", "HAMRA1", "SAHA01"];
  return samples.map(({ entity, account }, index) => {
    entity.items = entity.items.map((item) => (barcodes[item.id] ? { ...item, barcode: barcodes[item.id] } : item));
    if (entity.type === "pharmacy") {
      entity.options = { ...entity.options, whatsapp: "+9611340000" };
    }
    if (entity.type === "cafe") {
      entity.options = { ...entity.options, stampCard: { enabled: true, stampsNeeded: 6, categoryIds: [entity.categories[0].id] } };
    }
    return { entity, account: { ...account, referralCode: codes[index] } };
  });
}
