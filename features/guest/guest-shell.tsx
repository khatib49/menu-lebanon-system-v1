"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { LanguageToggle, Spinner } from "@/components/ui";
import { api } from "@/lib/api-client";
import { brandStyle } from "@/lib/brand-style";
import { isDemoSlug } from "@/lib/demo-slug";
import type { Brand, LocalizedText, PublicEntity } from "@/lib/types";
import { GuestProvider } from "./guest-context";
import { OfflineSupport } from "./offline";
import { plantSampleUsual } from "./usual-memory";
import { WifiProvider } from "./wifi";

export function GuestShell({
  params,
  children,
}: {
  params: Promise<{ slug: string; table: string }>;
  children: ReactNode;
}) {
  const { slug, table } = use(params);
  const tableNumber = Number(table);
  const preview = useSearchParams().get("preview") === "1";
  const [restaurant, setRestaurant] = useState<PublicEntity | null>(null);
  const [previewBrand, setPreviewBrand] = useState<Brand | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<PublicEntity>(`/api/restaurants/${slug}`)
      .then((data) => {
        if (!Number.isInteger(tableNumber) || tableNumber < 1 || tableNumber > data.tableCount) {
          setFailed(true);
          return;
        }
        if (isDemoSlug(slug)) {
          plantSampleUsual(data);
        }
        setRestaurant(data);
      })
      .catch(() => setFailed(true));
  }, [slug, tableNumber]);

  // The Brand page shows this menu in a frame and sends the colours being edited, before they are saved.
  useEffect(() => {
    if (!preview) {
      return;
    }
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; brand?: Brand } | null;
      if (event.origin === window.location.origin && data?.type === "tawla-brand-preview" && data.brand) {
        setPreviewBrand(data.brand);
      }
    };
    window.addEventListener("message", onMessage);
    window.parent?.postMessage({ type: "tawla-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [preview]);

  const shown = restaurant && previewBrand ? { ...restaurant, brand: previewBrand } : restaurant;

  return (
    <div
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-cream font-sans"
      style={shown ? brandStyle(shown.brand) : undefined}
    >
      {failed ? (
        <NotFound />
      ) : shown?.access.status === "suspended" ? (
        <Unavailable name={shown.name} />
      ) : shown ? (
        <GuestProvider slug={slug} table={tableNumber} restaurant={shown} preview={preview}>
          {preview ? null : <OfflineSupport />}
          <WifiProvider>{children}</WifiProvider>
        </GuestProvider>
      ) : (
        <Spinner />
      )}
    </div>
  );
}

function Unavailable({ name }: { name: LocalizedText }) {
  const { pick, locale } = useLocale();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <p className="text-4xl">🕰️</p>
      <p className="font-semibold">{pick(name)}</p>
      <p className="text-sm text-muted">
        {locale === "ar" ? "المنيو الرقمي غير متاح حاليا. اطلب من الفريق المساعدة." : "The digital menu is not available right now. Please ask the staff."}
      </p>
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
