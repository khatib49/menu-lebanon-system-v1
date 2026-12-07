import { allergens as allergenKeys } from "./catalog";
import { askClaude } from "./claude";
import { basePrice, defaultOptionIds } from "./menu";
import { getAccess, pricedEntity, StoreError } from "./store";
import type { Allergen, LocalizedText, MenuItem } from "./types";

/**
 * "Surprise me": a full order for a budget and a number of people, avoiding allergens.
 * Claude picks it when the plan has the AI menu assistant; otherwise a simple rule does:
 * best sellers first, a bit of every category, staying within the budget.
 */

export type SurpriseResult = {
  lines: Array<{ itemId: string; quantity: number; optionIds: string[] }>;
  total: number;
  note: LocalizedText;
  source: "ai" | "rules";
};

function readInput(body: Record<string, unknown>): { budget: number; people: number; avoid: Allergen[] } {
  const budget = Number(body.budget);
  const people = Number(body.people);
  if (!Number.isFinite(budget) || budget < 3 || budget > 2000) {
    throw new StoreError("Enter a budget between $3 and $2000");
  }
  if (!Number.isInteger(people) || people < 1 || people > 20) {
    throw new StoreError("Enter between 1 and 20 people");
  }
  const avoid = Array.isArray(body.avoid) ? allergenKeys.filter((key) => (body.avoid as unknown[]).includes(key)) : [];
  return { budget, people, avoid };
}

const total = (lines: SurpriseResult["lines"], items: MenuItem[]) =>
  Math.round(lines.reduce((sum, line) => sum + basePrice(items.find((item) => item.id === line.itemId)!) * line.quantity, 0) * 100) / 100;

function byRules(items: MenuItem[], categoryIds: string[], budget: number, people: number): SurpriseResult["lines"] {
  const lines = new Map<string, number>();
  let left = budget;
  const share = Math.max(1, Math.ceil(people / 2));
  const ranked = (categoryId: string) =>
    items
      .filter((item) => item.categoryId === categoryId && !item.comboItemIds?.length)
      .sort((first, second) => Number(second.popular ?? false) - Number(first.popular ?? false) || basePrice(first) - basePrice(second));
  for (let round = 0; round < 6; round++) {
    let added = false;
    for (const categoryId of categoryIds) {
      const choice = ranked(categoryId).find((item) => !lines.has(item.id) && basePrice(item) * share <= left);
      if (choice) {
        lines.set(choice.id, share);
        left -= basePrice(choice) * share;
        added = true;
      }
    }
    if (!added) {
      break;
    }
  }
  return [...lines].map(([itemId, quantity]) => ({ itemId, quantity, optionIds: [] }));
}

export async function surpriseMe(slug: string, body: Record<string, unknown>): Promise<SurpriseResult> {
  const restaurant = pricedEntity(slug);
  const access = getAccess(slug);
  if (access.status === "suspended") {
    throw new StoreError("This business is not available right now", 403);
  }
  const { budget, people, avoid } = readInput(body);
  const items = restaurant.items.filter((item) => item.available && !(item.allergens ?? []).some((allergen) => avoid.includes(allergen)));
  if (items.length === 0) {
    throw new StoreError("Nothing on the menu fits these choices");
  }
  const withOptions = (lines: Array<{ itemId: string; quantity: number }>) =>
    lines.map((line) => ({ ...line, optionIds: defaultOptionIds(items.find((item) => item.id === line.itemId)!) }));

  const rulesLines = withOptions(byRules(items, restaurant.categories.map((category) => category.id), budget, people));
  if (rulesLines.length === 0) {
    throw new StoreError("The budget is too small for this menu");
  }
  const rules: SurpriseResult = {
    lines: rulesLines,
    total: total(rulesLines, items),
    note: {
      ar: `اخترنا الأطباق الأكثر طلبا من كل قسم، لـ${people} ${people === 1 ? "شخص" : "أشخاص"} وضمن ميزانية $${budget}.`,
      en: `The favourites from each section, for ${people} ${people === 1 ? "person" : "people"} within $${budget}.`,
    },
    source: "rules",
  };
  if (!access.features.includes("ai_menu_assistant")) {
    return rules;
  }

  const menu = items
    .map(
      (item) =>
        `${item.id} | ${item.name.en} | $${basePrice(item)} | ${restaurant.categories.find((category) => category.id === item.categoryId)?.name.en ?? ""}` +
        `${item.popular ? " | popular" : ""}${item.comboItemIds?.length ? " | set menu" : ""}`,
    )
    .join("\n");
  try {
    const text = await askClaude({
      system:
        "You are a friendly host at a business in Lebanon. Build one complete, balanced order for the group from the menu " +
        "(only the ids listed), within the budget: shared starters, mains, a drink each and a dessert to share when the menu has them. " +
        "Quantities are whole numbers. Add a one-sentence note in Arabic (Lebanese-friendly) and in English.",
      messages: [{ role: "user", content: `People: ${people}\nBudget: $${budget}\nMenu (id | name | price | section):\n${menu}` }],
      effort: "low",
      schema: {
        type: "object",
        properties: {
          lines: {
            type: "array",
            items: {
              type: "object",
              properties: { itemId: { type: "string" }, quantity: { type: "integer" } },
              required: ["itemId", "quantity"],
              additionalProperties: false,
            },
          },
          noteAr: { type: "string" },
          noteEn: { type: "string" },
        },
        required: ["lines", "noteAr", "noteEn"],
        additionalProperties: false,
      },
    });
    const raw = JSON.parse(text) as { lines?: Array<{ itemId?: unknown; quantity?: unknown }>; noteAr?: unknown; noteEn?: unknown };
    const merged = new Map<string, number>();
    for (const line of raw.lines ?? []) {
      const quantity = Number(line.quantity);
      if (typeof line.itemId === "string" && items.some((item) => item.id === line.itemId) && Number.isInteger(quantity) && quantity > 0 && quantity <= 20) {
        merged.set(line.itemId, (merged.get(line.itemId) ?? 0) + quantity);
      }
    }
    const lines = withOptions([...merged].map(([itemId, quantity]) => ({ itemId, quantity })));
    const sum = total(lines, items);
    // Claude's pick must be real dishes within the budget; otherwise the rules' pick is used.
    if (lines.length === 0 || sum > budget * 1.05) {
      return rules;
    }
    return {
      lines,
      total: sum,
      note: { ar: String(raw.noteAr ?? "").slice(0, 300) || rules.note.ar, en: String(raw.noteEn ?? "").slice(0, 300) || rules.note.en },
      source: "ai",
    };
  } catch (error) {
    if ((error instanceof StoreError && error.status >= 422) || error instanceof SyntaxError) {
      return rules;
    }
    throw error;
  }
}
