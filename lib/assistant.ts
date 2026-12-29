import { basePrice } from "./menu";
import type { BusinessSnapshot } from "./analytics";
import type { BillLine, Locale, OrderLine, Restaurant } from "./types";

/**
 * Prompts for the two AI assistants. They are plain functions so the server
 * route (Claude API) and the browser-only demo build share them.
 */

export type ChatMessage = { role: "user" | "assistant"; content: string };

export type GuestAssistantReply = { reply: string; suggestedItemIds: string[] };

export type CartSnapshot = Array<{ itemId: string; quantity: number }>;

/** JSON schema the guest assistant's answer must follow. */
export const guestReplySchema = {
  type: "object",
  properties: {
    reply: { type: "string", description: "The message shown to the guest." },
    suggestedItemIds: {
      type: "array",
      items: { type: "string" },
      description: "Menu item ids recommended in the reply, in order. Empty when nothing is recommended.",
    },
  },
  required: ["reply", "suggestedItemIds"],
  additionalProperties: false,
} as const;

const languageName = (locale: Locale): string => (locale === "ar" ? "Arabic (Lebanese dialect is welcome)" : "English");

function describeMenu(restaurant: Restaurant): string {
  return JSON.stringify(
    restaurant.categories.map((category) => ({
      category: category.name.en,
      items: restaurant.items
        .filter((item) => item.categoryId === category.id)
        .map((item) => ({
          id: item.id,
          name: item.name,
          description: item.description.en,
          ingredients: item.ingredients.en,
          priceUsd: basePrice(item),
          ...(basePrice(item) < item.price ? { hotOfferWasUsd: item.price } : {}),
          tags: item.tags ?? [],
          popular: Boolean(item.popular),
          available: item.available,
          options: (item.modifierGroups ?? []).map((group) => ({
            name: group.name.en,
            choices: group.options.map((option) =>
              option.priceDelta ? `${option.name.en} (+$${option.priceDelta})` : option.name.en,
            ),
          })),
        })),
    })),
  );
}

/** `wifi`: guests can get the Wi-Fi with their number. The assistant points to the button and never knows the password. */
export function buildGuestSystemPrompt(restaurant: Restaurant, locale: Locale, wifi = false): string {
  return `You are the friendly menu assistant of ${restaurant.name.en} (${restaurant.name.ar}), a Lebanese restaurant in ${restaurant.address.en}. Guests talk to you on their phone at the table after scanning the table's QR code.

What you do:
- Recommend dishes from the menu below, based on what the guest likes, their appetite, budget, diet or group size.
- Answer questions about dishes: ingredients, what a dish is, spice, vegetarian options, allergens.
- Suggest good pairings: mezze to start, a main, drinks and dessert, the way a good Lebanese waiter would.

Rules:
- Only recommend items from this menu, and only ones marked available. Never invent dishes, prices or ingredients.
- For allergies, say what the menu lists but tell the guest to confirm with the staff, because the kitchen may use shared equipment.
- Prices are in US dollars. ${restaurant.vatPercent}% VAT is already included.
- Keep replies short and warm: two to four sentences, no markdown, no lists of more than three dishes.
- Reply in ${languageName(locale)}.
- Put the ids of every dish you recommend in suggestedItemIds so the guest can add them with one tap. Leave it empty when you recommend nothing.
- If the guest asks about Wi-Fi: ${wifi ? "tell them to tap the Wi-Fi button at the top of the menu and enter their phone number to get the password. You don't know the password" : "tell them to ask the staff"}.
- You cannot place orders or take payments: the guest adds dishes with the + buttons and sends the order themselves.

Menu (JSON):
${describeMenu(restaurant)}`;
}

function describeLines(lines: Array<Pick<OrderLine, "itemId" | "quantity"> & { name?: { en: string } }>, restaurant: Restaurant): string {
  if (lines.length === 0) {
    return "nothing";
  }
  return lines
    .map((line) => {
      const name = line.name?.en ?? restaurant.items.find((item) => item.id === line.itemId)?.name.en ?? line.itemId;
      return `${line.quantity}x ${name} (${line.itemId})`;
    })
    .join(", ");
}

/** Facts about the table added to the latest guest message. */
export function buildGuestTableContext(restaurant: Restaurant, cart: CartSnapshot, billLines: BillLine[]): string {
  return `[Table context, not written by the guest] In the guest's cart (not sent yet): ${describeLines(cart, restaurant)}. Already ordered at this table: ${describeLines(billLines, restaurant)}.`;
}

export function buildGuestMessages(
  restaurant: Restaurant,
  messages: ChatMessage[],
  cart: CartSnapshot,
  billLines: BillLine[],
): ChatMessage[] {
  const history = messages.slice(-12);
  const last = history[history.length - 1];
  return [
    ...history.slice(0, -1),
    { role: "user", content: `${buildGuestTableContext(restaurant, cart, billLines)}\n\n${last?.content ?? ""}` },
  ];
}

/** Message used right after the guest sends an order, to suggest what goes well with it. */
export function buildUpsellMessages(restaurant: Restaurant, orderLines: OrderLine[], billLines: BillLine[]): ChatMessage[] {
  return [
    {
      role: "user",
      content: `[Event, not written by the guest] The guest just sent this order to the kitchen: ${describeLines(orderLines, restaurant)}. Everything ordered at the table so far: ${describeLines(billLines, restaurant)}.
Suggest up to 3 available dishes that would complete the meal and that are not already ordered: for example a cold or hot mezze if they only ordered mains, a drink if they have none, or a dessert to finish. In one or two sentences, tell the guest why each one goes well with what they ordered.`,
    },
  ];
}

export function buildOwnerSystemPrompt(snapshot: BusinessSnapshot, locale: Locale): string {
  return `You are the business assistant for the owner of ${snapshot.restaurant}, a Lebanese restaurant that uses a QR ordering and pay-at-table system. You answer questions about the business using the data snapshot below.

How to answer:
- Base every number on the snapshot. Never invent figures. If the data cannot answer a question, say what is missing.
- Money is in US dollars (show it like $1,234.50). Mention Lebanese pounds only if asked (rate: ${snapshot.lbpPerUsd} LBP per USD).
- Lead with the direct answer, then the two or three most useful supporting facts or comparisons (for example this week vs the previous week).
- When it helps, end with one short, concrete suggestion (for example promote a slow dish, staff up for a busy hour, rethink an item that never sells).
- Keep it brief: a few sentences or a short bulleted list. Use **bold** for key numbers and "- " for bullets. No tables or headings.
- Reply in ${languageName(locale)}.

Business data snapshot (JSON, generated ${snapshot.generatedAt}):
${JSON.stringify(snapshot)}`;
}

/** Keeps only suggestion ids that exist and are available, without duplicates. */
export function cleanSuggestions(restaurant: Restaurant, ids: unknown): string[] {
  if (!Array.isArray(ids)) {
    return [];
  }
  const available = new Set(restaurant.items.filter((item) => item.available).map((item) => item.id));
  return [...new Set(ids.filter((id): id is string => typeof id === "string" && available.has(id)))].slice(0, 4);
}
