"use client";

import { basePrice } from "@/lib/menu";
import { useState } from "react";
import { RotateCcw, Sparkles, X } from "lucide-react";
import { ChatBubble, ChatInput, StarterChips, ThinkingBubble, useScrollToBottom } from "@/components/chat";
import { DishPhoto } from "@/components/dish-photo";
import { useLocale } from "@/components/locale-provider";
import { Money } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import type { ChatMessage, GuestAssistantReply } from "@/lib/assistant";
import { useGuest } from "./guest-context";
import { QuickAddButton } from "./quick-add";

type GuestChatMessage = ChatMessage & { suggestedItemIds?: string[]; failed?: boolean };

const starters = {
  ar: ["شو بتنصحني إطلب؟", "بدي شي نباتي", "شو في بالكبة؟", "شو بيمشي مع المشاوي؟"],
  en: ["What do you recommend?", "Something vegetarian", "What is in the kibbeh?", "What goes well with grills?"],
};

/** Dishes the assistant recommended, each with a one-tap add button. */
export function SuggestedItems({ itemIds }: { itemIds: string[] }) {
  const { pick } = useLocale();
  const { restaurant } = useGuest();
  const items = itemIds
    .map((id) => restaurant.items.find((item) => item.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  if (items.length === 0) {
    return null;
  }
  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div key={item.id} className="flex items-center gap-3 rounded-2xl border border-sand bg-white p-2.5 text-ink">
          <DishPhoto item={item} emojiClassName="text-2xl" className="size-12 shrink-0 rounded-xl" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{pick(item.name)}</span>
            <Money value={basePrice(item)} showLbp={false} className="text-xs text-muted" />
          </span>
          <QuickAddButton item={item} />
        </div>
      ))}
    </div>
  );
}

/** Floating "Ask the assistant" button and the chat panel it opens. */
export function GuestAssistant({ raised }: { raised: boolean }) {
  const { t, locale } = useLocale();
  const { slug, table, cart } = useGuest();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<GuestChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useScrollToBottom<HTMLDivElement>(`${messages.length}-${busy}`);

  const ask = async (question: string) => {
    const history: GuestChatMessage[] = [...messages.filter((message) => !message.failed), { role: "user", content: question }];
    setMessages(history);
    setDraft("");
    setBusy(true);
    try {
      const answer = await api<GuestAssistantReply>(`/api/restaurants/${slug}/assistant/guest`, {
        method: "POST",
        body: {
          table,
          locale,
          cart: cart.map((line) => ({ itemId: line.itemId, quantity: line.quantity })),
          messages: history.map(({ role, content }) => ({ role, content })),
        },
      });
      setMessages([...history, { role: "assistant", content: answer.reply, suggestedItemIds: answer.suggestedItemIds }]);
    } catch (caught) {
      setMessages([
        ...history,
        {
          role: "assistant",
          // Guests get a plain message when the assistant is not set up; server setup details are for the owner.
          content: caught instanceof ApiError && caught.status !== 503 ? caught.message : t("aiUnavailable"),
          failed: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("askWaiter")}
        title={t("askWaiter")}
        // A small round button on the start side: the prices and "+" buttons sit on the end side, so it never covers them.
        className={`fixed start-4 z-20 grid size-12 place-items-center rounded-full bg-ink text-white shadow-lg transition-all ${raised ? "bottom-24" : "bottom-5"}`}
        style={{ insetInlineStart: "max(1rem, calc((100vw - 28rem) / 2 + 1rem))" }}
      >
        <Sparkles className="size-5 text-gold" />
      </button>

      {open ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("guestAssistantTitle")}
            className="flex h-[85dvh] w-full max-w-md flex-col rounded-t-[2rem] bg-cream shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center gap-3 border-b border-sand px-5 py-4">
              <span className="grid size-9 place-items-center rounded-full bg-cedar text-white">
                <Sparkles className="size-4" />
              </span>
              <h2 className="flex-1 font-bold">{t("guestAssistantTitle")}</h2>
              {messages.length > 0 ? (
                <button type="button" onClick={() => setMessages([])} aria-label={t("newChat")} className="rounded-full p-2 hover:bg-sand">
                  <RotateCcw className="size-4" />
                </button>
              ) : null}
              <button type="button" onClick={() => setOpen(false)} aria-label={t("close")} className="rounded-full p-2 hover:bg-sand">
                <X className="size-5" />
              </button>
            </header>

            <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
              <ChatBubble role="assistant">{t("guestAssistantIntro")}</ChatBubble>
              {messages.map((message, index) => (
                <div key={index} className="space-y-2">
                  <ChatBubble role={message.role}>
                    <span className={message.failed ? "text-terracotta" : undefined}>{message.content}</span>
                  </ChatBubble>
                  {message.suggestedItemIds?.length ? (
                    <div className="ms-9">
                      <SuggestedItems itemIds={message.suggestedItemIds} />
                    </div>
                  ) : null}
                </div>
              ))}
              {busy ? <ThinkingBubble /> : null}
              {messages.length === 0 && !busy ? (
                <div className="ms-9">
                  <StarterChips prompts={starters[locale]} onPick={ask} />
                </div>
              ) : null}
            </div>

            <div className="space-y-2 border-t border-sand p-3">
              <ChatInput value={draft} onChange={setDraft} onSubmit={() => ask(draft.trim())} busy={busy} />
              <p className="text-center text-[11px] text-muted">{t("aiDisclaimer")}</p>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
