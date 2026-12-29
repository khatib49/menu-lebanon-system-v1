"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { FlaskConical, Route } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { isDemoSlug } from "@/lib/demo-slug";
import { OutsideGuard } from "./outside";

/** The example business whose name, menu and photos are a real restaurant's, so its own pages say they are a demo too. */
const EXAMPLE = "soubras";

/** The business a page belongs to: `/<slug>`, or `/r/<slug>/…`, `/dashboard/<slug>/…`, `/staff/<slug>`, `/login/<slug>`. */
function slugOf(pathname: string): string {
  const [first = "", second = ""] = pathname.split("/").filter(Boolean);
  return ["r", "dashboard", "staff", "login"].includes(first) ? second : first;
}

const noop = () => () => undefined;

/** On every screen of a demo: a strip that says so, with the way back to the tour, and no way out to WhatsApp or Google. */
export function DemoFrame() {
  const { t } = useLocale();
  const slug = slugOf(usePathname());
  // The tour and the owner's Brand page show these screens in a frame of their own.
  const preview = useSearchParams().get("preview") === "1";
  // Null until the page runs in the browser: only then are the language and the frame known.
  const framed = useSyncExternalStore<boolean | null>(noop, () => window.parent !== window, () => null);
  const copy = isDemoSlug(slug);
  if (framed === null || (!copy && slug !== EXAMPLE)) {
    return null;
  }
  return (
    <>
      {copy ? <OutsideGuard /> : null}
      {preview || framed ? null : (
        <div data-testid="demo-strip" className="no-print flex h-(--demo-bar) items-center gap-2 bg-ink px-4 text-xs font-semibold text-white">
          {/* The opening screen makes room for the strip (app/globals.css), and a page opened from another one shows it. */}
          <style>{":root{--demo-bar:2.75rem;scroll-padding-top:2.75rem}"}</style>
          <FlaskConical className="size-3.5 shrink-0 text-gold" />
          <span className="flex-1 truncate">{t("demoStrip")}</span>
          {copy ? (
            <Link href={`/demo/${slug}`} className="flex min-h-11 items-center gap-1.5 px-2 underline underline-offset-4">
              <Route className="size-3.5" />
              {t("demoTour")}
            </Link>
          ) : null}
        </div>
      )}
    </>
  );
}
