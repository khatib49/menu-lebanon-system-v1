import { normalizePhone } from "./rewards";
import { notifyBackInStock } from "./shop";
import { getRestaurant, getStore, newId, requireFeature, roundMoney, StoreError } from "./store";
import { SHOWCASE_MAX } from "./showcase";
import type { Allergen, Brand, BrandFont, BrandShowcase, LocalizedText, MenuCategory, MenuItem, Restaurant, TakeawaySettings, VenueOptions } from "./types";
import { isClockTime, takeawaySettings } from "./takeaway-rules";

/**
 * What a business owner edits: the business details, the look of the guest menu (brand), the
 * categories with their banners and the items with their hot offers. Input comes from the browser,
 * so every field is checked here.
 */

const fonts: BrandFont[] = ["modern", "rounded", "elegant"];
const tags = ["vegetarian", "spicy", "gluten-free", "nuts"] as const;
export const allergens: Allergen[] = ["nuts", "gluten", "dairy", "egg", "sesame", "fish"];

function readHttpsUrl(value: unknown, field: string): string | undefined {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }
  if (typeof value !== "string" || value.length > 500 || !/^https:\/\/[^\s"'<>]+$/.test(value)) {
    throw new StoreError(`Enter a valid https link for ${field}`);
  }
  return value;
}

/** Owner switches for the extra services; checked on a copy so a bad field changes nothing. */
/** The owner's takeaway rules. Every field is optional; null or "" clears an optional one. */
function readTakeaway(options: VenueOptions, value: unknown): TakeawaySettings {
  const raw = (value ?? {}) as Record<string, unknown>;
  const settings = takeawaySettings(options);
  if (raw.prepMinutes !== undefined) {
    const minutes = Number(raw.prepMinutes);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 120) {
      throw new StoreError("Preparation time must be 5 to 120 minutes");
    }
    settings.prepMinutes = minutes;
  }
  if (raw.slotMinutes !== undefined) {
    if (raw.slotMinutes !== 15 && raw.slotMinutes !== 30) {
      throw new StoreError("Pick-up times are every 15 or 30 minutes");
    }
    settings.slotMinutes = raw.slotMinutes;
  }
  if (raw.hours !== undefined) {
    if (raw.hours === null || raw.hours === "") {
      delete settings.hours;
    } else {
      const hours = raw.hours as Record<string, unknown>;
      if (!isClockTime(hours.from) || !isClockTime(hours.to) || hours.from === hours.to) {
        throw new StoreError("Takeaway hours must look like 11:00 to 23:00");
      }
      settings.hours = { from: hours.from, to: hours.to };
    }
  }
  if (raw.minOrder !== undefined) {
    if (raw.minOrder === null || raw.minOrder === "" || raw.minOrder === 0) {
      delete settings.minOrder;
    } else {
      const amount = Number(raw.minOrder);
      if (!Number.isFinite(amount) || amount < 0 || amount > 1000) {
        throw new StoreError("Minimum order must be between $0 and $1,000");
      }
      settings.minOrder = Math.round(amount * 100) / 100;
    }
  }
  if (raw.instructions !== undefined) {
    const text = typeof raw.instructions === "string" ? raw.instructions.trim().slice(0, 200) : "";
    if (text) {
      settings.instructions = text;
    } else {
      delete settings.instructions;
    }
  }
  if (raw.paused !== undefined) {
    settings.paused = Boolean(raw.paused);
  }
  if (raw.curbside !== undefined) {
    settings.curbside = Boolean(raw.curbside);
  }
  return settings;
}

