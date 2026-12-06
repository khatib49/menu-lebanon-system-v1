"use client";

import { Check, ChefHat } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Card, cn } from "@/components/ui";
import type { TranslationKey } from "@/lib/i18n";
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
  const { orders } = useGuest();
  const visible = orders.filter((order) => order.status !== "cancelled");
  if (visible.length === 0) {
    return null;
  }

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 px-1 font-bold">
        <ChefHat className="size-4 text-cedar" />
        {t("yourOrders")}
      </h2>
      {visible.slice(0, 3).map((order) => (
        <OrderProgress key={order.id} order={order} />
      ))}
    </section>
  );
}

function OrderProgress({ order }: { order: Order }) {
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
      <p className="line-clamp-2 text-xs text-muted">
        {order.lines.map((line) => `${line.quantity}× ${pick(line.name)}`).join(" · ")}
      </p>
    </Card>
  );
}
