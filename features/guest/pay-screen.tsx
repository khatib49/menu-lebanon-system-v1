"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CheckCircle2, CreditCard, Divide, ListChecks, PenLine, ShieldCheck, Smartphone, Star, Wallet } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatTime } from "@/lib/format";
import type { TranslationKey } from "@/lib/i18n";
import type { BillView, Payment, PaymentMethod, SplitMode } from "@/lib/types";
import { useGuest } from "./guest-context";
import { CodeInput } from "./rewards";
import { GuestHeader } from "./guest-shell";

const roundMoney = (value: number): number => Math.round(value * 100) / 100;

type Step = "bill" | "checkout" | "done";

export function PayScreen() {
  const { t } = useLocale();
  const { bill, basePath } = useGuest();
  const [step, setStep] = useState<Step>("bill");
  const [amount, setAmount] = useState(0);
  const [splitMode, setSplitMode] = useState<SplitMode>("full");
  const [itemSelection, setItemSelection] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ payment: Payment; bill: BillView } | null>(null);

  if (step === "done" && result) {
    return <SuccessStep payment={result.payment} bill={result.bill} />;
  }

  return (
    <main className="flex flex-1 flex-col pb-8">
      <GuestHeader
        title={step === "bill" ? t("yourBill") : t("pay")}
        backHref={step === "bill" ? basePath : undefined}
      />
      {bill === undefined ? (
        <Spinner />
      ) : bill === null ? (
        <EmptyBill />
      ) : bill.status === "paid" ? (
        <PaidBill />
      ) : step === "bill" ? (
        <BillStep
          bill={bill}
          splitMode={splitMode}
          setSplitMode={setSplitMode}
          itemSelection={itemSelection}
          setItemSelection={setItemSelection}
          onContinue={(value) => {
            setAmount(value);
            setStep("checkout");
          }}
        />
      ) : (
        <CheckoutStep
          amount={amount}
          splitMode={splitMode}
          itemSelection={itemSelection}
          onBack={() => setStep("bill")}
          onPaid={(paid) => {
            setResult(paid);
            setItemSelection({});
            setStep("done");
          }}
        />
      )}
    </main>
  );
}

function EmptyBill() {
  const { t } = useLocale();
  const { basePath } = useGuest();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-5xl">🧾</p>
      <p className="text-muted">{t("noBill")}</p>
      <Link href={`${basePath}/menu`} className="rounded-2xl bg-cedar px-5 py-3 text-sm font-semibold text-white">
        {t("viewMenu")}
      </Link>
    </div>
  );
}

function PaidBill() {
  const { t } = useLocale();
  const { basePath } = useGuest();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <CheckCircle2 className="size-14 text-cedar" />
      <p className="font-semibold">{t("billPaid")}</p>
      <Link href={basePath} className="text-sm font-medium text-cedar underline">
        {t("backToTable")}
      </Link>
    </div>
  );
}

const splitOptions: Array<{ mode: SplitMode; label: TranslationKey; icon: typeof CreditCard }> = [
  { mode: "full", label: "payFull", icon: CreditCard },
  { mode: "equal", label: "splitEqual", icon: Divide },
  { mode: "items", label: "payItems", icon: ListChecks },
  { mode: "custom", label: "customAmount", icon: PenLine },
];

