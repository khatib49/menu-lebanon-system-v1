"use client";

import { Clock } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/components/ui";
import { minutesSince } from "@/features/dashboard/orders-board";
import type { StaffOrder } from "@/lib/types";

/** What to make or carry: quantity, dish, choices and the guest's note. */
export function OrderLines({ lines }: { lines: StaffOrder["lines"] }) {
  const { pick, locale } = useLocale();
  return (
    <ul className="space-y-2">
      {lines.map((line, index) => (
        <li key={index} className="text-base leading-snug">
          <span className="font-bold tabular-nums">{line.quantity}×</span> {pick(line.name)}
          {line.modifiers.length ? <span className="block text-sm text-muted">{line.modifiers.map(pick).join(locale === "ar" ? "، " : ", ")}</span> : null}
          {line.note ? <span className="mt-1 block rounded-lg bg-gold/20 px-2 py-1 text-sm font-semibold">{line.note}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** Minutes since the guest ordered or called; red once it is long. */
export function Waiting({ since, long }: { since: string; long: number }) {
  const { t } = useLocale();
  const minutes = minutesSince(since);
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-sm tabular-nums", minutes >= long ? "font-bold text-terracotta" : "text-muted")}>
      <Clock className="size-4" />
      {minutes} {t("minutesShort")}
    </span>
  );
}