function readOptions(entity: Restaurant, value: unknown): VenueOptions {
  const raw = (value ?? {}) as Record<string, unknown>;
  const options: VenueOptions = structuredClone(entity.options);
  for (const key of ["pickup", "reservations", "coalService", "prescriptions"] as const) {
    if (raw[key] !== undefined) {
      options[key] = Boolean(raw[key]);
    }
  }
  if ("whatsapp" in raw) {
    if (raw.whatsapp === null || raw.whatsapp === "") {
      options.whatsapp = undefined;
    } else {
      const phone = typeof raw.whatsapp === "string" ? normalizePhone(raw.whatsapp) : null;
      if (!phone) {
        throw new StoreError("Enter a valid WhatsApp number");
      }
      options.whatsapp = phone;
    }
  }
  if (raw.whatsappOrders !== undefined) {
    options.whatsappOrders = Boolean(raw.whatsappOrders);
  }
  if (options.whatsappOrders && !options.whatsapp) {
    throw new StoreError("Add your WhatsApp number to get orders on it, or switch WhatsApp orders off");
  }
  if ("googleReviewUrl" in raw) {
    options.googleReviewUrl = readHttpsUrl(raw.googleReviewUrl, "the Google review page");
  }
  if ("whish" in raw) {
    if (raw.whish === null || raw.whish === "") {
      options.whish = undefined;
    } else {
      const whish = (raw.whish ?? {}) as Record<string, unknown>;
      const number = typeof whish.number === "string" ? normalizePhone(whish.number) : null;
      if (!number) {
        throw new StoreError("Enter a valid Whish number");
      }
      const name = typeof whish.name === "string" ? whish.name.trim().slice(0, 60) || undefined : undefined;
      options.whish = { number, name, qr: readMediaUrl(whish.qr) };
    }
  }
  if (raw.takeaway !== undefined) {
    options.takeaway = readTakeaway(options, raw.takeaway);
  }
  if (raw.games !== undefined) {
    const games = (raw.games ?? {}) as Record<string, unknown>;
    let stampScore = options.games.stampScore;
    if ("stampScore" in games) {
      if (games.stampScore === null || games.stampScore === "" || games.stampScore === 0) {
        stampScore = undefined;
      } else {
        stampScore = Number(games.stampScore);
        if (!Number.isInteger(stampScore) || stampScore < 5 || stampScore > 500) {
          throw new StoreError("The winning score must be between 5 and 500");
        }
      }
    }
    options.games = { enabled: games.enabled === undefined ? options.games.enabled : Boolean(games.enabled), stampScore };
  }
  if (raw.stampCard !== undefined) {
    const card = raw.stampCard as Record<string, unknown>;
    const needed = card.stampsNeeded === undefined ? options.stampCard.stampsNeeded : Number(card.stampsNeeded);
    if (!Number.isInteger(needed) || needed < 2 || needed > 20) {
      throw new StoreError("A stamp card needs between 2 and 20 stamps");
    }
    const categoryIds = Array.isArray(card.categoryIds)
      ? entity.categories.map((category) => category.id).filter((id) => (card.categoryIds as unknown[]).includes(id))
      : options.stampCard.categoryIds;
    options.stampCard = { enabled: card.enabled === undefined ? options.stampCard.enabled : Boolean(card.enabled), stampsNeeded: needed, categoryIds };
  }
  return options;
}

function readText(value: unknown, field: string, { required = true, max = 120 } = {}): LocalizedText {
  const raw = (value ?? {}) as Partial<LocalizedText>;
  const text = {
    ar: typeof raw.ar === "string" ? raw.ar.trim().slice(0, max) : "",
    en: typeof raw.en === "string" ? raw.en.trim().slice(0, max) : "",
  };
  if (required && !text.ar && !text.en) {
    throw new StoreError(`Enter the ${field}`);
  }
  // A missing language falls back to the other one, so guests never see an empty name.
  return { ar: text.ar || text.en, en: text.en || text.ar };
}

/** Accepts our own uploads, the sample files and https links. */
export function readMediaUrl(value: unknown): string | undefined {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }
  if (typeof value !== "string" || value.length > 500) {
    throw new StoreError("Invalid image link");
  }
  if (
    /^\/(api\/media|photos|models)\/[\w.-]+$/.test(value) ||
    // Images bundled with a demo, e.g. /images/soubras/logo.jpg or /images/soubras/cutouts/franchise.png.
    /^\/images\/(?:[\w-]+\/){1,2}[\w-]+\.(?:jpg|jpeg|png|webp)$/.test(value) ||
    /^https:\/\/[^\s"'<>]+$/.test(value)
  ) {
    return value;
  }
  throw new StoreError("Invalid image link");
}

export function readColor(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) {
    throw new StoreError(`Choose a colour for ${field}`);
  }
  return value.toLowerCase();
}

function readPrice(value: unknown, field = "Price"): number {
  const price = roundMoney(Number(value));
  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    throw new StoreError(`${field} must be more than 0`);
  }
  return price;
}