function BillStep({
  bill,
  splitMode,
  setSplitMode,
  itemSelection,
  setItemSelection,
  onContinue,
}: {
  bill: BillView;
  splitMode: SplitMode;
  setSplitMode: (mode: SplitMode) => void;
  itemSelection: Record<string, number>;
  setItemSelection: (selection: Record<string, number>) => void;
  onContinue: (amount: number) => void;
}) {
  const { t, pick } = useLocale();
  const { restaurant, has } = useGuest();
  const { remaining, total, paid } = bill.summary;
  const [people, setPeople] = useState(Math.max(bill.guests, 2));
  const [shares, setShares] = useState(1);
  const [customAmount, setCustomAmount] = useState("");

  const amount = useMemo(() => {
    switch (splitMode) {
      case "full":
        return remaining;
      case "equal":
        return Math.min(roundMoney((remaining * shares) / people), remaining);
      case "items":
        return Math.min(
          roundMoney(
            bill.lines.reduce((sum, line) => sum + line.unitPrice * (itemSelection[line.id] ?? 0), 0),
          ),
          remaining,
        );
      case "custom":
        return Math.min(roundMoney(Number(customAmount) || 0), remaining);
    }
  }, [splitMode, remaining, shares, people, bill.lines, itemSelection, customAmount]);

  return (
    <div className="flex flex-col gap-4 p-4">
      <Card className="p-0">
        <ul className="divide-y divide-sand">
          {bill.lines.map((line) => {
            const fullyPaid = line.paidQuantity >= line.quantity;
            return (
              <li key={line.id} className={cn("flex items-start gap-3 px-5 py-3", fullyPaid && "opacity-50")}>
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md bg-sand text-xs font-bold tabular-nums">
                  {line.quantity}
                </span>
                <span className="flex-1">
                  <span className={cn("block text-sm font-medium", fullyPaid && "line-through")}>
                    {pick(line.name)}
                  </span>
                  {line.modifiers.length || line.note ? (
                    <span className="block text-xs text-muted">
                      {[...line.modifiers.map(pick), line.note].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                </span>
                <Money value={line.unitPrice * line.quantity} showLbp={false} className="text-sm" />
              </li>
            );
          })}
        </ul>
        <div className="space-y-1.5 border-t border-sand px-5 py-4 text-sm">
          {bill.discounts.length ? (
            <>
              <Row label={t("subtotal")} value={bill.summary.subtotal} />
              {bill.discounts.map((discount) => (
                <Row
                  key={discount.id}
                  label={`${pick(discount.label)}${discount.percent !== undefined ? ` (${discount.percent}%)` : ""}`}
                  value={-(discount.amount ?? 0)}
                  className="text-cedar"
                />
              ))}
            </>
          ) : null}
          <Row label={t("total")} value={total} />
          {paid > 0 ? <Row label={t("paid")} value={-paid} className="text-cedar" /> : null}
          <div className="flex items-center justify-between pt-1 text-base font-bold">
            <span>{t("leftToPay")}</span>
            <Money value={remaining} rate={restaurant.lbpRate} className="items-end" />
          </div>
          <p className="pt-1 text-xs text-muted">{t("vatIncluded")}</p>
        </div>
      </Card>

      {has("rewards") ? (
        <details className="rounded-3xl border border-sand bg-white px-5 py-3">
          <summary className="cursor-pointer text-sm font-semibold">{t("haveACode")}</summary>
          <div className="pt-3">
            <CodeInput />
          </div>
        </details>
      ) : null}

      <section>
        <h2 className="mb-3 font-bold">{t("howToPay")}</h2>
        <div className="grid grid-cols-2 gap-2">
          {splitOptions.map(({ mode, label, icon: Icon }) => (
            <button
              key={mode}
              type="button"
              onClick={() => setSplitMode(mode)}
              className={cn(
                "flex flex-col items-start gap-2 rounded-2xl border bg-white p-4 text-start text-sm font-semibold transition",
                splitMode === mode ? "border-cedar ring-2 ring-cedar/20" : "border-sand",
              )}
            >
              <Icon className={cn("size-5", splitMode === mode ? "text-cedar" : "text-muted")} />
              {t(label)}
            </button>
          ))}
        </div>
      </section>

      {splitMode === "equal" ? (
        <Card className="space-y-4">
          <Counter label={t("people")} value={people} min={2} max={30} onChange={(value) => {
            setPeople(value);
            setShares((current) => Math.min(current, value));
          }} />
          <Counter label={t("sharesYouPay")} value={shares} min={1} max={people} onChange={setShares} />
        </Card>
      ) : null}

      {splitMode === "items" ? (
        <Card className="p-0">
          <p className="px-5 pt-4 text-sm font-semibold">{t("selectItems")}</p>
          <ul className="divide-y divide-sand">
            {bill.lines.map((line) => {
              const unpaid = line.quantity - line.paidQuantity;
              const chosen = itemSelection[line.id] ?? 0;
              return (
                <li key={line.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex-1 text-sm">
                    {pick(line.name)}
                    {unpaid === 0 ? <span className="ms-2 text-xs text-cedar">· {t("alreadyPaid")}</span> : null}
                  </span>
                  {unpaid > 0 ? (
                    <div className="flex items-center gap-2" dir="ltr">
                      <button
                        type="button"
                        className="grid size-7 place-items-center rounded-full border border-sand"
                        onClick={() => setItemSelection({ ...itemSelection, [line.id]: Math.max(chosen - 1, 0) })}
                      >
                        −
                      </button>
                      <span className="w-8 text-center text-sm tabular-nums">
                        {chosen}/{unpaid}
                      </span>
                      <button
                        type="button"
                        className="grid size-7 place-items-center rounded-full border border-sand"
                        onClick={() => setItemSelection({ ...itemSelection, [line.id]: Math.min(chosen + 1, unpaid) })}
                      >
                        +
                      </button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Card>
      ) : null}

      {splitMode === "custom" ? (
        <Card>
          <label className="text-sm font-semibold">
            {t("enterAmount")}
            <div className="mt-2 flex items-center gap-2 rounded-2xl border border-sand px-4 py-3 focus-within:border-cedar" dir="ltr">
              <span className="text-muted">$</span>
              <input
                inputMode="decimal"
                value={customAmount}
                onChange={(event) => setCustomAmount(event.target.value.replace(/[^\d.]/g, ""))}
                placeholder="0.00"
                className="w-full bg-transparent text-lg font-semibold outline-none"
              />
            </div>
          </label>
        </Card>
      ) : null}

      <div className="sticky bottom-0 -mx-4 mt-2 border-t border-sand bg-cream/95 p-4 backdrop-blur">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm text-muted">{t("yourShare")}</span>
          <Money value={amount} rate={restaurant.lbpRate} className="items-end text-lg font-bold" />
        </div>
        <Button className="w-full" disabled={amount <= 0} onClick={() => onContinue(amount)}>
          {t("continue")}
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className={cn("flex items-center justify-between", className)}>
      <span>{label}</span>
      <Money value={value} showLbp={false} />
    </div>
  );
}

function Counter({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm font-medium">{label}</span>
      <div className="flex items-center gap-3" dir="ltr">
        <button
          type="button"
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="grid size-9 place-items-center rounded-full border border-sand bg-white disabled:opacity-40"
        >
          −
        </button>
        <span className="w-6 text-center font-bold tabular-nums">{value}</span>
        <button
          type="button"
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="grid size-9 place-items-center rounded-full border border-sand bg-white disabled:opacity-40"
        >
          +
        </button>
      </div>
    </div>
  );
}

const methods: Array<{ id: PaymentMethod; icon: typeof CreditCard }> = [
  { id: "card", icon: CreditCard },
  { id: "apple_pay", icon: Smartphone },
  { id: "google_pay", icon: Smartphone },
  { id: "wallet", icon: Wallet },
];

function CheckoutStep({
  amount,
  splitMode,
  itemSelection,
  onBack,
  onPaid,
}: {
  amount: number;
  splitMode: SplitMode;
  itemSelection: Record<string, number>;
  onBack: () => void;
  onPaid: (result: { payment: Payment; bill: BillView }) => void;
}) {
  const { t } = useLocale();
  const { restaurant, slug, table, setBill } = useGuest();
  const [tipPercent, setTipPercent] = useState<number | "custom">(10);
  const [customTip, setCustomTip] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tip =
    tipPercent === "custom"
      ? Math.min(roundMoney(Number(customTip) || 0), amount)
      : roundMoney((amount * tipPercent) / 100);
  const charge = roundMoney(amount + tip);

  const pay = async () => {
    setPaying(true);
    setError(null);
    try {
      // Simulates the time a real payment provider takes to authorize.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const result = await api<{ payment: Payment; bill: BillView }>(
        `/api/restaurants/${slug}/tables/${table}/bill/payments`,
        {
          method: "POST",
          body: {
            splitMode,
            method,
            tip,
            amount,
            lines:
              splitMode === "items"
                ? Object.entries(itemSelection)
                    .filter(([, quantity]) => quantity > 0)
                    .map(([lineId, quantity]) => ({ lineId, quantity }))
                : undefined,
          },
        },
      );
      setBill(result.bill);
      onPaid(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <Card className="text-center">
        <p className="text-sm text-muted">{t("yourShare")}</p>
        <Money value={amount} rate={restaurant.lbpRate} className="mt-1 items-center text-3xl font-bold" />
        <button type="button" onClick={onBack} className="mx-auto mt-2 block text-xs font-medium text-cedar underline">
          {t("back")}
        </button>
      </Card>

      <section>
        <h2 className="mb-3 font-bold">{t("addTip")}</h2>
        <div className="grid grid-cols-5 gap-2">
          {restaurant.tipPresets.map((percent) => (
            <button
              key={percent}
              type="button"
              onClick={() => setTipPercent(percent)}
              className={cn(
                "rounded-2xl border bg-white py-3 text-sm font-semibold",
                tipPercent === percent ? "border-cedar bg-cedar-soft text-cedar" : "border-sand",
              )}
            >
              {percent === 0 ? t("noTip") : `${percent}%`}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setTipPercent("custom")}
            className={cn(
              "rounded-2xl border bg-white py-3 text-sm font-semibold",
              tipPercent === "custom" ? "border-cedar bg-cedar-soft text-cedar" : "border-sand",
            )}
          >
            {t("customTip")}
          </button>
        </div>
        {tipPercent === "custom" ? (
          <div className="mt-2 flex items-center gap-2 rounded-2xl border border-sand bg-white px-4 py-3" dir="ltr">
            <span className="text-muted">$</span>
            <input
              inputMode="decimal"
              value={customTip}
              onChange={(event) => setCustomTip(event.target.value.replace(/[^\d.]/g, ""))}
              placeholder="0.00"
              className="w-full bg-transparent font-semibold outline-none"
            />
          </div>
        ) : null}
      </section>

      <section>
        <h2 className="mb-3 font-bold">{t("paymentMethod")}</h2>
        <div className="grid grid-cols-2 gap-2">
          {methods.map(({ id, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMethod(id)}
              className={cn(
                "flex items-center gap-2 rounded-2xl border bg-white px-4 py-3 text-sm font-semibold",
                method === id ? "border-cedar ring-2 ring-cedar/20" : "border-sand",
              )}
            >
              <Icon className="size-4" />
              {t(id)}
            </button>
          ))}
        </div>
      </section>

      <Card className="space-y-1.5 text-sm">
        <Row label={t("amount")} value={amount} />
        <Row label={t("tip")} value={tip} />
        <div className="flex items-center justify-between border-t border-sand pt-2 text-base font-bold">
          <span>{t("youPay")}</span>
          <Money value={charge} rate={restaurant.lbpRate} className="items-end" />
        </div>
      </Card>

      {error ? <p className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}

      <Button className="w-full py-4 text-base" loading={paying} onClick={pay}>
        {paying ? (
          t("processing")
        ) : (
          <>
            {t("pay")} <bdi dir="ltr">${charge.toFixed(2)}</bdi>
          </>
        )}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted">
        <ShieldCheck className="size-3.5" />
        {t("demoPayment")}
      </p>
    </div>
  );
}

function SuccessStep({ payment, bill }: { payment: Payment; bill: BillView }) {
  const { t, locale, pick } = useLocale();
  const { restaurant, slug, table, basePath } = useGuest();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [reviewed, setReviewed] = useState(false);

  const sendReview = async () => {
    setSending(true);
    try {
      await api(`/api/restaurants/${slug}/tables/${table}/reviews`, { method: "POST", body: { rating, comment } });
      setReviewed(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="flex flex-1 flex-col gap-4 p-4">
      <div className="flex flex-col items-center gap-2 pt-8 text-center">
        <CheckCircle2 className="size-16 text-cedar" />
        <h1 className="text-2xl font-bold">{t("paymentDone")}</h1>
        <p className="text-muted">{t("thanks")}</p>
      </div>

      <Card className="space-y-2 text-sm">
        <p className="font-bold">{t("receipt")}</p>
        <div className="flex justify-between text-muted">
          <span>
            {pick(restaurant.name)} · {t("table")} {table}
          </span>
          <span dir="ltr">{formatTime(payment.createdAt, locale)}</span>
        </div>
        <Row label={t("amount")} value={payment.amount} />
        <Row label={t("tip")} value={payment.tip} />
        <div className="flex justify-between border-t border-sand pt-2 font-bold">
          <span>{t("total")}</span>
          <Money value={payment.total} rate={restaurant.lbpRate} className="items-end" />
        </div>
        <p className="text-xs text-muted">
          {t(payment.method)} · #{payment.id.slice(-6).toUpperCase()}
        </p>
        {bill.status === "open" ? (
          <p className="rounded-xl bg-sand/60 p-2 text-xs">
            {t("leftToPay")}: <Money value={bill.summary.remaining} showLbp={false} />
          </p>
        ) : null}
      </Card>

      <Card>
        {reviewed ? (
          <p className="text-center font-semibold text-cedar">{t("reviewThanks")}</p>
        ) : (
          <div className="space-y-3">
            <p className="text-center font-bold">{t("rateVisit")}</p>
            <div className="flex justify-center gap-2" dir="ltr">
              {[1, 2, 3, 4, 5].map((value) => (
                <button key={value} type="button" onClick={() => setRating(value)} aria-label={`${value}`}>
                  <Star className={cn("size-9", value <= rating ? "fill-gold text-gold" : "text-sand")} />
                </button>
              ))}
            </div>
            {rating > 0 ? (
              <>
                <textarea
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder={t("commentPlaceholder")}
                  rows={3}
                  maxLength={500}
                  className="w-full rounded-2xl border border-sand p-3 text-sm outline-none focus:border-cedar"
                />
                <Button className="w-full" loading={sending} onClick={sendReview}>
                  {t("sendReview")}
                </Button>
              </>
            ) : null}
          </div>
        )}
      </Card>

      <Link href={basePath} className="py-2 text-center text-sm font-medium text-cedar underline">
        {t("backToTable")}
      </Link>
    </main>
  );
}
