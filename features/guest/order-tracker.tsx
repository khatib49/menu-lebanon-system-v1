"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChefHat, Clock, Gamepad2 } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Card, cn } from "@/components/ui";
import { fill, type TranslationKey } from "@/lib/i18n";
import type { Order, OrderStatus } from "@/lib/types";
import { useGuest } from "./guest-context";

const steps: Array<{ status: OrderStatus; label: TranslationKey }> = [
  { status: "new", label: "statusReceived" },
  { status: "preparing", label: "statusPreparing" },
  { status: "ready", label: "statusReady" },
  { status: "served", label: "statusServed" },
];

/** Live status of the orders this table has sent to the kitchen. */
export function OrderTracker() {
  const { t } = useLocale();
  const { orders, restaurant, slug, table, preview } = useGuest();
  const visible = orders.filter((order) => order.status !== "cancelled");
  if (visible.length === 0) {
    return null;
  }
  const waiting = visible.find((order) => order.status === "new" || order.status === "preparing");

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 px-1 font-bold">
        <ChefHat className="size-4 text-cedar" />
        {t("yourOrders")}
      </h2>
      {visible.slice(0, 3).map((order) => (
        <OrderProgress key={order.id} order={order} />
      ))}
      {waiting && restaurant.options.games?.enabled && !preview ? (
        <Link
          href={`/r/${slug}/play?order=${waiting.id}&back=${encodeURIComponent(`/r/${slug}/t/${table}`)}`}
          className="flex items-center justify-center gap-2 rounded-2xl border border-cedar/30 bg-cedar-soft px-4 py-3 text-sm font-semibold text-cedar"
        >
          <Gamepad2 className="size-5" />
          {t("playWhileYouWait")}
        </Link>
      ) : null}
    </section>
  );
}

/** The current time, updated every few seconds. */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Live wait time: a bar that fills up to the kitchen's estimate. */
function WaitTime({ order }: { order: Order }) {
  const { t } = useLocale();
  const now = useNow(10000);
  if (!order.etaMinutes || (order.status !== "new" && order.status !== "preparing")) {
    return null;
  }
  const total = order.etaMinutes * 60 * 1000;
  const elapsed = now - new Date(order.createdAt).getTime();
  const left = Math.ceil((total - elapsed) / 60000);
  const progress = Math.min(Math.max(elapsed / total, 0.04), 0.97);
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1 font-medium">
          <Clock className="size-3.5 text-cedar" />
          {left > 1 ? fill(t("readyInMinutes"), { minutes: left }) : t("almostReady")}
        </span>
        <span className="text-muted">{fill(t("aboutMinutes"), { minutes: order.etaMinutes })}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-sand"
        role="progressbar"
        aria-label={t("waitTime")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
      >
        <div className="h-full rounded-full bg-cedar transition-all duration-1000" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}

export function OrderProgress({ order }: { order: Order }) {
  const { t, pick } = useLocale();
  const reached = steps.findIndex((step) => step.status === order.status);

  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">
          {t("orderNumber")} <span dir="ltr">#{order.number}</span>
        </span>
        <span className="font-semibold text-cedar">{t(steps[reached].label)}</span>
      </div>
      <ol className="flex items-center gap-1.5" aria-label={t(steps[reached].label)}>
        {steps.map((step, index) => (
          <li key={step.status} className="flex flex-1 items-center gap-1.5">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-bold",
                index < reached && "bg-cedar text-white",
                index === reached && "bg-cedar text-white ring-4 ring-cedar/20",
                index > reached && "bg-sand text-muted",
              )}
            >
              {index < reached || order.status === "served" ? <Check className="size-3.5" /> : index + 1}
            </span>
            {index < steps.length - 1 ? (
              <span className={cn("h-1 flex-1 rounded-full", index < reached ? "bg-cedar" : "bg-sand")} />
            ) : null}
          </li>
        ))}
      </ol>
      <WaitTime order={order} />
      <p className="line-clamp-2 text-xs text-muted">
        {order.lines.map((line) => `${line.quantity}× ${pick(line.name)}`).join(" · ")}
      </p>
    </Card>
  );
}
