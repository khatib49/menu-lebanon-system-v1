"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Car, Gamepad2, Info, ShoppingBag, Store, X } from "lucide-react";
import { takeawaySettings, takeawayStatus } from "@/lib/takeaway-rules";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import type { MenuItem, Order, PublicEntity, WhishInstructions } from "@/lib/types";
import { SubmitRow, VenueShell } from "./venue-shell";
import { TakeawayFields, placeTakeaway, takeawayBlocker, useTakeawayForm } from "./takeaway";
import { useTakeawayCart } from "./takeaway-cart";
import { BasketLines, TakeawayDishRow } from "./takeaway-menu";
import { DishSheet } from "@/features/guest/item-choices";
import { Sheet } from "@/features/guest/menu-extras";
import { TakeawayUsual } from "@/features/guest/usual";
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
  const cart = useTakeawayCart(entity.slug, entity.items);
  const [openItem, setOpenItem] = useState<MenuItem | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [form, setForm] = useTakeawayForm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = entity.items.filter((item) => item.available);
  const blocker = takeawayBlocker(entity, form, cart.total, t);

  const place = async () => {
    setBusy(true);
    setError(null);
    try {
      const { order } = await placeTakeaway(entity, cart.orderLines(), form, { label: t("pickupOrder") });
      cart.clear();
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
      <TakeawayNotice entity={entity} />
      <TakeawayUsual entity={entity} cart={cart} onReview={() => setReviewing(true)} />
      {entity.categories.map((category) => {
        const inCategory = items.filter((item) => item.categoryId === category.id);
        return inCategory.length ? (
          <section key={category.id} className="space-y-2">
            <h2 className="px-1 font-display text-lg font-bold">{pick(category.name)}</h2>
            {inCategory.map((item) => (
              <TakeawayDishRow key={item.id} item={item} rate={entity.lbpRate} cart={cart} canOrder onOpen={() => setOpenItem(item)} />
            ))}
          </section>
        ) : null;
      })}

      {cart.count ? <div className="h-16" /> : null}
      {cart.count ? (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md p-4">
          <button type="button" onClick={() => setReviewing(true)} className="flex w-full items-center gap-3 rounded-2xl bg-cedar px-5 py-4 text-white shadow-lg">
            <span className="grid size-7 place-items-center rounded-full bg-white/20 text-sm font-bold">{cart.count}</span>
            <span className="flex-1 text-start font-semibold">{t("reviewOrder")}</span>
            <Money value={cart.total} className="font-bold" showLbp={false} />
          </button>
        </div>
      ) : null}

      {openItem ? <DishSheet slug={entity.slug} item={openItem} rate={entity.lbpRate} onClose={() => setOpenItem(null)} onAdd={cart.add} /> : null}

      {reviewing && cart.count ? (
        <Sheet onClose={() => setReviewing(false)} label={t("yourOrder")}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xl font-bold">
              <ShoppingBag className="size-5 text-cedar" />
              {t("yourOrder")}
            </h3>
            <button type="button" onClick={() => setReviewing(false)} aria-label={t("close")} className="grid size-10 place-items-center rounded-full hover:bg-sand">
              <X className="size-5" />
            </button>
          </div>
          <BasketLines cart={cart} items={entity.items} />
          <div className="my-4 flex items-center justify-between border-t border-sand pt-3 font-bold">
            <span>{t("total")}</span>
            <Money value={cart.total} rate={entity.lbpRate} className="items-end" />
          </div>
          <TakeawayFields entity={entity} form={form} onChange={setForm} />
          <div className="mt-4">
            <SubmitRow busy={busy} disabled={Boolean(blocker)} hint={blocker} label={t("placePickupOrder")} error={error} onClick={place} />
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

/** Paused or outside the takeaway hours: said up front, before the guest fills a basket. */
function TakeawayNotice({ entity }: { entity: PublicEntity }) {
  const { t } = useLocale();
  const rules = takeawaySettings(entity.options);
  const status = takeawayStatus(rules, new Date());
  if (status === "open") {
    return null;
  }
  return (
    <p role="status" className="rounded-2xl bg-terracotta-soft p-3 text-sm font-semibold text-terracotta">
      {status === "paused" ? t("takeawayPaused") : rules.hours ? fill(t("takeawayHoursAre"), { from: rules.hours.from, to: rules.hours.to }) : t("takeawayClosedNow")}
    </p>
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

  const [arriving, setArriving] = useState(false);
  const markArrived = async () => {
    setArriving(true);
    setSendError(null);
    try {
      const data = await api<{ order: Order }>(`/api/restaurants/${entity.slug}/pickup/${orderId}/arrived`, { method: "POST" });
      setOrder(data.order);
    } catch (caught) {
      setSendError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setArriving(false);
    }
  };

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
      {order.pickup?.car && order.status !== "served" && order.status !== "cancelled" ? (
        order.pickup.arrivedAt ? (
          <p className="flex items-center justify-center gap-2 rounded-2xl bg-cedar-soft p-3 text-sm font-semibold text-cedar">
            <Car className="size-4" />
            {t("comingToCar")}
          </p>
        ) : (
          <div className="space-y-1.5">
            <Button className="w-full" loading={arriving} onClick={markArrived}>
              <Car className="size-5" />
              {t("imOutside")}
            </Button>
            <p className="text-xs text-muted">{order.pickup.car}</p>
          </div>
        )
      ) : null}
      {takeawaySettings(entity.options).instructions && order.status !== "served" && order.status !== "cancelled" ? (
        <p className="flex items-start gap-2 rounded-2xl bg-sand/50 p-3 text-start text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-cedar" />
          {takeawaySettings(entity.options).instructions}
        </p>
      ) : null}
      <p className="text-xs text-muted">{order.lines.map((line) => `${line.quantity}× ${pick(line.name)}${line.modifiers.length ? ` (${line.modifiers.map(pick).join(", ")})` : ""}`).join(" · ")}</p>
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
