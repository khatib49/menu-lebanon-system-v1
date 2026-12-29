import { buildBusinessSnapshot } from "./analytics";
import {
  buildGuestMessages,
  buildGuestSystemPrompt,
  buildOwnerSystemPrompt,
  buildUpsellMessages,
  cleanSuggestions,
  guestReplySchema,
  type CartSnapshot,
  type ChatMessage,
  type GuestAssistantReply,
} from "./assistant";
import { askClaude } from "./claude";
import { getBill, getHistory, getRestaurant, getTableOrders, requireFeature, StoreError } from "./store";
import type { Locale } from "./types";
import { wifiIsOn } from "./wifi";

function readLocale(value: unknown): Locale {
  return value === "en" ? "en" : "ar";
}

/** Validates a chat history sent by the browser. */
function readMessages(value: unknown): ChatMessage[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 30) {
    throw new StoreError("Send between 1 and 30 messages");
  }
  const messages = value.map((entry) => {
    const { role, content } = (entry ?? {}) as Partial<ChatMessage>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string" || !content.trim()) {
      throw new StoreError("Invalid message");
    }
    return { role, content: content.slice(0, 2000) };
  });
  if (messages[0].role !== "user" || messages[messages.length - 1].role !== "user") {
    throw new StoreError("The conversation must start and end with a user message");
  }
  return messages;
}

function readCart(value: unknown): CartSnapshot {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .slice(0, 50)
    .map((entry) => entry as { itemId?: unknown; quantity?: unknown })
    .filter((entry) => typeof entry.itemId === "string" && Number.isInteger(entry.quantity))
    .map((entry) => ({ itemId: entry.itemId as string, quantity: entry.quantity as number }));
}

function parseGuestReply(text: string, slug: string): GuestAssistantReply {
  const restaurant = getRestaurant(slug);
  try {
    const parsed = JSON.parse(text) as Partial<GuestAssistantReply>;
    return {
      reply: typeof parsed.reply === "string" ? parsed.reply : "",
      suggestedItemIds: cleanSuggestions(restaurant, parsed.suggestedItemIds),
    };
  } catch {
    return { reply: text, suggestedItemIds: [] };
  }
}

/** Guest menu assistant: chat, or suggestions right after an order ("upsell"). */
export async function answerGuest(slug: string, table: number, body: Record<string, unknown>): Promise<GuestAssistantReply> {
  requireFeature(slug, "ai_menu_assistant");
  const restaurant = getRestaurant(slug);
  const locale = readLocale(body.locale);
  const billLines = getBill(slug, table)?.lines ?? [];

  let messages: ChatMessage[];
  if (body.mode === "upsell") {
    const [latestOrder] = getTableOrders(slug, table);
    if (!latestOrder) {
      return { reply: "", suggestedItemIds: [] };
    }
    messages = buildUpsellMessages(restaurant, latestOrder.lines, billLines);
  } else {
    messages = buildGuestMessages(restaurant, readMessages(body.messages), readCart(body.cart), billLines);
  }

  const text = await askClaude({
    system: buildGuestSystemPrompt(restaurant, locale, wifiIsOn(slug)),
    messages,
    effort: "low",
    schema: guestReplySchema,
  });
  return parseGuestReply(text, slug);
}

/** Owner business assistant over the sales, orders, payments and reviews history. */
export async function answerOwner(slug: string, body: Record<string, unknown>): Promise<{ reply: string }> {
  requireFeature(slug, "ai_business_assistant");
  const { restaurant, orders, payments, reviews } = getHistory(slug);
  const snapshot = buildBusinessSnapshot(restaurant, orders, payments, reviews);
  const reply = await askClaude({
    system: buildOwnerSystemPrompt(snapshot, readLocale(body.locale)),
    messages: readMessages(body.messages),
    effort: "medium",
  });
  return { reply };
}
