"use client";

import { useState } from "react";
import { ChefHat, Clock } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { TranslationKey } from "@/lib/i18n";
import type { Order, OrderStatus } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";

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
      </header>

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

function OrderCard({ order }: { order: Order }) {
  const { t, pick } = useLocale();
  const { slug, refresh } = useDashboard();
  const [busy, setBusy] = useState<OrderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const action = nextAction[order.status];
  const waiting = minutesSince(order.createdAt);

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

  return (
    <Card className={cn("space-y-3 p-4", order.status === "cancelled" && "opacity-60")}>
      <div className="flex items-center justify-between">
        {order.pickup ? (
          <span className="font-bold text-cedar">
            {t("walletPickup")} · {order.pickup.name} · <span className="font-mono" dir="ltr">{order.pickup.code}</span>
          </span>
        ) : (
          <span className="font-bold">
            {t("table")} {order.table}
          </span>
        )}
        <span className="text-xs text-muted" dir="ltr">
          #{order.number}
        </span>
      </div>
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
      {error ? <p className="text-xs text-terracotta">{error}</p> : null}
      {action ? (
        <div className="flex gap-2">
          <Button className="flex-1 py-2 text-xs" loading={busy === action.status} onClick={() => move(action.status)}>
            {t(action.label)}
          </Button>
          {order.status === "new" ? (
            <Button
              variant="danger"
              className="px-3 py-2 text-xs"
              loading={busy === "cancelled"}
              onClick={() => move("cancelled")}
            >
              {t("cancelOrder")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
