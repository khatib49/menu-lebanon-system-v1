"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, FileUp } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { MenuImport } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";

/** The way into the menu import from the menu editor: an invitation on an empty menu, a reminder when one waits. */
export function MenuImportLink() {
  const { t } = useLocale();
  const { slug, data } = useDashboard();
  const [status, setStatus] = useState<MenuImport["status"] | null>(null);
  const empty = data.restaurant.items.length === 0;

  useEffect(() => {
    let active = true;
    api<{ import: MenuImport | null }>(`/api/restaurants/${slug}/menu/import`)
      .then((answer) => active && setStatus(answer.import?.status ?? null))
      // The link still works without knowing what waits behind it.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [slug]);

  const waiting = status === "review" || status === "reading";
  return (
    <Link
      href={`/dashboard/${slug}/menu/import`}
      className={cn(
        "flex min-h-14 items-center gap-3 rounded-3xl border px-4 py-3",
        waiting ? "border-gold/40 bg-gold/10" : empty ? "border-cedar bg-cedar-soft" : "border-sand bg-white",
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-cedar text-white">
        <FileUp className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">
          {status === "reading" ? t("importReading") : status === "review" ? t("importWaiting") : empty ? t("importEmptyTitle") : t("importMenu")}
        </span>
        {!waiting && empty ? <span className="block text-sm text-muted">{t("importMenu")}</span> : null}
      </span>
      {status === "review" ? <span className="shrink-0 text-sm font-semibold text-cedar underline">{t("importReview")}</span> : null}
      <ChevronRight className="size-5 shrink-0 text-muted rtl:rotate-180" />
    </Link>
  );
}
