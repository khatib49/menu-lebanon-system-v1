"use client";

import { Fragment, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Loader2, SendHorizontal, Sparkles } from "lucide-react";
import { useLocale } from "./locale-provider";
import { cn } from "./ui";

/** Renders **bold** inside one line of assistant text. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : <Fragment key={index}>{part}</Fragment>,
  );
}

/** Minimal, safe formatting for assistant answers: paragraphs, "- " bullets and **bold**. */
export function FormattedText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      blocks.push(
        <ul key={`list-${blocks.length}`} className="list-disc space-y-1 ps-5">
          {bullets.map((bullet, index) => (
            <li key={index}>{inline(bullet)}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (/^[-*•]\s+/.test(trimmed)) {
      bullets.push(trimmed.replace(/^[-*•]\s+/, ""));
    } else {
      flush();
      if (trimmed) {
        blocks.push(<p key={`p-${blocks.length}`}>{inline(trimmed)}</p>);
      }
    }
  }
  flush();
  return <div className="space-y-2">{blocks}</div>;
}

export function ChatBubble({ role, children }: { role: "user" | "assistant"; children: ReactNode }) {
  return (
    <div className={cn("flex", role === "user" ? "justify-end" : "justify-start")}>
      {role === "assistant" ? (
        <span className="me-2 mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-cedar text-white">
          <Sparkles className="size-3.5" />
        </span>
      ) : null}
      <div
        className={cn(
          "max-w-[85%] rounded-3xl px-4 py-3 text-sm leading-relaxed",
          role === "user" ? "rounded-ee-md bg-cedar text-white" : "rounded-es-md border border-sand bg-white",
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function ThinkingBubble() {
  const { t } = useLocale();
  return (
    <ChatBubble role="assistant">
      <span className="inline-flex items-center gap-2 text-muted">
        <Loader2 className="size-4 animate-spin" />
        {t("thinking")}
      </span>
    </ChatBubble>
  );
}

/** Keeps the newest message in view. */
export function useScrollToBottom<T extends HTMLElement>(dependency: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: "smooth" });
  }, [dependency]);
  return ref;
}

export function StarterChips({ prompts, onPick, disabled }: { prompts: string[]; onPick: (prompt: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {prompts.map((prompt) => (
        <button
          key={prompt}
          type="button"
          disabled={disabled}
          onClick={() => onPick(prompt)}
          className="rounded-full border border-sand bg-white px-3 py-1.5 text-start text-xs font-medium hover:border-cedar hover:text-cedar disabled:opacity-50"
        >
          {prompt}
        </button>
      ))}
    </div>
  );
}

export function ChatInput({
  value,
  onChange,
  onSubmit,
  busy,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
}) {
  const { t, locale } = useLocale();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim() && !busy) {
      onSubmit();
    }
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2 rounded-2xl border border-sand bg-white p-1.5 ps-4 focus-within:border-cedar">
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={t("typeMessage")}
        aria-label={t("typeMessage")}
        maxLength={1000}
        className="min-w-0 flex-1 bg-transparent text-base outline-none sm:text-sm"
      />
      <button
        type="submit"
        disabled={busy || !value.trim()}
        aria-label={t("send")}
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-cedar text-white disabled:opacity-40"
      >
        <SendHorizontal className={cn("size-4", locale === "ar" && "-scale-x-100")} />
      </button>
    </form>
  );
}
