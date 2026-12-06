"use client";

import Link from "next/link";
import { BookOpen, CreditCard, MapPin, Receipt } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Logo, Money } from "@/components/ui";
import { useGuest } from "./guest-context";
import { OrderTracker } from "./order-tracker";
import { RewardsCard } from "./rewards";
import { ServicePanel } from "./service";

export function GuestHome() {
  const { t, pick } = useLocale();
  const { restaurant, table, bill, basePath } = useGuest();
  const openBill = bill?.status === "open" ? bill : null;

  return (
    <main className="flex flex-1 flex-col">
      <section className="relative overflow-hidden rounded-b-[2.5rem] bg-cedar px-6 pb-10 pt-5 text-white">
        <div className="pointer-events-none absolute -end-16 -top-16 size-56 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-24 -start-10 size-56 rounded-full bg-gold/20" />
        <div className="relative flex items-center justify-between">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
            {t("table")} {table}
          </span>
          <LanguageToggle className="border-white/30 bg-white/10 text-white hover:bg-white/20" />
        </div>
        <div className="relative mt-10">
          <p className="text-sm text-white/75">{t("welcome")}</p>
          <h1 className="mt-1 text-3xl font-bold">{pick(restaurant.name)}</h1>
          <p className="mt-1 text-white/80">{pick(restaurant.tagline)}</p>
          <p className="mt-3 inline-flex items-center gap-1 text-xs text-white/70">
            <MapPin className="size-3.5" />
            {pick(restaurant.address)}
          </p>
        </div>
      </section>

      <section className="relative z-10 -mt-6 flex flex-col gap-3 px-5">
        {openBill ? (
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
          <span className="flex-1 font-semibold">{t("viewMenu")}</span>
        </Link>

        <Link
          href={`${basePath}/pay`}
          className="flex items-center gap-4 rounded-3xl border border-sand bg-white p-4 shadow-sm"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-sand text-ink">
            <CreditCard className="size-6" />
          </span>
          <span className="flex-1 font-semibold">{t("payBill")}</span>
        </Link>

        <OrderTracker />
        <ServicePanel />
        <RewardsCard />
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