export function updateSettings(slug: string, body: Record<string, unknown>): Restaurant {
  const entity = getRestaurant(slug);
  if (body.name !== undefined) {
    entity.name = readText(body.name, "name", { max: 60 });
  }
  if (body.tagline !== undefined) {
    entity.tagline = readText(body.tagline, "tagline", { required: false, max: 120 });
  }
  if (body.address !== undefined) {
    entity.address = readText(body.address, "address", { required: false, max: 120 });
  }
  if (body.lbpRate !== undefined) {
    const rate = Math.round(Number(body.lbpRate));
    if (!Number.isFinite(rate) || rate < 1000 || rate > 1000000) {
      throw new StoreError("Enter the LBP rate for 1 USD");
    }
    entity.lbpRate = rate;
  }
  if (body.tableCount !== undefined) {
    const count = Number(body.tableCount);
    if (!Number.isInteger(count) || count < 1 || count > 500) {
      throw new StoreError("Enter between 1 and 500 tables");
    }
    entity.tableCount = count;
  }
  if (body.options !== undefined) {
    entity.options = readOptions(entity, body.options);
  }
  return entity;
}

export function updateBrand(slug: string, body: Record<string, unknown>): Brand {
  const entity = getRestaurant(slug);
  const changesLook = ["primary", "accent", "surface", "font", "cover"].some((key) => body[key] !== undefined);
  if (changesLook) {
    requireFeature(slug, "custom_branding");
  }
  const brand: Brand = { ...entity.brand };
  if ("logo" in body) {
    brand.logo = readMediaUrl(body.logo);
  }
  if ("cover" in body) {
    brand.cover = readMediaUrl(body.cover);
  }
  if (body.primary !== undefined) {
    brand.primary = readColor(body.primary, "buttons");
  }
  if (body.accent !== undefined) {
    brand.accent = readColor(body.accent, "offers");
  }
  if (body.surface !== undefined) {
    brand.surface = readColor(body.surface, "the background");
  }
  if (body.font !== undefined) {
    if (!fonts.includes(body.font as BrandFont)) {
      throw new StoreError("Unknown font");
    }
    brand.font = body.font as BrandFont;
  }
  if ("showcase" in body) {
    brand.showcase = readShowcase(entity, body.showcase);
  }
  entity.brand = brand;
  return brand;
}

/** The opening screen's dishes: up to 8 of the menu's own items, and a speciality that is one of its items. */
function readShowcase(entity: Restaurant, value: unknown): BrandShowcase | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new StoreError("Choose the dishes for the opening screen");
  }
  const raw = value as { itemIds?: unknown; signatureId?: unknown };
  const ids = Array.isArray(raw.itemIds) ? raw.itemIds : [];
  const known = (id: unknown): id is string => typeof id === "string" && entity.items.some((item) => item.id === id);
  if (!ids.every(known)) {
    throw new StoreError("The opening screen can only show dishes from the menu");
  }
  const itemIds = [...new Set(ids)];
  if (itemIds.length > SHOWCASE_MAX) {
    throw new StoreError(`Choose up to ${SHOWCASE_MAX} dishes for the opening screen`);
  }
  const signatureId = raw.signatureId === null || raw.signatureId === undefined || raw.signatureId === "" ? undefined : raw.signatureId;
  if (signatureId !== undefined && !known(signatureId)) {
    throw new StoreError("The speciality of the house must be a dish from the menu");
  }
  if (!itemIds.length && !signatureId) {
    return undefined;
  }
  return { itemIds, ...(signatureId ? { signatureId } : {}) };
}

function readCategory(body: Record<string, unknown>, current?: MenuCategory): Omit<MenuCategory, "id"> {
  return {
    name: body.name !== undefined ? readText(body.name, "category name", { max: 40 }) : current!.name,
    tagline: body.tagline !== undefined ? readText(body.tagline, "tagline", { required: false, max: 80 }) : current?.tagline,
    banner: "banner" in body ? readMediaUrl(body.banner) : current?.banner,
  };
}

export function addCategory(slug: string, body: Record<string, unknown>): MenuCategory {
  return appendCategory(getRestaurant(slug), body);
}

