"use client";

import { useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { ChatBubble, ChatInput, FormattedText, StarterChips, ThinkingBubble, useScrollToBottom } from "@/components/chat";
import { useLocale } from "@/components/locale-provider";
import { Card } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import type { ChatMessage } from "@/lib/assistant";
import { useDashboard } from "./dashboard-shell";

type OwnerChatMessage = ChatMessage & { failed?: boolean };

const starters = {
  ar: [
    "قديش عملنا مبيعات اليوم؟",
    "شو الأصناف الأكثر والأقل مبيعا هالأسبوع؟",
    "قارن هالأسبوع بالأسبوع الماضي",
    "إيمتى أوقات الذروة؟",
    "شو عم يقولوا الزباين؟",
  ],
  en: [
    "How much revenue did we make today?",
    "What are our best and worst sellers this week?",
    "Compare this week with last week",
    "When are our busiest hours?",
    "What are customers saying?",
  ],
};

/** Chat with an AI that knows the restaurant's sales, menu, payments and reviews. */
export function OwnerAssistant() {
  const { t, locale, pick } = useLocale();
  const { slug, data } = useDashboard();
  const [messages, setMessages] = useState<OwnerChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useScrollToBottom<HTMLDivElement>(`${messages.length}-${busy}`);

  const ask = async (question: string) => {
    const history: OwnerChatMessage[] = [...messages.filter((message) => !message.failed), { role: "user", content: question }];
    setMessages(history);
    setDraft("");
    setBusy(true);
    try {
      const answer = await api<{ reply: string }>(`/api/restaurants/${slug}/assistant/owner`, {
        method: "POST",
        body: { locale, messages: history.map(({ role, content }) => ({ role, content })) },
      });
      setMessages([...history, { role: "assistant", content: answer.reply }]);
    } catch (caught) {
      setMessages([
        ...history,
        {
          role: "assistant",
          // Server setup details are not for the owner: a 503 means the assistant is not switched on.
          content: caught instanceof ApiError && caught.status === 503 ? t("aiNotOnYet") : caught instanceof Error ? caught.message : t("aiUnavailable"),
          failed: true,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-4rem)] max-w-3xl flex-col gap-4 lg:h-[calc(100dvh-4rem)]">
      <header className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-cedar text-white">
          <Sparkles className="size-5" />
        </span>
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{t("aiAssistant")}</h1>
          <p className="text-sm text-muted">{pick(data.restaurant.name)}</p>
        </div>
        {messages.length > 0 ? (
          <button
            type="button"
            onClick={() => setMessages([])}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-2 text-xs font-medium"
          >
            <RotateCcw className="size-3.5" />
            {t("newChat")}
          </button>
        ) : null}
      </header>

      <Card className="flex min-h-0 flex-1 flex-col p-0">
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-6">
          <ChatBubble role="assistant">{t("ownerAssistantIntro")}</ChatBubble>
          {messages.map((message, index) => (
            <ChatBubble key={index} role={message.role}>
              {message.role === "assistant" && !message.failed ? (
                <FormattedText text={message.content} />
              ) : (
                <span className={message.failed ? "text-terracotta" : undefined}>{message.content}</span>
              )}
            </ChatBubble>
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
      </Card>
    </div>
  );
}
