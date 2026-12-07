"use client";

import { use, useState } from "react";
import { CreditCard, Gift, MessageCircle, ShieldCheck, Smartphone } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import type { PaymentMethod, PublicEntity, PublicGiftCard } from "@/lib/types";
import { wallet } from "@/features/guest/device";
import { Field, SubmitRow, VenueShell, fieldClass } from "./venue-shell";

const amounts = [10, 25, 50, 100];
const giftMethods: Array<{ id: PaymentMethod; icon: typeof CreditCard }> = [
  { id: "card", icon: CreditCard },
  { id: "apple_pay", icon: Smartphone },
  { id: "google_pay", icon: Smartphone },
  { id: "whish", icon: Smartphone },
];

/** Buy a gift card, e.g. from abroad for family in Lebanon, and send it on WhatsApp. */
export function GiftScreen({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { t } = useLocale();
  return (
    <VenueShell slug={slug} feature="gift_cards" title={t("giftTitle")}>
      {(entity) => <GiftForm entity={entity} />}
    </VenueShell>
  );
}

function GiftForm({ entity }: { entity: PublicEntity }) {
  const { t, pick } = useLocale();
  const [amount, setAmount] = useState(25);
  const [custom, setCustom] = useState("");
  const [fromName, setFromName] = useState("");
  const [toName, setToName] = useState("");
  const [toPhone, setToPhone] = useState("");
  const [message, setMessage] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ gift: PublicGiftCard; whatsapp?: string } | null>(null);
  const value = custom ? Number(custom) : amount;

  const buy = async () => {
    setBusy(true);
    setError(null);
    try {
      const bought = await api<{ gift: PublicGiftCard; whatsapp?: string }>(`/api/restaurants/${entity.slug}/gifts`, {
        method: "POST",
        body: { amount: value, method, fromName, toName, toPhone, message },
      });
      wallet.add({ slug: entity.slug, business: entity.name, kind: "gift", code: bought.gift.code, label: fill(t("giftFor"), { name: bought.gift.toName }) });
      setResult(bought);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <Card className="space-y-4 text-center">
        <Gift className="mx-auto size-12 text-gold" />
        <p className="font-display text-xl font-bold">{fill(t("giftReady"), { name: result.gift.toName })}</p>
        <div className="rounded-3xl bg-cedar p-5 text-white">
          <p className="text-sm text-white/80">{pick(entity.name)}</p>
          <p className="mt-1 text-4xl font-bold" dir="ltr">
            ${result.gift.amount}
          </p>
          <p className="mt-3 font-mono text-xl tracking-[0.25em]" dir="ltr">
            {result.gift.code}
          </p>
          {result.gift.message ? <p className="mt-3 text-sm italic text-white/85">“{result.gift.message}”</p> : null}
        </div>
        <p className="text-sm text-muted">{t("giftHowToUse")}</p>
        {result.whatsapp ? (
          <a href={result.whatsapp} target="_blank" rel="noreferrer" className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-cedar px-4 py-3 font-semibold text-white">
            <MessageCircle className="size-5" />
            {t("sendOnWhatsapp")}
          </a>
        ) : null}
        <Button variant="secondary" className="w-full" onClick={() => setResult(null)}>
          {t("buyAnother")}
        </Button>
      </Card>
    );
  }

  return (
    <>
      <p className="text-sm text-muted">{t("giftIntro")}</p>
      <Card className="space-y-4">
        <Field label={t("amount")}>
          <div className="grid grid-cols-4 gap-2">
            {amounts.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={!custom && amount === option}
                onClick={() => {
                  setAmount(option);
                  setCustom("");
                }}
                className={cn("rounded-2xl border py-3 font-bold", !custom && amount === option ? "border-cedar bg-cedar-soft text-cedar" : "border-sand bg-white")}
                dir="ltr"
              >
                ${option}
              </button>
            ))}
          </div>
          <input value={custom} onChange={(event) => setCustom(event.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" placeholder={t("otherAmount")} dir="ltr" className={fieldClass} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("fromName")}>
            <input value={fromName} onChange={(event) => setFromName(event.target.value)} className={fieldClass} />
          </Field>
          <Field label={t("toName")}>
            <input value={toName} onChange={(event) => setToName(event.target.value)} className={fieldClass} />
          </Field>
        </div>
        <Field label={t("theirWhatsapp")} hint={t("theirWhatsappHint")}>
          <input value={toPhone} onChange={(event) => setToPhone(event.target.value)} inputMode="tel" placeholder="03 123 456" dir="ltr" className={fieldClass} />
        </Field>
        <Field label={t("giftMessage")}>
          <input value={message} onChange={(event) => setMessage(event.target.value)} maxLength={200} placeholder={t("giftMessagePlaceholder")} className={fieldClass} />
        </Field>
        <Field label={t("paymentMethod")}>
          <div className="grid grid-cols-2 gap-2">
            {giftMethods.map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setMethod(id)}
                className={cn("flex items-center gap-2 rounded-2xl border bg-white px-4 py-3 text-sm font-semibold", method === id ? "border-cedar ring-2 ring-cedar/20" : "border-sand")}
              >
                <Icon className="size-4" />
                {t(id)}
              </button>
            ))}
          </div>
        </Field>
        <SubmitRow busy={busy} disabled={fromName.trim().length < 2 || toName.trim().length < 2 || !(value > 0)} label={fill(t("payAmount"), { amount: `$${value || 0}` })} error={error} onClick={buy} />
        <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="size-3.5" />
          {t("demoPayment")}
        </p>
      </Card>
    </>
  );
}
