"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Gamepad2, ShoppingBag, Store } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DishPhoto } from "@/components/dish-photo";
import { Button, Card, Money, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import { basePrice, defaultOptionIds, unitPriceFor } from "@/lib/menu";
import type { MenuItem, Order, PublicEntity, WhishInstructions } from "@/lib/types";
import { SubmitRow, VenueShell } from "./venue-shell";
import { TakeawayFields, placeTakeaway, takeawayReady, useTakeawayForm } from "./takeaway";
import { WhishPanel, type WhishState } from "./whish-panel";

/** Order ahead and pick up at the counter; then follow the order until it is ready. */
export function PickupScreen({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = use(params);
  const { order } = use(searchParams);
  const { t } = useLocale();
  const [orderId, setOrderId] = useState(typeof order === "string" ? order : "");
  return (
    <VenueShell slug={slug} feature="pickup" title={t("pickupTitle")}>
      {(entity) =>
        !entity.options.pickup ? (
          <p className="px-8 py-20 text-center text-muted">{t("serviceNotOffered")}</p>
        ) : orderId ? (
          <PickupTracker entity={entity} orderId={orderId} onNew={() => setOrderId("")} />
        ) : (
          <PickupOrder entity={entity} onPlaced={setOrderId} />
        )
      }
    </VenueShell>
  );
}

function PickupOrder({ entity, onPlaced }: { entity: PublicEntity; onPlaced: (orderId: string) => void }) {
  const { t, pick } = useLocale();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [form, setForm] = useTakeawayForm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = entity.items.filter((item) => item.available);
  const chosen = items.filter((item) => (quantities[item.id] ?? 0) > 0);
  const total = chosen.reduce((sum, item) => sum + unitPriceFor(item, defaultOptionIds(item)) * quantities[item.id], 0);
  const change = (item: MenuItem, delta: number) => setQuantities({ ...quantities, [item.id]: Math.max(0, (quantities[item.id] ?? 0) + delta) });

  const place = async () => {
    setBusy(true);
    setError(null);
    try {
      const { order } = await placeTakeaway(
        entity,
        chosen.map((item) => ({ itemId: item.id, quantity: quantities[item.id], optionIds: defaultOptionIds(item) })),
        form,
        { label: t("pickupOrder") },
      );
      window.history.replaceState(null, "", `?order=${order.id}`);
      onPlaced(order.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="text-sm text-muted">{t("pickupIntro")}</p>
      {entity.categories.map((category) => {
        const inCategory = items.filter((item) => item.categoryId === category.id);
        return inCategory.length ? (
          <section key={category.id} className="space-y-2">
            <h2 className="px-1 font-display text-lg font-bold">{pick(category.name)}</h2>
            {inCategory.map((item) => {
              const quantity = quantities[item.id] ?? 0;
              return (
                <div key={item.id} className={cn("flex items-center gap-3 rounded-3xl border bg-white p-2.5", quantity ? "border-cedar" : "border-sand")}>
                  <DishPhoto item={item} emojiClassName="text-3xl" className="size-14 shrink-0 rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{pick(item.name)}</p>
                    <Money value={basePrice(item)} showLbp={false} className={cn("text-sm", basePrice(item) < item.price && "text-terracotta")} />
                  </div>
                  <div className="flex items-center gap-2" dir="ltr">
                    {quantity ? (
                      <>
                        <button type="button" aria-label={`- ${pick(item.name)}`} onClick={() => change(item, -1)} className="grid size-8 place-items-center rounded-full border border-sand">
                          −
                        </button>
                        <span className="w-4 text-center text-sm font-bold">{quantity}</span>
                      </>
                    ) : null}
                    <button type="button" aria-label={`+ ${pick(item.name)}`} onClick={() => change(item, 1)} className="grid size-8 place-items-center rounded-full bg-cedar text-white">
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        ) : null;
      })}

      {chosen.length ? (
        <Card className="sticky bottom-3 space-y-3 shadow-lg">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-2">
              <ShoppingBag className="size-5" />
              {t("total")}
            </span>
            <Money value={total} rate={entity.lbpRate} className="items-end" />
          </div>
          <TakeawayFields entity={entity} form={form} onChange={setForm} />
          <SubmitRow busy={busy} disabled={!takeawayReady(form)} label={t("placePickupOrder")} error={error} onClick={place} />
        </Card>
      ) : null}
    </>
  );
}

const pickupSteps = ["new", "preparing", "ready", "served"] as const;

export function PickupTracker({ entity, orderId, onNew }: { entity: PublicEntity; orderId: string; onNew: () => void }) {
  const { t, pick } = useLocale();
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [whish, setWhish] = useState<WhishInstructions | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<{ order: Order; whish?: WhishInstructions }>(`/api/restaurants/${entity.slug}/pickup/${orderId}`)
        .then((data) => {
          setOrder(data.order);
          setWhish(data.whish);
        })
        .catch(() => setOrder(null)),
    [entity.slug, orderId],
  );

  useEffect(() => {
    void load();
    const interval = window.setInterval(load, 5000);
    return () => window.clearInterval(interval);
  }, [load]);

  const markSent = async () => {
    setSending(true);
    setSendError(null);
    try {
      const data = await api<{ order: Order }>(`/api/restaurants/${entity.slug}/pickup/${orderId}/whish`, { method: "POST" });
      setOrder(data.order);
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setSending(false);
    }
  };

  if (order === undefined) {
    return null;
  }
  if (order === null) {
    return <p className="py-16 text-center text-muted">{t("orderNotFound")}</p>;
  }
  const reached = order.status === "cancelled" ? -1 : pickupSteps.indexOf(order.status as (typeof pickupSteps)[number]);
  const labels = [t("statusReceived"), t("statusPreparing"), t("readyForPickup"), t("collected")];
  return (
    <Card className="space-y-4 text-center">
      <Store className="mx-auto size-12 text-cedar" />
      <p className="font-display text-xl font-bold">
        {t("pickupOrder")} <span dir="ltr">#{order.number}</span>
      </p>
      <div className="rounded-2xl bg-sand/50 p-3">
        <p className="text-xs text-muted">{t("showAtCounter")}</p>
        <p className="font-mono text-3xl font-bold tracking-[0.35em]" dir="ltr">
          {order.pickup?.code}
        </p>
      </div>
      {order.status === "cancelled" ? (
        <p className="rounded-2xl bg-terracotta-soft p-3 font-semibold text-terracotta">{t("orderCancelled")}</p>
      ) : (
        <ol className="space-y-2 text-start">
          {labels.map((label, index) => (
            <li key={label} className={cn("flex items-center gap-3 rounded-2xl px-3 py-2", index <= reached ? "bg-cedar-soft text-cedar" : "text-muted")}>
              <span className={cn("grid size-6 place-items-center rounded-full text-xs font-bold", index <= reached ? "bg-cedar text-white" : "bg-sand")}>{index + 1}</span>
              <span className="font-semibold">{label}</span>
            </li>
          ))}
        </ol>
      )}
      {order.etaMinutes && (order.status === "new" || order.status === "preparing") ? (
        <p className="text-sm text-muted">{fill(t("aboutMinutes"), { minutes: order.etaMinutes })}</p>
      ) : null}
      <p className="text-xs text-muted">{order.lines.map((line) => `${line.quantity}× ${pick(line.name)}`).join(" · ")}</p>
      <div className="flex items-center justify-between border-t border-sand pt-3 font-bold">
        <span>{order.payment?.method === "whish" ? t("payWithWhish") : t("payAtCounter")}</span>
        <Money value={order.total} rate={entity.lbpRate} className="items-end" />
      </div>
      {order.payment?.method === "whish" && whish && order.status !== "cancelled" ? (
        <WhishPanel
          whish={whish}
          state={(order.payment.status === "unpaid" ? "unsent" : order.payment.status) as WhishState}
          rate={entity.lbpRate}
          busy={sending}
          error={sendError}
          onSent={markSent}
        />
      ) : null}
      {entity.options.games?.enabled && (order.status === "new" || order.status === "preparing") ? (
        <Link
          href={`/r/${entity.slug}/play?order=${order.id}`}
          className="flex items-center justify-center gap-2 rounded-2xl border border-cedar/30 bg-cedar-soft px-4 py-3 font-semibold text-cedar"
        >
          <Gamepad2 className="size-5" />
          {t("playWhileYouWait")}
        </Link>
      ) : null}
      <Button variant="secondary" className="w-full" onClick={onNew}>
        {t("newOrder")}
      </Button>
    </Card>
  );
}
