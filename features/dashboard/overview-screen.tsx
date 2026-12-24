"use client";

import Link from "next/link";
import { useState } from "react";
import { Banknote, Clock, ExternalLink, HandCoins, Receipt, Star, Table2 } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, Money, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatTime, formatUsd } from "@/lib/format";
import type { TranslationKey } from "@/lib/i18n";
import type { TableState } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { WhishConfirmations } from "./whish-confirmations";

const splitLabels: Record<string, TranslationKey> = {
  full: "payFull",
  equal: "splitEqual",
  items: "payItems",
  custom: "customAmount",
};

export function OverviewScreen() {
  const { t, pick } = useLocale();
  const { slug, data } = useDashboard();
  const { stats, restaurant } = data;

  const tiles: Array<{ label: TranslationKey; value: string; icon: typeof Banknote; tone: string }> = [
    { label: "salesToday", value: formatUsd(stats.salesToday), icon: Banknote, tone: "bg-cedar-soft text-cedar" },
    { label: "tipsToday", value: formatUsd(stats.tipsToday), icon: HandCoins, tone: "bg-gold/20 text-[#8a6417]" },
    { label: "paymentsToday", value: String(stats.paymentsToday), icon: Receipt, tone: "bg-sand text-ink" },
    { label: "openTables", value: `${stats.openTables} / ${restaurant.tableCount}`, icon: Table2, tone: "bg-terracotta-soft text-terracotta" },
    { label: "outstanding", value: formatUsd(stats.outstanding), icon: Clock, tone: "bg-terracotta-soft text-terracotta" },
    { label: "averageRating", value: stats.averageRating ? `${stats.averageRating} ★` : "—", icon: Star, tone: "bg-gold/20 text-[#8a6417]" },
  ];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">{t("dashboard")}</p>
          <h1 className="text-2xl font-bold">{pick(restaurant.name)}</h1>
        </div>
        <QuickRate key={restaurant.lbpRate} rate={restaurant.lbpRate} />
      </header>

      <WhishConfirmations />

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map(({ label, value, icon: Icon, tone }) => (
          <Card key={label} className="p-4">
            <span className={cn("grid size-9 place-items-center rounded-xl", tone)}>
              <Icon className="size-4" />
            </span>
            <p className="mt-3 text-xs text-muted">{t(label)}</p>
            <p className="text-xl font-bold tabular-nums" dir="ltr">
              {value}
            </p>
          </Card>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-bold">{t("liveTables")}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {data.tables.map((entry) => (
            <TableCard key={entry.table} entry={entry} />
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="min-w-0 xl:col-span-2">
          <h2 className="mb-3 text-lg font-bold">{t("recentPayments")}</h2>
          <Card className="overflow-x-auto p-0">
            {data.payments.length === 0 ? (
              <p className="p-8 text-center text-sm text-muted">{t("noPayments")}</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-sand/40 text-xs text-muted">
                  <tr>
                    <th className="px-4 py-3 text-start font-medium">{t("time")}</th>
                    <th className="px-4 py-3 text-start font-medium">{t("table")}</th>
                    <th className="px-4 py-3 text-start font-medium">{t("split")}</th>
                    <th className="px-4 py-3 text-start font-medium">{t("method")}</th>
                    <th className="px-4 py-3 text-end font-medium">{t("amount")}</th>
                    <th className="px-4 py-3 text-end font-medium">{t("tip")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sand">
                  {data.payments.slice(0, 12).map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-4 py-3 tabular-nums" dir="ltr">
                        {formatTime(payment.createdAt, "en")}
                      </td>
                      <td className="px-4 py-3">{payment.table}</td>
                      <td className="px-4 py-3">{t(splitLabels[payment.splitMode])}</td>
                      <td className="px-4 py-3">{t(payment.method)}</td>
                      <td className="px-4 py-3 text-end font-semibold tabular-nums" dir="ltr">
                        {formatUsd(payment.amount)}
                      </td>
                      <td className="px-4 py-3 text-end text-cedar tabular-nums" dir="ltr">
                        {formatUsd(payment.tip)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </section>

        <section className="min-w-0 space-y-6">
          <div>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-bold">{t("topSellersToday")}</h2>
              <Link href={`/dashboard/${slug}/insights`} className="-my-3 py-3 text-sm font-semibold text-cedar">
                {t("seeAllInsights")}
              </Link>
            </div>
            <Card className="space-y-3 p-4">
              {data.topItemsToday.length === 0 ? <p className="text-center text-sm text-muted">—</p> : null}
              {data.topItemsToday.map((entry) => (
                <div key={entry.itemId} className="flex items-center gap-3 text-sm">
                  <span className="text-xl">{entry.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{pick(entry.name)}</span>
                    <span
                      className="mt-1 block h-1.5 rounded-full bg-cedar"
                      style={{ width: `${(entry.quantity / data.topItemsToday[0].quantity) * 100}%` }}
                    />
                  </span>
                  <span className="text-end tabular-nums">
                    <span className="block font-semibold">{entry.quantity}</span>
                    <span className="block text-xs text-muted" dir="ltr">
                      {formatUsd(entry.revenue)}
                    </span>
                  </span>
                </div>
              ))}
            </Card>
          </div>
          <div>
          <h2 className="mb-3 text-lg font-bold">{t("reviews")}</h2>
          <Card className="divide-y divide-sand p-0">
            {data.reviews.length === 0 ? <p className="p-8 text-center text-sm text-muted">{t("noReviews")}</p> : null}
            {data.reviews.slice(0, 8).map((review) => (
              <div key={review.id} className="space-y-1 p-4">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>
                    {t("table")} {review.table}
                  </span>
                  <span className="text-gold" dir="ltr">
                    {"★".repeat(review.rating)}
                    <span className="text-sand">{"★".repeat(5 - review.rating)}</span>
                  </span>
                </div>
                {review.comment ? <p className="text-sm">{review.comment}</p> : null}
              </div>
            ))}
          </Card>
          </div>
        </section>
      </div>
    </div>
  );
}

function TableCard({ entry }: { entry: TableState }) {
  const { t, pick } = useLocale();
  const { slug, data, refresh } = useDashboard();
  const [clearing, setClearing] = useState(false);
  const bill = entry.bill;

  const status: { label: TranslationKey; tone: string } = !bill
    ? { label: "free", tone: "bg-sand text-muted" }
    : bill.status === "paid"
      ? { label: "fullyPaid", tone: "bg-cedar-soft text-cedar" }
      : bill.summary.paid > 0
        ? { label: "partiallyPaid", tone: "bg-gold/20 text-[#8a6417]" }
        : { label: "open", tone: "bg-terracotta-soft text-terracotta" };

  const clear = async () => {
    setClearing(true);
    try {
      await api(`/api/restaurants/${slug}/tables/${entry.table}/bill`, { method: "DELETE" });
      await refresh();
    } finally {
      setClearing(false);
    }
  };

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <span className="text-lg font-bold">
          {t("table")} {entry.table}
        </span>
        <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold", status.tone)}>{t(status.label)}</span>
      </div>
      {bill ? (
        <>
          <div className="text-sm">
            <div className="flex justify-between text-muted">
              <span>{t("total")}</span>
              <span dir="ltr">{formatUsd(bill.summary.total)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>{t("leftToPay")}</span>
              <Money value={bill.summary.remaining} showLbp={false} />
            </div>
            {bill.summary.tips > 0 ? (
              <div className="flex justify-between text-cedar">
                <span>{t("tip")}</span>
                <span dir="ltr">{formatUsd(bill.summary.tips)}</span>
              </div>
            ) : null}
          </div>
          <p className="line-clamp-2 text-xs text-muted">
            {bill.lines.map((line) => `${line.quantity}× ${pick(line.name)}`).join(" · ")}
          </p>
          {bill.status === "paid" ? (
            <Button variant="secondary" className="py-2 text-xs" loading={clearing} onClick={clear}>
              {t("clearTable")}
            </Button>
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted">—</p>
      )}
      <Link
        href={`/r/${data.restaurant.slug}/t/${entry.table}`}
        target="_blank"
        className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-cedar"
      >
        <ExternalLink className="size-3" />
        {t("guestView")}
      </Link>
    </Card>
  );
}

/** The dollar rate moves often in Lebanon: change it from the overview in one step. */
function QuickRate({ rate }: { rate: number }) {
  const { t } = useLocale();
  const { slug, refresh } = useDashboard();
  const [value, setValue] = useState(String(rate));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const changed = Number(value) !== rate;

  const save = async () => {
    setBusy(true);
    setError(false);
    try {
      await api(`/api/restaurants/${slug}/settings`, { method: "PATCH", body: { lbpRate: Number(value) } });
      await refresh();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <label className="text-xs text-muted">
        {t("lbpRateQuick")}
        <span className="mt-1 flex items-center gap-1 rounded-xl border border-sand bg-white px-3 py-2 text-sm font-semibold text-ink" dir="ltr">
          $1 =
          <input
            inputMode="numeric"
            value={value}
            onChange={(event) => setValue(event.target.value.replace(/\D/g, ""))}
            className={cn("w-24 bg-transparent outline-none", error && "text-terracotta")}
            aria-label={t("lbpRateQuick")}
          />
          LBP
        </span>
      </label>
      {changed ? (
        <Button type="submit" loading={busy} className="px-3 py-2">
          {t("save")}
        </Button>
      ) : null}
    </form>
  );
}
