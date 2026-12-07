"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, Gift, MapPin, Search, ShoppingBag } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { businessTypeKeys, businessTypes } from "@/lib/platform";
import type { BusinessType, DiscoverEntry } from "@/lib/types";
import { formatWhen } from "@/features/venue/book-screen";
import { PlatformShell } from "./platform-shell";

/** Today's deals and events across every business on Tawla. */
export function DiscoverScreen() {
  const { t, pick, locale } = useLocale();
  const [type, setType] = useState<BusinessType | "all">("all");
  const [query, setQuery] = useState("");
  const [entries, setEntries] = useState<DiscoverEntry[] | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (type !== "all") {
      params.set("type", type);
    }
    if (query.trim()) {
      params.set("q", query.trim());
    }
    // A slower answer to an older filter must not replace the current one.
    let current = true;
    const timer = window.setTimeout(() => {
      api<{ entries: DiscoverEntry[] }>(`/api/discover?${params}`)
        .then((data) => current && setEntries(data.entries))
        .catch(() => current && setEntries([]));
    }, 250);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [type, query]);

  return (
    <PlatformShell title={t("discoverTitle")} subtitle={t("discoverHint")} wide>
      <label className="flex items-center gap-2 rounded-2xl border border-sand bg-white px-4 py-3">
        <Search className="size-4 text-muted" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("discoverSearch")} aria-label={t("discoverSearch")} className="w-full bg-transparent text-sm outline-none" />
      </label>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {(["all", ...businessTypeKeys] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={type === key}
            onClick={() => setType(key)}
            className={cn("shrink-0 rounded-full border px-4 py-2 text-sm font-semibold", type === key ? "border-cedar bg-cedar text-white" : "border-sand bg-white")}
          >
            {key === "all" ? t("all") : `${businessTypes[key].emoji} ${pick(businessTypes[key].label)}`}
          </button>
        ))}
      </div>

      {entries === null ? <Spinner /> : null}
      {entries?.length === 0 ? <p className="py-12 text-center text-muted">{t("discoverEmpty")}</p> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {entries?.map((entry) => (
          <article key={entry.slug} className="overflow-hidden rounded-3xl border border-sand bg-white">
            <Link href={`/r/${entry.slug}/t/1/menu`} className="block">
              <div className="relative h-28 bg-cedar" style={{ backgroundColor: entry.primary }}>
                {entry.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={entry.cover} alt="" className="size-full object-cover opacity-80" />
                ) : null}
                <span className="absolute start-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-semibold text-ink">
                  {businessTypes[entry.type].emoji} {pick(businessTypes[entry.type].label)}
                </span>
              </div>
              <div className="flex items-center gap-3 p-4 pb-2">
                {entry.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={entry.logo} alt="" className="size-11 rounded-2xl border border-sand object-contain p-0.5" />
                ) : null}
                <div className="min-w-0">
                  <h2 className="truncate font-display text-lg font-bold">{pick(entry.name)}</h2>
                  <p className="flex items-center gap-1 truncate text-xs text-muted">
                    <MapPin className="size-3" />
                    {pick(entry.address) || pick(entry.tagline)}
                  </p>
                </div>
              </div>
            </Link>
            <div className="space-y-2 px-4 pb-4">
              {entry.offers.slice(0, 3).map((offer) => (
                <div key={offer.itemId} className="flex items-center justify-between gap-2 rounded-2xl bg-cream px-3 py-2 text-sm">
                  <span className="truncate">{pick(offer.name)}</span>
                  <span className="shrink-0 font-bold text-terracotta" dir="ltr">
                    <s className="me-1.5 font-normal text-muted">${offer.price}</s>${offer.offerPrice}
                  </span>
                </div>
              ))}
              {entry.events.slice(0, 2).map((event) => (
                <Link key={event.id} href={`/r/${entry.slug}/book`} className="flex items-center gap-2 rounded-2xl bg-cedar-soft px-3 py-2 text-sm text-cedar">
                  <CalendarDays className="size-4 shrink-0" />
                  <span className="truncate font-semibold">{pick(event.title)}</span>
                  <span className="ms-auto shrink-0 text-xs">{formatWhen(event.startsAt, locale)}</span>
                </Link>
              ))}
              <div className="flex flex-wrap gap-2 pt-1 text-xs font-semibold">
                {entry.reservations ? (
                  <Link href={`/r/${entry.slug}/book`} className="inline-flex items-center gap-1 rounded-full border border-sand px-3 py-1.5">
                    <CalendarDays className="size-3.5" />
                    {t("bookTitle")}
                  </Link>
                ) : null}
                {entry.pickup ? (
                  <Link href={`/r/${entry.slug}/pickup`} className="inline-flex items-center gap-1 rounded-full border border-sand px-3 py-1.5">
                    <ShoppingBag className="size-3.5" />
                    {t("pickupTitle")}
                  </Link>
                ) : null}
                {entry.giftCards ? (
                  <Link href={`/r/${entry.slug}/gift`} className="inline-flex items-center gap-1 rounded-full border border-sand px-3 py-1.5">
                    <Gift className="size-3.5" />
                    {t("giftTitle")}
                  </Link>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </PlatformShell>
  );
}
