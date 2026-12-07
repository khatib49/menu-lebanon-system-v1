"use client";

import { useState } from "react";
import { BellRing, Cake, Check, Flame, Receipt } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { ServiceRequest } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { minutesSince } from "./orders-board";

const icons = { waiter: BellRing, bill: Receipt, cake: Cake, coal: Flame };

/** Waiter, bill and birthday-cake calls from tables, shown on top of every dashboard page until handled. */
export function ServiceAlerts() {
  const { t } = useLocale();
  const { data } = useDashboard();
  const open = data.serviceRequests.filter((request) => request.status === "open");
  if (open.length === 0) {
    return null;
  }
  return (
    <section aria-label={t("serviceCalls")} className="mb-6 space-y-2" aria-live="polite">
      {open.map((request) => (
        <ServiceAlert key={request.id} request={request} />
      ))}
    </section>
  );
}

function ServiceAlert({ request }: { request: ServiceRequest }) {
  const { t } = useLocale();
  const { slug, refresh } = useDashboard();
  const [busy, setBusy] = useState(false);
  const Icon = icons[request.type];

  const complete = async () => {
    setBusy(true);
    try {
      await api(`/api/restaurants/${slug}/requests/${request.id}`, { method: "PATCH" });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-terracotta/30 bg-terracotta-soft px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-terracotta text-white">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {t("table")} {request.table}{" "}
          <span className="font-normal">
            {request.type === "waiter" ? t("waiterCall") : request.type === "bill" ? t("billCall") : request.type === "coal" ? t("coalCall") : t("cakeCall")}
          </span>{" "}
          {request.type === "cake" ? <strong>{request.personName} 🎂</strong> : null}
        </p>
        <p className="text-xs text-muted">
          {minutesSince(request.createdAt)} {t("minutesShort")}
          {request.type === "cake" ? ` · ${request.timing === "now" ? t("bringNow") : t("bringWithDessert")}` : ""}
          {request.note ? ` · “${request.note}”` : ""}
        </p>
      </div>
      <Button variant="secondary" onClick={complete} loading={busy} className="px-3 py-2 text-xs">
        <Check className="size-4" />
        {t("markHandled")}
      </Button>
    </div>
  );
}
