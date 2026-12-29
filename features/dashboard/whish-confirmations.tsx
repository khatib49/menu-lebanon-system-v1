"use client";

import { useState } from "react";
import { Smartphone } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Money } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatTime } from "@/lib/format";
import type { WhishToConfirm } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";

/**
 * Whish transfers guests say they sent. The owner checks their Whish app for the amount and the
 * reference, then confirms (it counts as paid) or marks it not received.
 */
export function WhishConfirmations() {
  const { t } = useLocale();
  const { data } = useDashboard();
  if (!data.whish?.length) {
    return null;
  }
  return (
    <section className="rounded-3xl border-2 border-gold/60 bg-gold/10 p-4" aria-label={t("whishToConfirm")}>
      <h2 className="mb-1 flex items-center gap-2 font-bold">
        <Smartphone className="size-5 text-cedar" />
        {t("whishToConfirm")}
        <span className="rounded-full bg-gold px-2 py-0.5 text-xs text-on-gold">{data.whish.length}</span>
      </h2>
      <p className="mb-3 text-xs text-muted">{t("whishToConfirmHint")}</p>
      <ul className="space-y-2">
        {data.whish.map((entry) => (
          <WhishRow key={entry.id} entry={entry} />
        ))}
      </ul>
    </section>
  );
}

function WhishRow({ entry }: { entry: WhishToConfirm }) {
  const { t, locale } = useLocale();
  const { slug, refresh } = useDashboard();
  const [busy, setBusy] = useState<"confirm" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decide = async (decision: "confirm" | "reject") => {
    setBusy(decision);
    setError(null);
    try {
      await api(`/api/restaurants/${slug}/whish/${entry.id}`, { method: "POST", body: { decision } });
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3">
      {/* On a phone the buttons go under the amount instead of squeezing the reference. */}
      <div className="min-w-40 flex-1">
        <p className="font-semibold">
          {entry.kind === "order" ? `${t("takeaway")} #${entry.orderNumber} · ${entry.name ?? ""}` : `${t("table")} ${entry.table}`}
        </p>
        <p className="text-xs text-muted">
          {t("whishReference")}: <bdi className="font-mono font-semibold text-ink" dir="ltr">{entry.reference}</bdi> · {formatTime(entry.sentAt, locale)}
        </p>
        {error ? <p className="text-xs text-terracotta">{error}</p> : null}
      </div>
      <Money value={entry.total} showLbp={false} className="text-lg font-bold" />
      <div className="flex gap-2">
        <Button className="px-3 py-2 text-xs" loading={busy === "confirm"} onClick={() => void decide("confirm")}>
          {t("whishReceived")}
        </Button>
        <Button variant="secondary" className="px-3 py-2 text-xs" loading={busy === "reject"} onClick={() => void decide("reject")}>
          {t("whishNotReceived")}
        </Button>
      </div>
    </li>
  );
}
