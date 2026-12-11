"use client";

import { useState, useSyncExternalStore } from "react";
import { AtSign, CheckCircle2, Copy, ExternalLink, Link2, MessageCircle } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Card } from "@/components/ui";
import { useDashboard } from "./dashboard-shell";

const noSubscribe = () => () => undefined;

/** The business's public menu link, to put in the Instagram bio, story link stickers and WhatsApp. */
export function MenuLinkCard() {
  const { t, pick } = useLocale();
  const { slug, data } = useDashboard();
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const link = `${origin}/${slug}`;
  const [copied, setCopied] = useState(false);
  const shareText = `${pick(data.restaurant.name)} — ${t("menuLinkShareText")} ${link}`;

  const copy = () => {
    void navigator.clipboard?.writeText(link).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-xl bg-cedar-soft text-cedar">
          <Link2 className="size-4" />
        </span>
        <div>
          <h2 className="font-bold">{t("menuLinkTitle")}</h2>
          <p className="text-xs text-muted">{t("menuLinkHint")}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl border border-sand bg-cream px-3 py-2 text-sm" dir="ltr" data-testid="menu-link">
          {link}
        </code>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-2 text-sm font-semibold">
          {copied ? <CheckCircle2 className="size-4 text-cedar" /> : <Copy className="size-4" />}
          {copied ? t("copied") : t("copy")}
        </button>
        <a href={`/${slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-2 text-sm font-semibold">
          <ExternalLink className="size-4" />
          {t("openLink")}
        </a>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-sand bg-white px-3 py-2 text-sm font-semibold"
        >
          <MessageCircle className="size-4" />
          WhatsApp
        </a>
      </div>
      <p className="flex items-start gap-1.5 text-xs text-muted">
        <AtSign className="mt-0.5 size-3.5 shrink-0" />
        {t("menuLinkInstagramTip")}
      </p>
    </Card>
  );
}
