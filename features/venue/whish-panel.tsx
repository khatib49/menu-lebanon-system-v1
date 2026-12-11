"use client";

import { useState } from "react";
import { CheckCircle2, Clock, Copy, Smartphone, XCircle } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Money, cn } from "@/components/ui";
import { fill } from "@/lib/i18n";
import type { WhishInstructions } from "@/lib/types";

export type WhishState = "unsent" | "awaiting" | "confirmed" | "rejected";

/**
 * How to pay with Whish by hand: the business's number (and QR code), the amount and the reference
 * to write in the note. "I've sent it" tells the owner, who confirms once the money arrived.
 */
export function WhishPanel({
  whish,
  state,
  rate,
  busy,
  error,
  onSent,
}: {
  whish: WhishInstructions;
  state: WhishState;
  rate: number;
  busy?: boolean;
  error?: string | null;
  onSent: () => void;
}) {
  const { t } = useLocale();
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (value: string) => {
    void navigator.clipboard?.writeText(value).catch(() => undefined);
    setCopied(value);
    window.setTimeout(() => setCopied(null), 1500);
  };

  return (
    <div className="space-y-3 rounded-3xl border border-sand bg-white p-4 text-start" data-testid="whish-panel">
      <p className="flex items-center gap-2 font-bold">
        <Smartphone className="size-5 text-cedar" />
        {t("whishPayTitle")}
      </p>
      {state === "unsent" ? (
        <ol className="list-decimal space-y-1 ps-5 text-sm text-muted">
          <li>{t("whishStep1")}</li>
          <li>{t("whishStep2")}</li>
          <li>{t("whishStep3")}</li>
        </ol>
      ) : null}
      <div className="grid gap-2 rounded-2xl bg-sand/40 p-3 text-sm">
        <Line label={t("whishSendTo")} value={whish.number} sub={whish.name} copied={copied === whish.number} onCopy={() => copy(whish.number)} />
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted">{t("amount")}</span>
          <Money value={whish.amount} rate={rate} className="items-end font-bold" />
        </div>
        <Line label={t("whishReference")} value={whish.reference} copied={copied === whish.reference} onCopy={() => copy(whish.reference)} mono />
      </div>
      {whish.qr && state === "unsent" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={whish.qr} alt={t("whishQr")} className="mx-auto size-40 rounded-2xl border border-sand object-contain p-1" />
      ) : null}

      {state === "unsent" ? (
        <>
          {error ? <p className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
          <Button className="w-full py-3.5" loading={busy} onClick={onSent}>
            {t("whishSent")}
          </Button>
        </>
      ) : (
        <p
          className={cn(
            "flex items-center gap-2 rounded-2xl p-3 text-sm font-semibold",
            state === "confirmed" ? "bg-cedar-soft text-cedar" : state === "rejected" ? "bg-terracotta-soft text-terracotta" : "bg-gold/15 text-ink",
          )}
          role="status"
        >
          {state === "confirmed" ? <CheckCircle2 className="size-5" /> : state === "rejected" ? <XCircle className="size-5" /> : <Clock className="size-5" />}
          {state === "confirmed" ? t("whishConfirmed") : state === "rejected" ? t("whishRejected") : fill(t("whishWaiting"), { reference: whish.reference })}
        </p>
      )}
    </div>
  );
}

function Line({ label, value, sub, copied, onCopy, mono }: { label: string; value: string; sub?: string; copied: boolean; onCopy: () => void; mono?: boolean }) {
  const { t } = useLocale();
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-2">
        <span className="text-end">
          <bdi dir="ltr" className={cn("block font-bold", mono && "font-mono tracking-wider")}>
            {value}
          </bdi>
          {sub ? <span className="block text-xs text-muted">{sub}</span> : null}
        </span>
        <button type="button" onClick={onCopy} aria-label={`${t("copy")} ${value}`} className="grid size-8 place-items-center rounded-full border border-sand bg-white">
          {copied ? <CheckCircle2 className="size-4 text-cedar" /> : <Copy className="size-4" />}
        </button>
      </span>
    </div>
  );
}
