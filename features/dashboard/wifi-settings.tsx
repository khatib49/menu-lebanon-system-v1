"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2, Wifi } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { fill } from "@/lib/i18n";
import type { WifiData, WifiSettings } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { ErrorNote, Field, Switch, inputClass } from "./form-kit";

const SHOWN = 5;

/** Guest Wi-Fi: the network guests get in the menu once they leave their number, and the numbers they left. */
export function WifiSettingsCard() {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const [data, setData] = useState<WifiData | null>(null);
  const [form, setForm] = useState<WifiSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/restaurants/${slug}/wifi`;
  const fail = useCallback((caught: unknown) => setError(caught instanceof Error ? caught.message : t("somethingWrong")), [t]);

  useEffect(() => {
    api<WifiData>(url)
      .then((loaded) => {
        setData(loaded);
        setForm((current) => current ?? loaded.settings);
      })
      .catch(fail);
  }, [url, fail]);

  const set = (patch: Partial<WifiSettings>) => {
    setSaved(false);
    setForm((current) => (current ? { ...current, ...patch } : current));
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<WifiData>(url, { method: "PATCH", body: form });
      setData(updated);
      setForm(updated.settings);
      setSaved(true);
    } catch (caught) {
      fail(caught);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string, phone: string) => {
    if (!window.confirm(fill(t("wifiConfirmRemove"), { phone: `\u2066${phone}\u2069` }))) {
      return;
    }
    setError(null);
    try {
      setData(await api<WifiData>(`${url}/guests/${id}`, { method: "DELETE" }));
    } catch (caught) {
      fail(caught);
    }
  };

  const on = data?.settings.enabled ?? false;
  return (
    <section aria-label={t("wifiSettings")}>
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cedar-soft text-cedar">
              <Wifi className="size-5" />
            </span>
            <div>
              <h2 className="font-bold">{t("wifiSettings")}</h2>
              <p className="text-sm text-muted">{t("wifiSettingsHint")}</p>
            </div>
          </div>
          {data ? (
            <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", on ? "bg-cedar-soft text-cedar" : "bg-sand text-ink")}>{on ? t("wifiOn") : t("wifiOff")}</span>
          ) : null}
        </div>

        {form ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t("wifiNetworkLabel")} hint={t("wifiNetworkHint")}>
                <input
                  value={form.network}
                  onChange={(event) => set({ network: event.target.value, ...(event.target.value.trim() ? {} : { enabled: false }) })}
                  maxLength={32}
                  dir="auto"
                  autoComplete="off"
                  spellCheck={false}
                  className={inputClass}
                />
              </Field>
              <Field label={t("wifiPassword")} hint={t("wifiPasswordHint")}>
                {/* Shown as typed: guests see it too, and a typo would send them back to the waiter. */}
                <input
                  value={form.password}
                  onChange={(event) => set({ password: event.target.value })}
                  maxLength={63}
                  dir="ltr"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className={cn(inputClass, "font-mono")}
                />
              </Field>
            </div>
            <div className="space-y-1">
              <Switch checked={form.enabled} disabled={!form.network.trim()} label={t("wifiShow")} onChange={(enabled) => set({ enabled })} />
              {form.network.trim() ? null : <p className="text-xs text-muted">{t("wifiNeedsNetwork")}</p>}
            </div>
          </>
        ) : null}
        <ErrorNote message={error} />
        {form ? (
          <div className="flex items-center gap-3">
            <Button loading={busy} onClick={save}>
              {t("save")}
            </Button>
            {saved ? <span className="text-sm text-cedar">{t("saved")}</span> : null}
          </div>
        ) : null}

        {data && (on || data.guests.length) ? <Numbers guests={data.guests} onRemove={remove} /> : null}
      </Card>
    </section>
  );
}

function Numbers({ guests, onRemove }: { guests: WifiData["guests"]; onRemove: (id: string, phone: string) => Promise<void> }) {
  const { t, locale } = useLocale();
  const [all, setAll] = useState(false);
  if (guests.length === 0) {
    return <p className="rounded-2xl bg-cream p-4 text-sm text-muted">{t("wifiNoNumbers")}</p>;
  }
  return (
    <div className="space-y-3 rounded-2xl bg-cream p-4">
      <p className="text-sm">
        {t("wifiNumbers")}: <strong>{guests.length}</strong> · {t("wifiNumbersOffers")}: <strong>{guests.filter((guest) => guest.offersAt).length}</strong>
      </p>
      <ul className="divide-y divide-sand rounded-2xl border border-sand bg-white">
        {(all ? guests : guests.slice(0, SHOWN)).map((guest) => (
          <li key={guest.id} className="flex items-center gap-3 ps-4 pe-1">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
              <bdi dir="ltr" className="font-semibold tabular-nums">
                {guest.phone}
              </bdi>
              {guest.name ? <span className="truncate">{guest.name}</span> : null}
              {guest.offersAt ? <span className="rounded-full bg-cedar-soft px-2 py-0.5 text-[11px] font-semibold text-cedar">{t("wifiNumbersOffers")}</span> : null}
              <span className="text-xs text-muted sm:ms-auto">
                {fill(t("wifiLastVisit"), { date: formatDate(guest.lastAt, locale) })} · {fill(t("wifiVisits"), { count: guest.visits })}
              </span>
            </div>
            <button
              type="button"
              aria-label={fill(t("wifiRemove"), { phone: guest.phone })}
              onClick={() => void onRemove(guest.id, guest.phone)}
              className="grid size-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-terracotta-soft hover:text-terracotta"
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      {!all && guests.length > SHOWN ? (
        <button type="button" onClick={() => setAll(true)} className="min-h-11 text-sm font-semibold text-cedar">
          {fill(t("wifiShowAll"), { count: guests.length })}
        </button>
      ) : null}
      <p className="text-xs text-muted">{t("wifiNumbersNote")}</p>
    </div>
  );
}
