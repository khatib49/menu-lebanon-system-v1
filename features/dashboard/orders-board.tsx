"use client";

import { useState } from "react";
import { Banknote, Car, ChefHat, Clock, Link2, MessageCircle, Smartphone, Store, Utensils } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill, type TranslationKey } from "@/lib/i18n";
import { isUnconfirmed } from "@/lib/whatsapp-order";
import type { Order, OrderStatus } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { TakeawayPauseSwitch } from "./takeaway-settings";
import { WhishConfirmations } from "./whish-confirmations";

const columns: Array<{ status: OrderStatus; label: TranslationKey; tone: string }> = [
  { status: "new", label: "statusNew", tone: "bg-terracotta-soft text-terracotta" },
  { status: "preparing", label: "statusPreparing", tone: "bg-gold/20 text-[#8a6417]" },
  { status: "ready", label: "statusReady", tone: "bg-cedar-soft text-cedar" },
  { status: "served", label: "statusServed", tone: "bg-sand text-muted" },
];

const nextAction: Partial<Record<OrderStatus, { status: OrderStatus; label: TranslationKey }>> = {
  new: { status: "preparing", label: "startPreparing" },
  preparing: { status: "ready", label: "markReady" },
  ready: { status: "served", label: "markServed" },
};

export function OrdersBoard() {
  const { t } = useLocale();
  const { data } = useDashboard();

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-cedar text-white">
          <ChefHat className="size-5" />
        </span>
        <div>
          <h1 className="text-2xl font-bold">{t("orders")}</h1>
          <p className="text-sm text-muted">{t("ordersHint")}</p>
        </div>
        <div className="ms-auto">
          <TakeawayPauseSwitch />
        </div>
      </header>

      <WhishConfirmations />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((column) => {
          const orders = data.orders.filter((order) =>
            column.status === "served"
              ? order.status === "served" || order.status === "cancelled"
              : order.status === column.status,
          );
          return (
            <section key={column.status} className="min-w-0 rounded-3xl bg-sand/40 p-3">
              <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-bold">
                {t(column.label)}
                <span className={cn("rounded-full px-2.5 py-0.5 text-xs", column.tone)}>{orders.length}</span>
              </h2>
              <div className="space-y-3">
                {orders.length === 0 ? <p className="px-1 py-6 text-center text-xs text-muted">—</p> : null}
                {(column.status === "served" ? [...orders].reverse() : orders).map((order) => (
                  <OrderCard key={order.id} order={order} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function minutesSince(iso: string): number {
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
}

/** Dine-in (a table) or Takeaway (picked up at the counter). */
export function OrderTag({ order }: { order: Order }) {
  const { t } = useLocale();
  return order.pickup ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-ink">
      <Store className="size-3" />
      {t("takeaway")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-cedar-soft px-2 py-0.5 text-cedar">
      <Utensils className="size-3" />
      {t("dineIn")}
    </span>
  );
}

/** How a takeaway order is paid: cash at the counter, or Whish (and whether the owner confirmed it). */
function PaymentLine({ order }: { order: Order }) {
  const { t } = useLocale();
  const whish = order.payment?.method === "whish";
  const status = order.payment?.status ?? "unpaid";
  const label = !whish
    ? t("cashAtCounter")
    : status === "confirmed"
      ? t("whishPaidConfirmed")
      : status === "awaiting"
        ? t("whishToConfirmShort")
        : status === "rejected"
          ? t("whishNotReceived")
          : t("whishNotSentYet");
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold",
        whish && status === "confirmed" ? "bg-cedar-soft text-cedar" : whish && status === "rejected" ? "bg-terracotta-soft text-terracotta" : "bg-sand/60",
      )}
    >
      <span className="inline-flex items-center gap-1.5">
        {whish ? <Smartphone className="size-3.5" /> : <Banknote className="size-3.5" />}
        {label}
      </span>
      <Money value={order.total} showLbp={false} />
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  const { t, pick, locale } = useLocale();
  const { slug, refresh } = useDashboard();
  const [busy, setBusy] = useState<OrderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const action = nextAction[order.status];
  const waiting = minutesSince(order.createdAt);
  // The guest was sent to WhatsApp with it: only the staff can tell whether the message arrived.
  const unconfirmed = order.status === "new" && isUnconfirmed(order);

  const move = async (status: OrderStatus) => {
    setBusy(status);
    setError(null);
    try {
      await api(`/api/restaurants/${slug}/orders/${order.id}`, { method: "PATCH", body: { status } });
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(null);
    }
  };

  const outside = Boolean(order.pickup?.arrivedAt) && order.status !== "served" && order.status !== "cancelled";
  return (
    <Card className={cn("space-y-3 p-4", order.status === "cancelled" && "opacity-60", outside && "ring-2 ring-terracotta")}>
      {outside ? (
        <p className="flex items-center gap-2 rounded-xl bg-terracotta-soft px-3 py-2 text-xs font-bold text-terracotta">
          <Car className="size-4" />
          {t("guestOutside")}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
        <OrderTag order={order} />
        {order.fromLink ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-muted">
            <Link2 className="size-3" />
            {t("viaLink")}
          </span>
        ) : null}
        {order.whatsapp ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-sand px-2 py-0.5 text-muted">
            <MessageCircle className="size-3" />
            WhatsApp · <span className="font-mono" dir="ltr">{order.whatsapp.code}</span>
          </span>
        ) : null}
        <span className="ms-auto text-muted" dir="ltr">
          #{order.number}
        </span>
      </div>
      {order.pickup ? (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-bold">
            {order.pickup.name} · <span className="font-mono" dir="ltr">{order.pickup.code}</span>
          </span>
          <span className="text-xs text-muted">
            {order.pickup.at ? new Date(order.pickup.at).toLocaleTimeString(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" }) : t("asap")}
          </span>
        </div>
      ) : null}
      {order.pickup?.car ? (
        <p className="flex items-center gap-1.5 text-xs font-semibold text-cedar">
          <Car className="size-3.5" />
          {t("toTheCar")} · {order.pickup.car}
        </p>
      ) : null}
      {order.pickup ? null : (
        <span className="font-bold">
          {t("table")} {order.table}
        </span>
      )}
      <ul className="space-y-1.5 text-sm">
        {order.lines.map((line, index) => (
          <li key={index}>
            <span className="font-semibold tabular-nums">{line.quantity}×</span> {pick(line.name)}
            {line.modifiers.length || line.note ? (
              <span className="block text-xs text-muted">
                {[...line.modifiers.map(pick), line.note].filter(Boolean).join(" · ")}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
      {order.pickup ? <PaymentLine order={order} /> : null}
      <div className="flex items-center justify-between text-xs">
        <span
          className={cn(
            "inline-flex items-center gap-1",
            order.status !== "served" && order.status !== "cancelled" && waiting >= 20 ? "font-semibold text-terracotta" : "text-muted",
          )}
        >
          <Clock className="size-3.5" />
          {waiting} {t("minutesShort")}
        </span>
        {order.status === "cancelled" ? <span className="text-terracotta">{t("statusCancelled")}</span> : null}
      </div>
      {unconfirmed ? <p className="rounded-xl bg-gold/20 px-3 py-2 text-xs font-semibold">{fill(t("whatsappCheck"), { code: order.whatsapp!.code })}</p> : null}
      {error ? <p className="text-xs text-terracotta">{error}</p> : null}
      {action ? (
        <div className="space-y-2">
          <Button className="w-full py-2.5 text-sm" loading={busy === action.status} onClick={() => move(action.status)}>
            {t(unconfirmed ? "whatsappArrived" : action.label)}
          </Button>
          {order.status === "new" ? (
            <Button
              variant={confirmCancel ? "danger" : "secondary"}
              className="w-full py-2 text-xs"
              loading={busy === "cancelled"}
              onClick={() => (confirmCancel ? move("cancelled") : setConfirmCancel(true))}
            >
              {confirmCancel ? t("tapAgainToCancel") : t(unconfirmed ? "whatsappNeverArrived" : "cancelOrder")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
