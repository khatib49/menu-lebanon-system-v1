"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChartColumn, Pencil, QrCode } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Card, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatUsd } from "@/lib/format";
import { fill } from "@/lib/i18n";
import type { InsightsData, InsightsDish, InsightsPeriod, Locale, LocalizedText } from "@/lib/types";
import { BarChart } from "./bar-chart";
import { FeatureGate, useDashboard } from "./dashboard-shell";
import { ErrorNote } from "./form-kit";

const REFRESH_MS = 60_000;
/** With fewer orders than this before, "+300%" says nothing. */
const ENOUGH_TO_COMPARE = 10;
/** The hours chart starts here, so an evening that runs past midnight stays in one piece. */
const FIRST_HOUR = 6;

const language = (locale: Locale) => (locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB");

/** Days come as "YYYY-MM-DD" in Beirut: written out as they are, whatever the owner's phone clock says. */
const writeDay = (date: string, locale: Locale, options: Intl.DateTimeFormatOptions): string =>
  new Intl.DateTimeFormat(language(locale), { timeZone: "UTC", ...options }).format(new Date(`${date}T00:00:00Z`));

/** 3 January 2027 is a Sunday. */
const weekdayName = (day: number, locale: Locale, weekday: "short" | "long"): string => writeDay(`2027-01-0${3 + day}`, locale, { weekday });

const hourRange = (hour: number): string => [hour, (hour + 1) % 24].map((value) => `${String(value).padStart(2, "0")}:00`).join("–");

export function InsightsScreen() {
  return (
    <FeatureGate feature="ordering">
      <Insights />
    </FeatureGate>
  );
}

/** What sells, when, and what guests open but don't order. */
function Insights() {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const [period, setPeriod] = useState<InsightsPeriod>(30);
  const [data, setData] = useState<InsightsData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    const load = () =>
      api<InsightsData>(`/api/restaurants/${slug}/insights?period=${period}`)
        .then((result) => {
          if (current) {
            setData(result);
            setError(null);
          }
        })
        .catch((caught: unknown) => current && setError(caught instanceof Error ? caught.message : t("somethingWrong")));
    void load();
    const interval = window.setInterval(() => document.visibilityState === "visible" && void load(), REFRESH_MS);
    return () => {
      current = false;
      window.clearInterval(interval);
    };
  }, [slug, period, t]);

  const periods: Array<[InsightsPeriod, string]> = [
    [7, t("period7")],
    [30, t("period30")],
    [91, t("period91")],
  ];

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl font-bold">{t("insightsTitle")}</h1>
          <p className="text-sm text-muted">{t("insightsHint")}</p>
        </div>
        <div role="group" aria-label={t("insightsPeriod")} className="grid w-full grid-cols-3 rounded-2xl border border-sand bg-white p-1 sm:w-80">
          {periods.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => setPeriod(value)}
              className={cn("min-h-11 rounded-xl px-2 text-sm font-semibold transition", period === value ? "bg-cedar text-white" : "text-muted hover:bg-sand/50")}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      <ErrorNote message={error} />
      {data ? (
        <div className={cn("space-y-5 transition-opacity", data.period !== period && "opacity-50")}>
          <Figures data={data} />
          <p className="text-xs text-muted">
            {fill(t("updatedAt"), { time: new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Beirut" }).format(new Date(data.updatedAt)) })}
            {data.unconfirmed ? ` · ${fill(t("whatsappNotCounted"), { count: data.unconfirmed })}` : ""}
          </p>
        </div>
      ) : error ? null : (
        <Spinner />
      )}
    </div>
  );
}

function Figures({ data }: { data: InsightsData }) {
  const { t } = useLocale();
  if (data.totals.orders === 0) {
    return (
      <>
        <NoOrders data={data} />
        {data.opened.since ? <OpenedCard data={data} /> : null}
      </>
    );
  }
  return (
    <>
      <Tiles data={data} />
      <div className="xl:columns-2 xl:gap-5">
        <DaysCard key={`days-${data.period}`} data={data} />
        <HoursCard key={`hours-${data.period}`} data={data} />
        <Section title={t("bestDishes")}>
          <DishBars dishes={data.best} />
        </Section>
        <SlowCard data={data} />
        <OpenedCard data={data} />
      </div>
    </>
  );
}

function NoOrders({ data }: { data: InsightsData }) {
  const { t } = useLocale();
  const { slug } = useDashboard();
  // `from` is today only when there has never been an order: with older ones it is the start of the period.
  const never = data.from === data.today;
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-cedar-soft text-cedar">
        <ChartColumn className="size-6" />
      </span>
      <p className="font-bold">{never ? t("insightsEmpty") : t("insightsNoneInPeriod")}</p>
      {never ? (
        <>
          <p className="max-w-sm text-sm text-muted">{t("insightsEmptyHint")}</p>
          <Link href={`/dashboard/${slug}/tables`} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-cedar px-5 text-sm font-semibold text-white hover:bg-cedar-dark">
            <QrCode className="size-4" />
            {t("tablesAndQr")}
          </Link>
        </>
      ) : null}
    </Card>
  );
}