/** Adds a category to this copy of the business (the menu import works on a copy, see lib/menu-import.ts). */
export function appendCategory(entity: Restaurant, body: Record<string, unknown>): MenuCategory {
  if (entity.categories.length >= 30) {
    throw new StoreError("A menu can have up to 30 categories");
  }
  const category = { id: newId("cat"), ...readCategory({ ...body, name: body.name ?? null }) };
  entity.categories.push(category);
  return category;
}

export function updateCategory(slug: string, categoryId: string, body: Record<string, unknown>): MenuCategory {
  const entity = getRestaurant(slug);
  const index = entity.categories.findIndex((category) => category.id === categoryId);
  if (index === -1) {
    throw new StoreError("Category not found", 404);
  }
  const category = { id: categoryId, ...readCategory(body, entity.categories[index]) };
  entity.categories[index] = category;
  if (body.position !== undefined) {
    const position = Math.max(0, Math.min(entity.categories.length - 1, Number(body.position) || 0));
    entity.categories.splice(index, 1);
    entity.categories.splice(position, 0, category);
  }
  return category;
}

export function deleteCategory(slug: string, categoryId: string): { deleted: true } {
  const entity = getRestaurant(slug);
  if (!entity.categories.some((category) => category.id === categoryId)) {
    throw new StoreError("Category not found", 404);
  }
  if (entity.items.some((item) => item.categoryId === categoryId)) {
    throw new StoreError("Move or delete the items in this category first");
  }
  entity.categories = entity.categories.filter((category) => category.id !== categoryId);
  entity.rewards.appetizerCategoryIds = entity.rewards.appetizerCategoryIds.filter((id) => id !== categoryId);
  entity.rewards.dessertCategoryIds = entity.rewards.dessertCategoryIds.filter((id) => id !== categoryId);
  return { deleted: true };
}

/** Applies the fields present in `body` to an item (all of them for a new item). */
function applyItemFields(entity: Restaurant, item: MenuItem, body: Record<string, unknown>): void {
  if (body.categoryId !== undefined) {
    if (!entity.categories.some((category) => category.id === body.categoryId)) {
      throw new StoreError("Choose a category");
    }
    item.categoryId = body.categoryId as string;
  }
  if (body.name !== undefined) {
    item.name = readText(body.name, "item name", { max: 60 });
  }
  if (body.description !== undefined) {
    item.description = readText(body.description, "description", { required: false, max: 200 });
  }
  if (body.ingredients !== undefined) {
    item.ingredients = readText(body.ingredients, "ingredients", { required: false, max: 300 });
  }
  if (body.price !== undefined) {
    item.price = readPrice(body.price);
  }
  if ("offerPrice" in body) {
    item.offerPrice = body.offerPrice === null || body.offerPrice === "" ? undefined : readPrice(body.offerPrice, "Offer price");
  }
  if (item.offerPrice !== undefined && item.offerPrice >= item.price) {
    throw new StoreError("The offer price must be lower than the price");
  }
  if (body.emoji !== undefined) {
    item.emoji = typeof body.emoji === "string" && body.emoji.trim() ? [...body.emoji.trim()].slice(0, 2).join("") : "🍽️";
  }
  if (body.available !== undefined) {
    item.available = Boolean(body.available);
  }
  if (body.popular !== undefined) {
    item.popular = Boolean(body.popular);
  }
  if (body.tags !== undefined) {
    item.tags = Array.isArray(body.tags) ? tags.filter((tag) => (body.tags as unknown[]).includes(tag)) : [];
  }
  if ("photo" in body) {
    const url = readMediaUrl(body.photo);
    item.photo = url ? { url } : undefined;
  }
  if ("photoB" in body) {
    const url = readMediaUrl(body.photoB);
    item.photoB = url ? { url } : undefined;
  }
  if ("cutout" in body) {
    item.cutout = readMediaUrl(body.cutout);
  }
  if (body.allergens !== undefined) {
    item.allergens = Array.isArray(body.allergens) ? allergens.filter((allergen) => (body.allergens as unknown[]).includes(allergen)) : [];
  }
  if ("story" in body) {
    const story = body.story ? readText(body.story, "story", { required: false, max: 600 }) : undefined;
    item.story = story && (story.ar || story.en) ? story : undefined;
  }
  if ("videoUrl" in body) {
    item.videoUrl = readHttpsUrl(body.videoUrl, "the video");
  }
  if ("prepMinutes" in body) {
    if (body.prepMinutes === null || body.prepMinutes === "") {
      item.prepMinutes = undefined;
    } else {
      const minutes = Number(body.prepMinutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
        throw new StoreError("Kitchen time must be between 1 and 180 minutes");
      }
      item.prepMinutes = minutes;
    }
  }
  if ("comboItemIds" in body) {
    const ids = Array.isArray(body.comboItemIds) ? body.comboItemIds : [];
    if (ids.some((id) => id === item.id || !entity.items.some((candidate) => candidate.id === id))) {
      throw new StoreError("A combo can only include other items of the menu");
    }
    item.comboItemIds = ids.length ? [...new Set(ids as string[])].slice(0, 12) : undefined;
  }
  if ("barcode" in body) {
    if (body.barcode === null || body.barcode === "") {
      item.barcode = undefined;
    } else if (typeof body.barcode === "string" && /^\d{6,14}$/.test(body.barcode.trim())) {
      const barcode = body.barcode.trim();
      if (entity.items.some((candidate) => candidate.id !== item.id && candidate.barcode === barcode)) {
        throw new StoreError("Another item already has this barcode");
      }
      item.barcode = barcode;
    } else {
      throw new StoreError("A barcode has 6 to 14 digits");
    }
  }
}

