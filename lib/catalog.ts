import { getRestaurant, newId, requireFeature, roundMoney, StoreError } from "./store";
import type { Brand, BrandFont, LocalizedText, MenuCategory, MenuItem, Restaurant } from "./types";

/**
 * What a business owner edits: the business details, the look of the guest menu (brand), the
 * categories with their banners and the items with their hot offers. Input comes from the browser,
 * so every field is checked here.
 */

const fonts: BrandFont[] = ["modern", "rounded", "elegant"];
const tags = ["vegetarian", "spicy", "gluten-free", "nuts"] as const;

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
  if (/^\/(api\/media|photos|models)\/[\w.-]+$/.test(value) || /^https:\/\/[^\s"'<>]+$/.test(value)) {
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
  entity.brand = brand;
  return brand;
}

function readCategory(body: Record<string, unknown>, current?: MenuCategory): Omit<MenuCategory, "id"> {
  return {
    name: body.name !== undefined ? readText(body.name, "category name", { max: 40 }) : current!.name,
    tagline: body.tagline !== undefined ? readText(body.tagline, "tagline", { required: false, max: 80 }) : current?.tagline,
    banner: "banner" in body ? readMediaUrl(body.banner) : current?.banner,
  };
}

export function addCategory(slug: string, body: Record<string, unknown>): MenuCategory {
  const entity = getRestaurant(slug);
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
}

export function addItem(slug: string, body: Record<string, unknown>): MenuItem {
  const entity = getRestaurant(slug);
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
  applyItemFields(entity, draft, body);
  Object.assign(item, draft);
  if (draft.offerPrice === undefined) {
    delete item.offerPrice;
  }
  if (draft.photo === undefined) {
    delete item.photo;
  }
  return item;
}

export function deleteItem(slug: string, itemId: string): { deleted: true } {
  const entity = getRestaurant(slug);
  if (!entity.items.some((item) => item.id === itemId)) {
    throw new StoreError("Item not found", 404);
  }
  entity.items = entity.items.filter((item) => item.id !== itemId);
  return { deleted: true };
}
