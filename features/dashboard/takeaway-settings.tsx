"use client";

import { useState } from "react";
import { PauseCircle, ShoppingBag } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { takeawaySettings, takeawayStatus } from "@/lib/takeaway-rules";
import type { TakeawaySettings } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { ErrorNote, Field, Switch, inputClass } from "./form-kit";

function useSaveTakeaway() {
  const { slug, refresh } = useDashboard();
  return async (takeaway: Omit<Partial<TakeawaySettings>, "hours" | "minOrder"> & { hours?: TakeawaySettings["hours"] | null; minOrder?: number | null }) => {
    await api(`/api/restaurants/${slug}/settings`, { method: "PATCH", body: { options: { takeaway } } });
    await refresh();
  };
}

/** One tap to stop takeaway during a rush, and to start it again. On the orders board. */
export function TakeawayPauseSwitch() {
  const { t } = useLocale();
  const { data } = useDashboard();
  const save = useSaveTakeaway();
  const [busy, setBusy] = useState(false);
  const options = data.restaurant.options;
  if (!options.pickup || !data.restaurant.access.features.includes("pickup")) {
    return null;
  }
  const paused = takeawaySettings(options).paused;
  return (
    <button
      type="button"
      aria-pressed={paused}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await save({ paused: !paused });
        } finally {
          setBusy(false);
        }
      }}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition",
        paused ? "border-terracotta bg-terracotta-soft text-terracotta" : "border-sand bg-white",
      )}
    >
      <PauseCircle className="size-4" />
      {paused ? t("takeawayPausedResume") : t("pauseTakeaway")}
    </button>
  );
}

/** How takeaway works: kitchen time, pick-up times, hours, minimum order, instructions, car pick-up. */
export function TakeawaySettingsCard() {
  const { t } = useLocale();
  const { data } = useDashboard();
  const save = useSaveTakeaway();
  const current = takeawaySettings(data.restaurant.options);
  const [form, setForm] = useState({
    prepMinutes: String(current.prepMinutes),
    slotMinutes: current.slotMinutes,
    useHours: Boolean(current.hours),
    from: current.hours?.from ?? "11:00",
    to: current.hours?.to ?? "23:00",
    minOrder: current.minOrder ? String(current.minOrder) : "",
    instructions: current.instructions ?? "",
    curbside: current.curbside,
  });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => {
    setSaved(false);
    setForm({ ...form, ...patch });
  };

  if (!data.restaurant.access.features.includes("pickup")) {
    return null;
  }
  const status = takeawayStatus(current, new Date());

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await save({
        prepMinutes: Number(form.prepMinutes),
        slotMinutes: form.slotMinutes,
        hours: form.useHours ? { from: form.from, to: form.to } : null,
        minOrder: form.minOrder ? Number(form.minOrder) : null,
        instructions: form.instructions,
        curbside: form.curbside,
      });
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={t("takeawaySettings")}>
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-cedar-soft text-cedar">
            <ShoppingBag className="size-5" />
          </span>
          <div>
            <h2 className="font-bold">{t("takeawaySettings")}</h2>
            <p className="text-sm text-muted">{t("takeawaySettingsHint")}</p>
          </div>
        </div>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-xs font-semibold",
            status === "open" ? "bg-cedar-soft text-cedar" : "bg-terracotta-soft text-terracotta",
          )}
        >
          {status === "open" ? t("takeawayOpenNow") : status === "paused" ? t("takeawayPausedShort") : t("takeawayClosedShort")}
        </span>
      </div>

      {data.restaurant.options.pickup ? null : <p className="rounded-2xl bg-sand/60 p-3 text-sm">{t("takeawayTurnOnFirst")}</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("prepMinutes")} hint={t("prepMinutesHint")}>
          <input type="number" min={5} max={120} value={form.prepMinutes} onChange={(event) => set({ prepMinutes: event.target.value })} dir="ltr" className={inputClass} />
        </Field>
        <div className="space-y-1.5 text-sm font-medium">
          <span>{t("slotEvery")}</span>
          <div className="grid grid-cols-2 rounded-2xl border border-sand bg-white p-1">
            {([15, 30] as const).map((minutes) => (
              <button
                key={minutes}
                type="button"
                aria-pressed={form.slotMinutes === minutes}
                onClick={() => set({ slotMinutes: minutes })}
                className={cn("rounded-xl px-3 py-2 text-sm font-semibold", form.slotMinutes === minutes ? "bg-cedar text-white" : "text-muted")}
              >
                {minutes} {t("minutesShort")}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-2xl bg-cream p-4">
        <Switch checked={form.useHours} label={t("takeawayHours")} onChange={(useHours) => set({ useHours })} />
        {form.useHours ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("hoursFrom")}>
              <input type="time" value={form.from} onChange={(event) => set({ from: event.target.value })} dir="ltr" className={inputClass} />
            </Field>
            <Field label={t("hoursTo")}>
              <input type="time" value={form.to} onChange={(event) => set({ to: event.target.value })} dir="ltr" className={inputClass} />
            </Field>
          </div>
        ) : (
          <p className="text-xs text-muted">{t("takeawayHoursHint")}</p>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("minOrder")} hint={t("minOrderHint")}>
          <input type="number" min={0} step="0.5" value={form.minOrder} onChange={(event) => set({ minOrder: event.target.value })} placeholder="0" dir="ltr" className={inputClass} />
        </Field>
        <Field label={t("pickupInstructions")} hint={t("pickupInstructionsHint")}>
          <input value={form.instructions} maxLength={200} onChange={(event) => set({ instructions: event.target.value })} placeholder={t("pickupInstructionsPlaceholder")} className={inputClass} />
        </Field>
      </div>

      <div className="space-y-1">
        <Switch checked={form.curbside} label={t("curbsideSetting")} onChange={(curbside) => set({ curbside })} />
        <p className="text-xs text-muted">{t("curbsideSettingHint")}</p>
      </div>

      <ErrorNote message={error} />
      <div className="flex items-center gap-3">
        <Button loading={busy} onClick={submit}>
          {t("save")}
        </Button>
        {saved ? <span className="text-sm text-cedar">{t("saved")}</span> : null}
      </div>
    </Card>
    </section>
  );
}