function Tiles({ data }: { data: InsightsData }) {
  const { t } = useLocale();
  const { totals } = data;
  const previous = data.previous && data.previous.orders >= ENOUGH_TO_COMPARE ? data.previous : null;
  const tiles = [
    { label: t("averageOrder"), value: formatUsd(totals.averageOrder), change: previous && totals.averageOrder / previous.averageOrder - 1 },
    { label: t("ordersPerDay"), value: totals.ordersPerDay === null ? "—" : String(totals.ordersPerDay) },
    { label: t("orders"), value: totals.orders.toLocaleString("en-US"), change: previous && totals.orders / previous.orders - 1 },
    { label: t("insightsSales"), value: formatUsd(totals.sales), change: previous && totals.sales / previous.sales - 1 },
  ];
  return (
    <section>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {tiles.map(({ label, value, change }) => (
          <Card key={label} className="p-4">
            <p className="text-xs text-muted">{label}</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <bdi dir="ltr" className="text-xl font-bold">
                {value}
              </bdi>
              {typeof change === "number" && Number.isFinite(change) ? <Change value={change} /> : null}
            </p>
          </Card>
        ))}
      </div>
      {previous ? <p className="mt-2 text-xs text-muted">{t("comparedWith")}</p> : null}
    </section>
  );
}

function Change({ value }: { value: number }) {
  const percent = Math.round(value * 100);
  if (percent === 0) {
    return <span className="text-xs font-semibold text-muted">0%</span>;
  }
  const Icon = percent > 0 ? ArrowUp : ArrowDown;
  return (
    <span dir="ltr" className={cn("inline-flex items-center gap-0.5 text-xs font-semibold", percent > 0 ? "text-cedar" : "text-terracotta")}>
      <Icon className="size-3" />
      {percent > 0 ? "+" : "−"}
      {Math.abs(percent)}%
    </span>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="mb-5 break-inside-avoid space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      </div>
      {children}
    </Card>
  );
}

function DaysCard({ data }: { data: InsightsData }) {
  const { t, locale } = useLocale();
  const { chart, period, today, totals } = data;
  const weekly = period === 91;
  const short = (date: string) => writeDay(date, locale, { day: "numeric", month: "short" });
  // Arabic month names are long (تشرين الثاني): under the bars, dates are numbers there.
  const tick = (date: string) => (locale === "ar" ? `\u2066${Number(date.slice(8))}/${Number(date.slice(5, 7))}\u2069` : short(date));
  // About five dates fit under the bars on a phone; a week fits all its day names.
  const every = Math.ceil(chart.length / 5);
  return (
    <Section title={weekly ? t("ordersByWeek") : t("ordersByDay")}>
      <BarChart
        label={weekly ? t("ordersByWeek") : t("ordersByDay")}
        columns={[t("dayLabel"), t("orders")]}
        summary={totals.ordersPerDay === null ? t("touchBars") : fill(t("dayAverageHint"), { count: totals.ordersPerDay })}
        bars={chart.map((bar, index) => ({
          key: bar.from,
          value: bar.orders,
          tick: chart.length <= 7 && !weekly ? writeDay(bar.from, locale, { weekday: "short" }) : (chart.length - 1 - index) % every === Math.floor(every / 2) ? tick(bar.from) : undefined,
          name: weekly
            ? `${short(bar.from)} – ${short(bar.to)}`
            : bar.from === today
              ? t("todaySoFar")
              : writeDay(bar.from, locale, { weekday: "long", day: "numeric", month: "short" }),
          detail: `${fill(t("orderCount"), { count: bar.orders })} · \u2066${formatUsd(bar.sales)}\u2069`,
          partial: bar.to === today,
        }))}
      />
    </Section>
  );
}

function HoursCard({ data }: { data: InsightsData }) {
  const { t, locale } = useLocale();
  const { hours, weekdays, busiestHour } = data;
  const order = hours.map((_, index) => (index + FIRST_HOUR) % 24);
  const busiestDay = weekdays ? weekdays.indexOf(Math.max(...weekdays)) : null;
  return (
    <Section title={t("peakHours")}>
      <BarChart
        label={t("peakHours")}
        columns={[t("hourLabel"), t("orders")]}
        highlight={busiestHour === null ? null : order.indexOf(busiestHour)}
        summary={busiestHour === null ? t("touchBars") : fill(t("busiestHourIs"), { hour: `\u2066${hourRange(busiestHour)}\u2069` })}
        bars={order.map((hour) => ({
          key: String(hour),
          value: hours[hour],
          tick: hour % 6 === 0 ? `${String(hour).padStart(2, "0")}:00` : undefined,
          name: `\u2066${hourRange(hour)}\u2069`,
          detail: fill(t("orderCount"), { count: hours[hour] }),
        }))}
      />
      {weekdays && busiestDay !== null ? (
        <div className="border-t border-sand pt-4">
          <h3 className="mb-1 text-sm font-semibold">{t("weekdayAverage")}</h3>
          <BarChart
            label={t("weekdayAverage")}
            columns={[t("dayLabel"), t("orders")]}
            highlight={busiestDay}
            summary={fill(t("busiestDayIs"), { day: weekdayName(busiestDay, locale, "long") })}
            bars={weekdays.map((value, day) => ({
              key: String(day),
              value,
              tick: weekdayName(day, locale, "short"),
              name: weekdayName(day, locale, "long"),
              detail: fill(t("orderCount"), { count: value }),
            }))}
          />
        </div>
      ) : null}
    </Section>
  );
}

