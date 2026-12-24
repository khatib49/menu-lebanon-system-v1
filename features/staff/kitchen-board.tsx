"use client";

import { useLocale } from "@/components/locale-provider";
import { Card, cn } from "@/components/ui";
import { formatTime } from "@/lib/format";
import { fill, type TranslationKey } from "@/lib/i18n";
import type { OrderStatus, StaffBoard, StaffOrder } from "@/lib/types";
import { ActButton } from "./act-button";
import { OrderLines, Waiting } from "./order-lines";
import type { StaffAct } from "./staff-app";

const columns: Array<{ status: OrderStatus; label: TranslationKey; tone: string; next?: { status: OrderStatus; label: TranslationKey } }> = [
  { status: "new", label: "kitchenNew", tone: "bg-terracotta-soft text-terracotta", next: { status: "preparing", label: "startPreparing" } },
  { status: "preparing", label: "kitchenPreparing", tone: "bg-gold/20 text-ink", next: { status: "ready", label: "markReady" } },
  { status: "ready", label: "kitchenReady", tone: "bg-cedar-soft text-cedar" },
];

/** Orders to cook, oldest first: three columns on a tablet, one under the other on a phone. */
export function KitchenBoard({ board, act }: { board: StaffBoard; act: StaffAct }) {
  const { t } = useLocale();
  return (
    <div className="grid items-start gap-4 md:grid-cols-3">
      <h1 className="sr-only">{t("orders")}</h1>
      {columns.map(({ status, label, tone, next }) => {
        const orders = board.orders.filter((order) => order.status === status);
        // On a phone, an empty column would only push the orders down.
        return (
          <section key={status} className={cn("min-w-0 rounded-3xl bg-sand/40 p-3", orders.length === 0 && status !== "new" && "hidden md:block")}>
            <h2 className="mb-3 flex items-center justify-between px-1 text-lg font-bold">
              {t(label)}
              <span className={cn("rounded-full px-3 py-0.5 text-sm tabular-nums", tone)}>{orders.length}</span>
            </h2>
            <div className="space-y-3">
              {orders.length === 0 ? <p className="px-1 py-6 text-center text-sm text-muted">{status === "new" ? t("kitchenNoNew") : "—"}</p> : null}
              {orders.map((order) => (
                <Card key={order.number} className="space-y-4 p-4">
                  <OrderHeading order={order} />
                  <OrderLines lines={order.lines} />
                  {next ? (
                    <ActButton className="block" run={() => act(`orders/${order.number}`, "PATCH", { status: next.status })}>
                      {t(next.label)}
                    </ActButton>
                  ) : null}
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function OrderHeading({ order }: { order: StaffOrder }) {
  const { t, locale } = useLocale();
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xl font-bold">
          {order.takeaway ? (
            <>
              {t("takeaway")} <bdi className="font-mono">{order.takeaway.code}</bdi>
            </>
          ) : (
            `${t("table")} ${order.table}`
          )}
        </p>
        <p className="text-xs text-muted">
          <bdi>#{order.number}</bdi>
          {order.takeaway ? ` · ${order.takeaway.at ? fill(t("pickupAt"), { time: formatTime(order.takeaway.at, locale) }) : t("asap")}` : null}
        </p>
      </div>
      {order.status === "ready" ? null : <Waiting since={order.createdAt} long={20} />}
    </div>
  );
}
