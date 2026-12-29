"use client";

import { useEffect, useState } from "react";
import { MessageCircle, Star } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui";

type Outside = { kind: "whatsapp"; message: string } | { kind: "google" };

function readOutside(href: string): Outside | null {
  const url = new URL(href, window.location.href);
  if (url.hostname === "wa.me") {
    return { kind: "whatsapp", message: url.searchParams.get("text") ?? "" };
  }
  return url.hostname === "example.com" ? { kind: "google" } : null;
}

/**
 * In a demo copy, links that would leave for WhatsApp or Google show a note with what would open there instead, so
 * nobody is written to. The screen's own click handlers still run: "Send order on WhatsApp" reaches the orders board.
 */
export function OutsideGuard() {
  const { t } = useLocale();
  const [outside, setOutside] = useState<Outside | null>(null);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      const found = link?.href ? readOutside(link.href) : null;
      if (found) {
        event.preventDefault();
        setOutside(found);
      }
    };
    // `auxclick` is the middle button, which opens a new tab.
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, []);

  useEffect(() => {
    if (!outside) {
      return;
    }
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOutside(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [outside]);

  if (!outside) {
    return null;
  }
  const whatsapp = outside.kind === "whatsapp";
  const Icon = whatsapp ? MessageCircle : Star;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-end bg-black/50 p-4 sm:place-items-center" onClick={() => setOutside(null)}>
      <div role="dialog" aria-modal="true" aria-labelledby="demo-outside" className="w-full max-w-md space-y-3 rounded-3xl bg-white p-5" onClick={(event) => event.stopPropagation()}>
        <h2 id="demo-outside" className="flex items-center gap-2 text-lg font-bold">
          <Icon className="size-5 text-cedar" />
          {t(whatsapp ? "demoOutsideWhatsapp" : "demoOutsideGoogle")}
        </h2>
        <p className="text-sm text-muted">{t(whatsapp ? (outside.message ? "demoOutsideWhatsappHint" : "demoOutsideWhatsappEmpty") : "demoOutsideGoogleHint")}</p>
        {whatsapp && outside.message ? (
          <p dir="auto" className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl rounded-ss-sm bg-cedar-soft p-3 text-sm">
            {outside.message}
          </p>
        ) : null}
        <Button autoFocus className="w-full" onClick={() => setOutside(null)}>
          {t("close")}
        </Button>
      </div>
    </div>
  );
}
