"use client";

import Link from "next/link";
import { BookOpen, CalendarDays, CreditCard, FileText, Gamepad2, Gift, MapPin, Receipt, ShoppingBag, Wallet } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Logo, Money } from "@/components/ui";
import { useGuest } from "./guest-context";
import { OrderTracker } from "./order-tracker";
import { RewardsCard } from "./rewards";
import { ServicePanel } from "./service";

export function GuestHome() {
  const { t, pick } = useLocale();
  const { restaurant, table, bill, basePath, has, words } = useGuest();
  const { brand } = restaurant;
  const openBill = bill?.status === "open" ? bill : null;
  const venue = `/r/${restaurant.slug}`;
  const { options } = restaurant;
  const extras = [
    has("reservations") && options.reservations ? { href: `${venue}/book`, label: t("bookTitle"), icon: CalendarDays } : null,
    has("pickup") && options.pickup ? { href: `${venue}/pickup`, label: t("pickupTitle"), icon: ShoppingBag } : null,
    has("gift_cards") ? { href: `${venue}/gift`, label: t("giftTitle"), icon: Gift } : null,
    options.prescriptions ? { href: `${venue}/prescription`, label: t("prescriptionTitle"), icon: FileText } : null,
    options.games?.enabled ? { href: `${venue}/play?back=${encodeURIComponent(`${venue}/t/${table}`)}`, label: t("miniGames"), icon: Gamepad2 } : null,
    { href: "/wallet", label: t("walletTitle"), icon: Wallet },
  ].filter((extra) => extra !== null);

  return (
    <main className="flex flex-1 flex-col">
      <section className="relative overflow-hidden rounded-b-[2.5rem] bg-cedar px-6 pb-10 pt-5 text-white">
        {brand.cover ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={brand.cover} alt="" className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/15" />
          </>
        ) : null}
        <div className="pointer-events-none absolute -end-16 -top-16 size-56 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-24 -start-10 size-56 rounded-full bg-gold/20" />
        <div className="relative flex items-center justify-between">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
            {pick(words.spot)} {table}
          </span>
          <LanguageToggle className="border-white/30 bg-white/10 text-white hover:bg-white/20" />
        </div>
        <div className="relative mt-10">
          {brand.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logo} alt="" className="mb-3 size-16 rounded-2xl bg-white object-contain p-1 shadow-lg" />
          ) : null}
          <p className="text-sm text-white/75">{t("welcome")}</p>
          <h1 className="mt-1 font-display text-3xl font-bold">{pick(restaurant.name)}</h1>
          <p className="mt-1 text-white/80">{pick(restaurant.tagline)}</p>
          <p className="mt-3 inline-flex items-center gap-1 text-xs text-white/70">
            <MapPin className="size-3.5" />
            {pick(restaurant.address)}
          </p>
        </div>
      </section>

      <section className="relative z-10 -mt-6 flex flex-col gap-3 px-5">
        {openBill && has("payments") ? (
          <Link
            href={`${basePath}/pay`}
            className="flex items-center gap-4 rounded-3xl border border-sand bg-white p-4 shadow-md"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-terracotta-soft text-terracotta">
              <Receipt className="size-6" />
            </span>
            <span className="flex-1">
              <span className="block text-sm text-muted">{t("leftToPay")}</span>
              <Money
                value={openBill.summary.remaining}
                rate={restaurant.lbpRate}
                className="text-xl font-bold"
              />
            </span>
            <span className="rounded-full bg-cedar px-4 py-2 text-sm font-semibold text-white">{t("pay")}</span>
          </Link>
        ) : null}

        <Link
          href={`${basePath}/menu`}
          className="flex items-center gap-4 rounded-3xl border border-sand bg-white p-4 shadow-sm"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-cedar-soft text-cedar">
            <BookOpen className="size-6" />
          </span>
          <span className="flex-1 font-semibold">{t("browse")} {pick(words.menu)}</span>
        </Link>

        {/* With an open bill, the bill card above is the way to pay: no second button for the same thing. */}
        {has("payments") && !openBill ? (
          <Link
            href={`${basePath}/pay`}
            className="flex items-center gap-4 rounded-3xl border border-sand bg-white p-4 shadow-sm"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-sand text-ink">
              <CreditCard className="size-6" />
            </span>
            <span className="flex-1 font-semibold">{t("payBill")}</span>
          </Link>
        ) : null}

        {has("ordering") ? <OrderTracker /> : null}
        {has("table_service") ? <ServicePanel /> : null}
        {has("rewards") ? <RewardsCard /> : null}

        <nav aria-label={t("moreFromUs")} className="grid grid-cols-2 gap-2 pt-1 text-sm font-semibold">
          {extras.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-2 rounded-2xl border border-sand bg-white px-3 py-3">
              <Icon className="size-4 text-cedar" />
              {label}
            </Link>
          ))}
        </nav>
      </section>

      <footer className="mt-auto flex flex-col items-center gap-2 px-6 py-8 text-center text-xs text-muted">
        <p>
          {t("scanHint")} · {t("noAppNeeded")}
        </p>
        <Logo className="text-sm text-ink" />
      </footer>
    </main>
  );
}
