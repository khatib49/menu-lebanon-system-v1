"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { BellRing, FileText, MessageCircle, ShoppingBag } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { LocalizedText, Order, OrderStatus, PrescriptionRequest, StockAlert } from "@/lib/types";
import { formatWhen } from "@/features/venue/book-screen";
import { useDashboard } from "./dashboard-shell";
import { OrderTag } from "./orders-board";
import { WhishConfirmations } from "./whish-confirmations";
import { ErrorNote } from "./form-kit";

type Inbox = {
  prescriptions: Array<PrescriptionRequest & { whatsapp: string }>;
  stockAlerts: Array<StockAlert & { itemName: LocalizedText }>;
  pickups: Order[];
};

const pickupNext: Partial<Record<OrderStatus, OrderStatus>> = { new: "preparing", preparing: "ready", ready: "served" };
const pickupAction = { preparing: "startPreparing", ready: "markReady", served: "markCollected" } as const;

/** Requests that arrive outside a table: pick-up orders, prescriptions and "tell me when it's back". */
export function InboxScreen() {
  const { t, pick, locale } = useLocale();
  const { slug, data: dashboard, refresh } = useDashboard();
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<Inbox>(`/api/restaurants/${slug}/inbox`)
        .then(setInbox)
        .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : t("somethingWrong"))),
    [slug, t],
  );

  useEffect(() => {
    void load();
    const interval = window.setInterval(load, 6000);
    return () => window.clearInterval(interval);
  }, [load]);

  const run = async (path: string, body: unknown) => {
    setError(null);
    try {
      await api(path, { method: "PATCH", body });
      await Promise.all([load(), refresh()]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    }
  };

  const activePickups = inbox?.pickups.filter((order) => order.status !== "served" && order.status !== "cancelled") ?? [];
  const { options } = dashboard.restaurant;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">{t("inboxTitle")}</h1>
        <p className="text-sm text-muted">{t("inboxHint")}</p>
      </div>
      <ErrorNote message={error} />
      <WhishConfirmations />
      {inbox === null ? <Spinner /> : null}

      <Section icon={ShoppingBag} title={t("pickupOrders")} count={activePickups.length} off={!options.pickup}>
        {inbox?.pickups.length === 0 ? <Empty /> : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {inbox?.pickups.map((order) => {
            const next = pickupNext[order.status];
            return (
              <Card key={order.id} className={cn("space-y-2 p-4", (order.status === "served" || order.status === "cancelled") && "opacity-60")}>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">
                    {order.pickup?.name} · <span className="font-mono" dir="ltr">{order.pickup?.code}</span>
                  </p>
                  <span className="text-xs text-muted" dir="ltr">
                    #{order.number} · {order.pickup?.phone}
                  </span>
                </div>
                <p className="text-sm">{order.lines.map((line) => `${line.quantity}× ${pick(line.name)}`).join(" · ")}</p>
                <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                  <OrderTag order={order} />
                  <span className="rounded-full bg-sand px-2 py-0.5">
                    {order.payment?.method === "whish"
                      ? order.payment.status === "confirmed"
                        ? t("whishPaidConfirmed")
                        : order.payment.status === "awaiting"
                          ? t("whishToConfirmShort")
                          : order.payment.status === "rejected"
                            ? t("whishNotReceived")
                            : t("whishNotSentYet")
                      : t("cashAtCounter")}
                  </span>
                </p>
                <div className="flex items-center justify-between gap-2">
                  <Money value={order.total} showLbp={false} className="font-bold" />
                  {next ? (
                    <Button className="px-3 py-2" onClick={() => void run(`/api/restaurants/${slug}/orders/${order.id}`, { status: next })}>
                      {t(pickupAction[next as keyof typeof pickupAction])}
                    </Button>
                  ) : (
                    <span className="text-sm text-muted">{order.status === "served" ? t("collected") : t("orderCancelled")}</span>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      </Section>

      <Section icon={FileText} title={t("prescriptions")} count={inbox?.prescriptions.filter((request) => request.status === "new").length ?? 0} off={!options.prescriptions}>
        {inbox?.prescriptions.length === 0 ? <Empty /> : null}
        <div className="grid gap-3 lg:grid-cols-2">
          {inbox?.prescriptions.map((request) => (
            <Card key={request.id} className="flex gap-3 p-4">
              <a href={request.photo} target="_blank" rel="noreferrer" className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={request.photo} alt={t("prescriptions")} className="size-24 rounded-2xl border border-sand object-cover" />
              </a>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-bold">{request.name}</p>
                <p className="text-xs text-muted">
                  <bdi dir="ltr">{request.phone}</bdi> · {formatWhen(request.createdAt, locale)}
                </p>
                {request.note ? <p className="text-sm">“{request.note}”</p> : null}
                <div className="flex flex-wrap gap-2 pt-1">
                  {request.status === "new" ? (
                    <Button className="px-3 py-1.5" onClick={() => void run(`/api/restaurants/${slug}/prescriptions/${request.id}`, { status: "ready" })}>
                      {t("markReady")}
                    </Button>
                  ) : null}
                  {request.status === "ready" ? (
                    <Button variant="secondary" className="px-3 py-1.5" onClick={() => void run(`/api/restaurants/${slug}/prescriptions/${request.id}`, { status: "done" })}>
                      {t("markCollected")}
                    </Button>
                  ) : null}
                  {request.status === "done" ? <span className="text-sm text-muted">{t("collected")}</span> : null}
                  <a href={request.whatsapp} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-2xl border border-sand px-3 py-1.5 text-sm font-semibold">
                    <MessageCircle className="size-4" />
                    WhatsApp
                  </a>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section icon={BellRing} title={t("stockAlerts")} count={inbox?.stockAlerts.filter((alert) => !alert.notifiedAt).length ?? 0}>
        {inbox?.stockAlerts.length === 0 ? <Empty /> : null}
        <ul className="divide-y divide-sand rounded-3xl border border-sand bg-white">
          {inbox?.stockAlerts.map((alert) => (
            <li key={alert.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span className="min-w-0">
                <span className="font-semibold">{pick(alert.itemName)}</span> · {alert.name} · <bdi dir="ltr">{alert.phone}</bdi>
              </span>
              <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", alert.notifiedAt ? "bg-cedar-soft text-cedar" : "bg-gold/20")}>
                {alert.notifiedAt ? t("alertSent") : t("alertWaiting")}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted">{t("stockAlertsHint")}</p>
      </Section>
    </div>
  );
}

function Section({ icon: Icon, title, count, off, children }: { icon: typeof ShoppingBag; title: string; count: number; off?: boolean; children: ReactNode }) {
  const { t } = useLocale();
  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <Icon className="size-5 text-cedar" />
        {title}
        {count ? <span className="rounded-full bg-terracotta px-2 text-xs font-bold text-white">{count}</span> : null}
        {off ? <span className="text-xs font-normal text-muted">· {t("turnedOff")}</span> : null}
      </h2>
      {children}
    </section>
  );
}

function Empty() {
  const { t } = useLocale();
  return <p className="rounded-3xl border border-dashed border-sand p-6 text-center text-sm text-muted">{t("nothingYet")}</p>;
}
