"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card } from "@/components/ui";
import { useDashboard } from "./dashboard-shell";
import { MenuLinkCard } from "./menu-link-card";

export function TablesQr() {
  const { t, pick } = useLocale();
  const { data } = useDashboard();
  const { restaurant } = data;
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "",
  );

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t("tablesAndQr")}</h1>
          <p className="mt-1 max-w-xl text-sm text-muted">{t("qrHint")}</p>
        </div>
        <Button variant="secondary" onClick={() => window.print()}>
          <Printer className="size-4" />
          {t("printQr")}
        </Button>
      </div>
      <div className="no-print">
        <MenuLinkCard />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4 print:grid-cols-3">
        {Array.from({ length: restaurant.tableCount }, (_, index) => index + 1).map((table) => {
          const path = `/r/${restaurant.slug}/t/${table}`;
          return (
            <Card key={table} className="flex flex-col items-center gap-2 text-center print:break-inside-avoid">
              <p className="text-sm font-semibold text-cedar">{pick(restaurant.name)}</p>
              {origin ? <QrImage value={`${origin}${path}`} /> : <div className="aspect-square w-full" />}
              <p className="text-lg font-bold">
                {t("table")} {table}
              </p>
              <p className="text-[11px] text-muted">{t("scanHint")}</p>
              <Link href={path} target="_blank" className="no-print text-xs font-medium text-cedar underline">
                {t("openGuestView")}
              </Link>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

const noopSubscribe = () => () => undefined;

function QrImage({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    QRCode.toDataURL(value, { margin: 1, width: 320, color: { dark: "#1d2320", light: "#ffffff" } }).then(setSrc);
  }, [value]);

  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- generated data URL
    <img src={src} alt={value} className="aspect-square w-full max-w-48" />
  ) : (
    <div className="aspect-square w-full max-w-48 animate-pulse rounded-xl bg-sand" />
  );
}
