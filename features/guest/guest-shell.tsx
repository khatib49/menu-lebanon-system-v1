"use client";

import Link from "next/link";
import { use, useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { Restaurant } from "@/lib/types";
import { GuestProvider } from "./guest-context";

export function GuestShell({
  params,
  children,
}: {
  params: Promise<{ slug: string; table: string }>;
  children: ReactNode;
}) {
  const { slug, table } = use(params);
  const tableNumber = Number(table);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<Restaurant>(`/api/restaurants/${slug}`)
      .then((data) => {
        if (!Number.isInteger(tableNumber) || tableNumber < 1 || tableNumber > data.tableCount) {
          setFailed(true);
          return;
        }
        setRestaurant(data);
      })
      .catch(() => setFailed(true));
  }, [slug, tableNumber]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-cream">
      {failed ? (
        <NotFound />
      ) : restaurant ? (
        <GuestProvider slug={slug} table={tableNumber} restaurant={restaurant}>
          {children}
        </GuestProvider>
      ) : (
        <Spinner />
      )}
    </div>
  );
}

function NotFound() {
  const { locale } = useLocale();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-4xl">🍽️</p>
      <p className="font-semibold">
        {locale === "ar" ? "لم نجد هذه الطاولة" : "We couldn't find this table"}
      </p>
      <p className="text-sm text-muted">
        {locale === "ar" ? "امسح رمز QR الموجود على طاولتك مجددا" : "Scan the QR code on your table again"}
      </p>
    </div>
  );
}

/** Sticky top bar for guest sub-pages. */
export function GuestHeader({ title, backHref, action }: { title: string; backHref?: string; action?: ReactNode }) {
  const { t, locale } = useLocale();
  const BackIcon = locale === "ar" ? ChevronRight : ChevronLeft;
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-sand bg-cream/95 px-4 py-3 backdrop-blur">
      {backHref ? (
        <Link
          href={backHref}
          aria-label={t("back")}
          className="grid size-9 place-items-center rounded-full bg-white shadow-sm"
        >
          <BackIcon className="size-5" />
        </Link>
      ) : null}
      <h1 className="flex-1 truncate text-base font-bold">{title}</h1>
      {action}
      <LanguageToggle />
    </header>
  );
}