/** Best sellers: portions as bars, with what they brought in. */
function DishBars({ dishes }: { dishes: InsightsDish[] }) {
  const { t } = useLocale();
  return (
    <ul className="space-y-3">
      {dishes.map((dish) => (
        <DishRow key={dish.itemId} dish={dish} note={dish.onMenu ? undefined : t("noLongerOnMenu")} side={[fill(t("soldCount"), { count: dish.quantity }), formatUsd(dish.revenue)]}>
          <span className="mt-1 block h-1.5 rounded-full bg-cedar" style={{ width: `${(dish.quantity / dishes[0].quantity) * 100}%` }} />
        </DishRow>
      ))}
    </ul>
  );
}

function DishRow({ dish, note, side, children }: { dish: { name: LocalizedText; emoji: string }; note?: string; side: [string, string?]; children?: ReactNode }) {
  const { pick } = useLocale();
  return (
    <li className="flex min-h-10 items-center gap-3 text-sm">
      <span aria-hidden className="text-xl">
        {dish.emoji}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{pick(dish.name) || dish.name.en || dish.name.ar}</span>
        {note ? <span className="block text-xs text-muted">{note}</span> : null}
        {children}
      </span>
      <span className="shrink-0 text-end tabular-nums">
        <span className="block font-semibold">{side[0]}</span>
        {side[1] ? (
          <bdi dir="ltr" className="block text-xs text-muted">
            {side[1]}
          </bdi>
        ) : null}
      </span>
    </li>
  );
}

function SlowCard({ data }: { data: InsightsData }) {
  const { t } = useLocale();
  const { slow, needed, totals } = data;
  if (!slow) {
    return (
      <Section title={t("slowDishes")}>
        <p className="text-sm text-muted">{fill(t("slowNotYet"), { days: needed.days, orders: needed.orders, count: totals.orders })}</p>
      </Section>
    );
  }
  const leftOut = [slow.newDishes ? fill(t("leftOutNew"), { count: slow.newDishes }) : null, slow.soldOut ? fill(t("leftOutSoldOut"), { count: slow.soldOut }) : null].filter(Boolean);
  return (
    <Section title={t("slowDishes")} hint={slow.dishes.length ? t("slowDishesHint") : undefined}>
      {slow.dishes.length ? (
        <>
          <ul className="space-y-3">
            {slow.dishes.map((dish) => (
              <DishRow key={dish.itemId} dish={dish} side={dish.quantity ? [fill(t("soldCount"), { count: dish.quantity }), formatUsd(dish.revenue)] : [t("neverSold")]} />
            ))}
          </ul>
          <EditMenuLink />
        </>
      ) : (
        <p className="text-sm text-muted">{t("slowNone")}</p>
      )}
      {leftOut.length ? <p className="text-xs text-muted">{leftOut.join(" · ")}</p> : null}
    </Section>
  );
}

function OpenedCard({ data }: { data: InsightsData }) {
  const { t, locale } = useLocale();
  const { opened } = data;
  return (
    <Section title={t("openedDishes")} hint={opened.dishes.length ? t("openedDishesHint") : undefined}>
      {opened.dishes.length ? (
        <>
          <ul className="space-y-3">
            {opened.dishes.map((dish) => (
              <DishRow key={dish.itemId} dish={dish} side={[fill(t("openedAndOrdered"), { opened: dish.opened, orders: dish.orders })]} />
            ))}
          </ul>
          <EditMenuLink />
        </>
      ) : opened.since ? (
        <p className="text-sm text-muted">{fill(t("countingSoFar"), { count: opened.total })}</p>
      ) : null}
      <p className="text-xs text-muted">
        {opened.since
          ? fill(t("countingFrom"), { date: new Intl.DateTimeFormat(language(locale), { timeZone: "Asia/Beirut", day: "numeric", month: "long" }).format(new Date(opened.since)) })
          : t("countingNotStarted")}{" "}
        {t("countingHow")}
      </p>
    </Section>
  );
}

function EditMenuLink() {
  const { t } = useLocale();
  const { slug } = useDashboard();
  return (
    <Link href={`/dashboard/${slug}/menu`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-cedar">
      <Pencil className="size-4" />
      {t("menuEditor")}
    </Link>
  );
}
