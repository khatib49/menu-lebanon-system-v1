"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Banknote, CheckCircle2, CreditCard, Divide, ExternalLink, ListChecks, PenLine, ShieldCheck, Smartphone, Stamp, Star, UserRound, Wallet } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatTime } from "@/lib/format";
import { fill, type TranslationKey } from "@/lib/i18n";
import type { BillView, Payment, PaymentMethod, PendingPayment, SplitMode, WhishInstructions } from "@/lib/types";
import { WhishPanel } from "@/features/venue/whish-panel";
import { useGuest } from "./guest-context";
import { deviceId, guestName, wallet } from "./device";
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
      ) : bill.status === "paid" && step !== "checkout" ? (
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
  const { total, paid } = bill.summary;
  // Whish transfers waiting for the owner's confirmation are not paid twice.
  const awaiting = bill.summary.awaiting ?? 0;
  const remaining = roundMoney(Math.max(bill.summary.remaining - awaiting, 0));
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
                    {line.guestName ? <span className="ms-1.5 text-xs font-normal text-muted">· {line.guestName}</span> : null}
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
          {awaiting > 0 ? <Row label={t("whishAwaitingRow")} value={-awaiting} className="text-muted" /> : null}
          <div className="flex items-center justify-between pt-1 text-base font-bold">
            <span>{t("leftToPay")}</span>
            <Money value={remaining} rate={restaurant.lbpRate} className="items-end" />
          </div>
          <p className="pt-1 text-xs text-muted">{t("vatIncluded")}</p>
        </div>
      </Card>

      {has("rewards") || has("gift_cards") ? (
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
          <div className="flex items-center justify-between gap-2 px-5 pt-4">
            <p className="text-sm font-semibold">{t("selectItems")}</p>
            {bill.lines.some((line) => line.guestId === deviceId() && line.paidQuantity < line.quantity) ? (
              <button
                type="button"
                onClick={() =>
                  setItemSelection(
                    Object.fromEntries(
                      bill.lines
                        .filter((line) => line.guestId === deviceId() && line.paidQuantity < line.quantity)
                        .map((line) => [line.id, line.quantity - line.paidQuantity]),
                    ),
                  )
                }
                className="rounded-full bg-cedar-soft px-3 py-1 text-xs font-semibold text-cedar"
              >
                {t("selectMine")}
              </button>
            ) : null}
          </div>
          <ul className="divide-y divide-sand">
            {bill.lines.map((line) => {
              const unpaid = line.quantity - line.paidQuantity;
              const chosen = itemSelection[line.id] ?? 0;
              return (
                <li key={line.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex-1 text-sm">
                    {pick(line.name)}
                    {line.guestName ? <span className="ms-1.5 text-xs text-muted">· {line.guestName}</span> : null}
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
  { id: "whish", icon: Smartphone },
  { id: "omt", icon: Smartphone },
  { id: "cash", icon: Banknote },
];

/** Who serves the table, if the owner assigned someone: the tip goes to them. */
function useWaiter(): string | null {
  const { slug, table } = useGuest();
  const [waiter, setWaiter] = useState<string | null>(null);
  useEffect(() => {
    api<{ waiter: { name: string } | null }>(`/api/restaurants/${slug}/tables/${table}/waiter`)
      .then((data) => setWaiter(data.waiter?.name ?? null))
      .catch(() => undefined);
  }, [slug, table]);
  return waiter;
}

/** Cash in dollars and pounds: what is still missing, or the change to give back (pounds rounded down to 1,000). */
function cashSummary(charge: number, usd: number, lbp: number, rate: number): { missing: number; changeUsd: number; changeLbp: number } {
  const given = usd + lbp / rate;
  const change = Math.round((given - charge) * 100) / 100;
  return {
    missing: change < 0 ? -change : 0,
    changeUsd: Math.max(change, 0),
    changeLbp: Math.floor((Math.max(change, 0) * rate) / 1000) * 1000,
  };
}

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
  const [cashUsd, setCashUsd] = useState("");
  const [cashLbp, setCashLbp] = useState("");
  const waiter = useWaiter();
  const [whishStart, setWhishStart] = useState<{ pending: PendingPayment; whish: WhishInstructions } | null>(null);

  const tip =
    tipPercent === "custom"
      ? Math.min(roundMoney(Number(customTip) || 0), amount)
      : roundMoney((amount * tipPercent) / 100);
  const charge = roundMoney(amount + tip);
  const cash = cashSummary(charge, Number(cashUsd) || 0, Number(cashLbp) || 0, restaurant.lbpRate);

  const manualWhish = method === "whish" && Boolean(restaurant.options.whish?.number);

  const pay = async () => {
    setPaying(true);
    setError(null);
    try {
      if (!manualWhish) {
        // Simulates the time a real payment provider takes to authorize.
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      const result = await api<{ payment?: Payment; bill: BillView; pending?: PendingPayment; whish?: WhishInstructions }>(
        `/api/restaurants/${slug}/tables/${table}/bill/payments`,
        {
          method: "POST",
          body: {
            splitMode,
            method,
            tip,
            amount,
            cash: method === "cash" ? { usd: Number(cashUsd) || 0, lbp: Number(cashLbp) || 0 } : undefined,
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
      if (result.pending && result.whish) {
        setWhishStart({ pending: result.pending, whish: result.whish });
      } else if (result.payment) {
        onPaid({ payment: result.payment, bill: result.bill });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setPaying(false);
    }
  };

  if (whishStart) {
    return <WhishTableStep start={whishStart} onBack={() => setWhishStart(null)} onPaid={onPaid} />;
  }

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
        <h2 className="mb-1 font-bold">{t("addTip")}</h2>
        {waiter ? (
          <p className="mb-3 flex items-center gap-1.5 text-sm text-muted">
            <UserRound className="size-4 text-cedar" />
            {fill(t("servedByTipGoes"), { name: waiter })}
          </p>
        ) : (
          <div className="mb-3" />
        )}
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
        {manualWhish ? (
          <p className="mt-2 text-xs text-muted">{fill(t("whishManualHint"), { number: restaurant.options.whish!.number })}</p>
        ) : method === "whish" || method === "omt" ? (
          <p className="mt-2 text-xs text-muted">{t("walletPayHint")}</p>
        ) : null}
        {method === "cash" ? (
          <Card className="mt-3 space-y-3">
            <p className="text-sm font-semibold">{t("cashGiven")}</p>
            <div className="grid grid-cols-2 gap-2" dir="ltr">
              <label className="flex items-center gap-1 rounded-2xl border border-sand px-3 py-2.5">
                <span className="text-muted">$</span>
                <input inputMode="decimal" aria-label={t("cashUsd")} value={cashUsd} onChange={(event) => setCashUsd(event.target.value.replace(/[^\d.]/g, ""))} placeholder="0" className="w-full bg-transparent font-semibold outline-none" />
              </label>
              <label className="flex items-center gap-1 rounded-2xl border border-sand px-3 py-2.5">
                <span className="text-xs text-muted">LBP</span>
                <input inputMode="numeric" aria-label={t("cashLbp")} value={cashLbp} onChange={(event) => setCashLbp(event.target.value.replace(/\D/g, ""))} placeholder="0" className="w-full bg-transparent font-semibold outline-none" />
              </label>
            </div>
            {cash.missing > 0 ? (
              <p className="text-sm text-terracotta">
                {t("cashMissing")}: <Money value={cash.missing} rate={restaurant.lbpRate} className="inline-flex" />
              </p>
            ) : (
              <p className="text-sm font-semibold text-cedar">
                {t("yourChange")}: <bdi dir="ltr">${cash.changeUsd.toFixed(2)}</bdi> {t("or")} <bdi dir="ltr">LBP {cash.changeLbp.toLocaleString("en-US")}</bdi>
              </p>
            )}
          </Card>
        ) : null}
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

      <Button className="w-full py-4 text-base" loading={paying} disabled={method === "cash" && cash.missing > 0} onClick={pay}>
        {paying ? (
          t("processing")
        ) : manualWhish ? (
          <>
            {t("payWithWhish")} <bdi dir="ltr">${charge.toFixed(2)}</bdi>
          </>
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

/**
 * Whish to the business's own number: the guest sends the money, taps "I've sent it", and waits
 * here until the owner confirms it from the dashboard. Then it shows the usual thank-you step.
 */
function WhishTableStep({
  start,
  onBack,
  onPaid,
}: {
  start: { pending: PendingPayment; whish: WhishInstructions };
  onBack: () => void;
  onPaid: (result: { payment: Payment; bill: BillView }) => void;
}) {
  const { t } = useLocale();
  const { restaurant, slug, table, setBill } = useGuest();
  const [pending, setPending] = useState(start.pending);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paidRef = useRef(onPaid);
  useEffect(() => {
    paidRef.current = onPaid;
  });

  useEffect(() => {
    if (pending.status !== "awaiting") {
      return;
    }
    const check = async () => {
      const data = await api<{ pending: PendingPayment }>(`/api/restaurants/${slug}/tables/${table}/bill/pending/${pending.id}`).catch(() => null);
      if (!data || data.pending.status === "awaiting") {
        return;
      }
      setPending(data.pending);
      if (data.pending.status === "confirmed") {
        const { bill } = await api<{ bill: BillView }>(`/api/restaurants/${slug}/tables/${table}/bill`);
        setBill(bill);
        const payment = bill.payments.find((candidate) => candidate.id === data.pending.paymentId);
        if (payment) {
          paidRef.current({ payment, bill });
        }
      }
    };
    const interval = window.setInterval(() => void check(), 3000);
    return () => window.clearInterval(interval);
  }, [pending.id, pending.status, slug, table, setBill]);

  const markSent = async () => {
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ bill: BillView; pending: PendingPayment }>(`/api/restaurants/${slug}/tables/${table}/bill/pending/${pending.id}`, { method: "POST" });
      setBill(data.bill);
      setPending(data.pending);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 p-4">
      <WhishPanel whish={start.whish} state={pending.status} rate={restaurant.lbpRate} busy={busy} error={error} onSent={markSent} />
      {pending.status === "unsent" || pending.status === "rejected" ? (
        <Button variant="secondary" className="w-full" onClick={onBack}>
          {t("chooseAnotherMethod")}
        </Button>
      ) : null}
    </div>
  );
}

function SuccessStep({ payment, bill }: { payment: Payment; bill: BillView }) {
  const { t, locale, pick } = useLocale();
  const { restaurant, slug, table, has, basePath } = useGuest();
  const waiter = useWaiter();
  const [rating, setRating] = useState(0);
  const [staffRating, setStaffRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [reviewed, setReviewed] = useState<{ googleReviewUrl?: string } | null>(null);

  const sendReview = async () => {
    setSending(true);
    try {
      const result = await api<{ googleReviewUrl?: string }>(`/api/restaurants/${slug}/tables/${table}/reviews`, {
        method: "POST",
        body: { rating, comment, staffRating: waiter && staffRating ? staffRating : undefined },
      });
      setReviewed(result);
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
        {payment.cash ? (
          <p className="rounded-xl bg-cedar-soft p-2 text-xs font-semibold text-cedar">
            {t("yourChange")}: <bdi dir="ltr">${payment.cash.changeUsd.toFixed(2)}</bdi> {t("or")}{" "}
            <bdi dir="ltr">LBP {payment.cash.changeLbp.toLocaleString("en-US")}</bdi>
          </p>
        ) : null}
        <p className="text-xs text-muted">
          {t(payment.method)} · #{payment.id.slice(-6).toUpperCase()}
        </p>
        {bill.status === "open" ? (
          <p className="rounded-xl bg-sand/60 p-2 text-xs">
            {t("leftToPay")}: <Money value={bill.summary.remaining} showLbp={false} />
          </p>
        ) : null}
      </Card>

      {has("rewards") && restaurant.options.stampCard.enabled ? <StampCollector paymentId={payment.id} /> : null}

      <Card>
        {reviewed ? (
          <div className="space-y-3 text-center">
            <p className="font-semibold text-cedar">{t("reviewThanks")}</p>
            {reviewed.googleReviewUrl ? (
              <>
                <p className="text-sm text-muted">{t("shareOnGoogleHint")}</p>
                <a
                  href={reviewed.googleReviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white"
                >
                  <ExternalLink className="size-4" />
                  {t("shareOnGoogle")}
                </a>
              </>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-center font-bold">{t("rateVisit")}</p>
            <Stars value={rating} onChange={setRating} />
            {rating > 0 ? (
              <>
                {waiter ? (
                  <div className="space-y-1 rounded-2xl bg-sand/40 p-3 text-center">
                    <p className="text-sm font-semibold">{fill(t("rateWaiter"), { name: waiter })}</p>
                    <Stars value={staffRating} onChange={setStaffRating} small />
                  </div>
                ) : null}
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

function Stars({ value, onChange, small = false }: { value: number; onChange: (value: number) => void; small?: boolean }) {
  return (
    <div className="flex justify-center gap-2" dir="ltr">
      {[1, 2, 3, 4, 5].map((star) => (
        <button key={star} type="button" onClick={() => onChange(star)} aria-label={`${star}`}>
          <Star className={cn(small ? "size-7" : "size-9", star <= value ? "fill-gold text-gold" : "text-sand")} />
        </button>
      ))}
    </div>
  );
}

/** Collects this visit's stamp with the guest's phone; a full card gives a free dish code. */
function StampCollector({ paymentId }: { paymentId: string }) {
  const { t, locale } = useLocale();
  const { slug, restaurant } = useGuest();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState(() => guestName.get());
  const [needName, setNeedName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ stamps: number; stampsNeeded: number; rewardCode?: string } | null>(null);

  const collect = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ stamps: number; stampsNeeded: number; rewardCode?: string }>(`/api/restaurants/${slug}/stamps`, {
        method: "POST",
        body: { phone, name: name || undefined, paymentId, locale },
      });
      setStatus(result);
      const business = restaurant.name;
      wallet.add({ slug, business, kind: "stamps", code: phone.replace(/\D/g, "").slice(-4), label: t("stampCard"), progress: { stamps: result.stamps, needed: result.stampsNeeded } });
      if (result.rewardCode) {
        wallet.add({ slug, business, kind: "reward", code: result.rewardCode, label: t("stampReward") });
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : t("somethingWrong");
      if (/name/i.test(message)) {
        setNeedName(true);
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  };

  const needed = restaurant.options.stampCard.stampsNeeded;
  return (
    <Card className="space-y-3">
      <p className="flex items-center gap-2 font-bold">
        <Stamp className="size-5 text-gold" />
        {t("stampCard")}
      </p>
      {status ? (
        <>
          <div className="flex flex-wrap gap-1.5" aria-label={`${status.stamps} / ${status.stampsNeeded}`}>
            {Array.from({ length: status.stampsNeeded }, (_, index) => (
              <span key={index} className={cn("grid size-8 place-items-center rounded-full border-2", index < status.stamps ? "border-gold bg-gold text-on-gold" : "border-sand")}>
                {index < status.stamps ? "★" : ""}
              </span>
            ))}
          </div>
          {status.rewardCode ? (
            <p className="rounded-xl bg-cedar-soft p-3 text-sm font-semibold text-cedar">
              {t("stampCardFull")} <span className="font-mono tracking-widest" dir="ltr">{status.rewardCode}</span>
            </p>
          ) : (
            <p className="text-sm text-muted">{fill(t("stampsLeft"), { count: status.stampsNeeded - status.stamps })}</p>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-muted">{fill(t("stampCardHint"), { count: needed })}</p>
          <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" dir="ltr" placeholder="03 123 456" aria-label={t("phone")} className="w-full rounded-2xl border border-sand px-4 py-3 text-sm outline-none focus:border-cedar" />
          {needName ? (
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("yourName")} aria-label={t("yourName")} className="w-full rounded-2xl border border-sand px-4 py-3 text-sm outline-none focus:border-cedar" />
          ) : null}
          {error ? <p className="text-xs text-terracotta">{error}</p> : null}
          <Button className="w-full" variant="secondary" loading={busy} disabled={!phone.trim()} onClick={collect}>
            {t("collectStamp")}
          </Button>
        </>
      )}
    </Card>
  );
}