export function addItem(slug: string, body: Record<string, unknown>): MenuItem {
  return appendItem(getRestaurant(slug), body);
}

/** Adds an item to this copy of the business (the menu import works on a copy, see lib/menu-import.ts). */
export function appendItem(entity: Restaurant, body: Record<string, unknown>): MenuItem {
  if (entity.items.length >= 500) {
    throw new StoreError("A menu can have up to 500 items");
  }
  if (body.name === undefined || body.price === undefined || body.categoryId === undefined) {
    throw new StoreError("Enter a name, a price and a category");
  }
  const item: MenuItem = {
    id: newId("item"),
    categoryId: "",
    name: { ar: "", en: "" },
    description: { ar: "", en: "" },
    ingredients: { ar: "", en: "" },
    price: 0,
    emoji: "🍽️",
    available: true,
    addedAt: new Date().toISOString(),
  };
  applyItemFields(entity, item, body);
  entity.items.push(item);
  return item;
}

export function updateItem(slug: string, itemId: string, body: Record<string, unknown>): MenuItem {
  const entity = getRestaurant(slug);
  const item = entity.items.find((candidate) => candidate.id === itemId);
  if (!item) {
    throw new StoreError("Item not found", 404);
  }
  // Validate on a copy so a bad field leaves the item as it was.
  const draft: MenuItem = structuredClone(item);
  const wasAvailable = item.available;
  applyItemFields(entity, draft, body);
  for (const key of Object.keys(item) as Array<keyof MenuItem>) {
    if (draft[key] === undefined) {
      delete item[key];
    }
  }
  Object.assign(item, draft);
  // Back in stock: the guests who asked get their message ready on the Customers page.
  if (!wasAvailable && item.available) {
    notifyBackInStock(getStore(slug), item);
  }
  return item;
}

export function deleteItem(slug: string, itemId: string): { deleted: true } {
  const entity = getRestaurant(slug);
  if (!entity.items.some((item) => item.id === itemId)) {
    throw new StoreError("Item not found", 404);
  }
  entity.items = entity.items
    .filter((item) => item.id !== itemId)
    .map((item) => (item.comboItemIds?.includes(itemId) ? { ...item, comboItemIds: item.comboItemIds.filter((id) => id !== itemId) } : item));
  const showcase = entity.brand.showcase;
  if (showcase && (showcase.itemIds.includes(itemId) || showcase.signatureId === itemId)) {
    const itemIds = showcase.itemIds.filter((id) => id !== itemId);
    const signatureId = showcase.signatureId === itemId ? undefined : showcase.signatureId;
    entity.brand = { ...entity.brand, showcase: itemIds.length || signatureId ? { itemIds, ...(signatureId ? { signatureId } : {}) } : undefined };
  }
  return { deleted: true };
}
