"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Banknote, Car, Info, Smartphone } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { OrderLineInput } from "@/lib/store";
import { fill } from "@/lib/i18n";
import { missingForMinimum, pickupSlots, takeawaySettings, takeawayStatus } from "@/lib/takeaway-rules";
import type { Order, PublicEntity, WhishInstructions } from "@/lib/types";
import { guestName, wallet } from "@/features/guest/device";
import { rememberOrder } from "@/features/guest/usual-memory";
import { Field, fieldClass } from "./venue-shell";

export type PayWith = "cash" | "whish";

export type TakeawayForm = {
  name: string;
  phone: string;
  /** "" = as soon as possible, otherwise an ISO time. */
  at: string;
  payWith: PayWith;
  /** Bring it to the car (where the business offers it), and how to spot the car. */
  curbside: boolean;
  car: string;
};

export function useTakeawayForm(): [TakeawayForm, (patch: Partial<TakeawayForm>) => void] {
  const [form, setForm] = useState<TakeawayForm>(() => ({ name: guestName.get(), phone: "", at: "", payWith: "cash", curbside: false, car: "" }));
  return [form, (patch) => setForm((current) => ({ ...current, ...patch }))];
}

type Translate = ReturnType<typeof useLocale>["t"];

/**
 * Why the takeaway order can't be sent yet, in the guest's words; null = ready. Shown under the greyed-out
 * button, so the guest always knows what's missing.
 */
export function takeawayBlocker(entity: PublicEntity, form: TakeawayForm, total: number, t: Translate): string | null {
  const rules = takeawaySettings(entity.options);
  const status = takeawayStatus(rules, new Date());
  if (status === "paused") {
    return t("takeawayPaused");
  }
  const missing = missingForMinimum(rules, total);
  if (missing > 0) {
    return fill(t("takeawayAddMore"), { amount: `$${missing.toFixed(2)}`, minimum: `$${rules.minOrder!.toFixed(2)}` });
  }
  if (form.name.trim().length < 2) {
    return t("takeawayNeedName");
  }
  if (form.phone.replace(/\D/g, "").length < 6) {
    return t("takeawayNeedPhone");
  }
  if (!form.at && status === "closed") {
    return pickupSlots(rules).length ? t("takeawayNeedTime") : t("takeawayClosedNow");
  }
  if (form.curbside && form.car.trim().length < 2) {
    return t("takeawayNeedCar");
  }
  return null;
}

/** Name, phone, pick-up time and how to pay (cash at the counter, or Whish when the business set its number). */
export function TakeawayFields({ entity, form, onChange }: { entity: PublicEntity; form: TakeawayForm; onChange: (patch: Partial<TakeawayForm>) => void }) {
  const { t, locale } = useLocale();
  const rules = takeawaySettings(entity.options);
  const slots = useMemo(() => pickupSlots(takeawaySettings(entity.options)), [entity.options]);
  const openNow = takeawayStatus(rules, new Date()) === "open";
  const time = (date: Date) => date.toLocaleTimeString(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  const whish = Boolean(entity.options.whish?.number);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("yourName")}>
          <input value={form.name} onChange={(event) => onChange({ name: event.target.value })} autoComplete="name" className={fieldClass} />
        </Field>
        <Field label={t("phone")}>
          <input value={form.phone} onChange={(event) => onChange({ phone: event.target.value })} inputMode="tel" autoComplete="tel" placeholder="03 123 456" dir="ltr" className={fieldClass} />
        </Field>
      </div>
      <Field label={t("pickupTime")}>
        <select value={form.at} onChange={(event) => onChange({ at: event.target.value })} className={fieldClass}>
          {openNow ? <option value="">{fill(t("asapMinutes"), { minutes: rules.prepMinutes })}</option> : <option value="">{t("chooseTime")}</option>}
          {slots.map((slot) => (
            <option key={slot.toISOString()} value={slot.toISOString()}>
              {time(slot)}
            </option>
          ))}
        </select>
      </Field>
      {rules.curbside ? (
        <div className="space-y-2">
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-sand bg-white px-4 py-3 text-sm font-semibold">
            <input type="checkbox" checked={form.curbside} onChange={(event) => onChange({ curbside: event.target.checked })} className="size-4 accent-cedar" />
            <Car className="size-4 text-cedar" />
            <span className="flex-1">{t("bringToCar")}</span>
          </label>
          {form.curbside ? (
            <Field label={t("yourCar")}>
              <input value={form.car} onChange={(event) => onChange({ car: event.target.value })} maxLength={60} placeholder={t("yourCarPlaceholder")} className={fieldClass} />
            </Field>
          ) : null}
        </div>
      ) : null}
      {rules.instructions ? (
        <p className="flex items-start gap-2 rounded-2xl bg-cedar-soft p-3 text-sm text-cedar">
          <Info className="mt-0.5 size-4 shrink-0" />
          {rules.instructions}
        </p>
      ) : null}
      <div className="space-y-1.5 text-sm font-semibold">
        <span>{t("howToPay")}</span>
        <div className={cn("grid gap-2", whish ? "grid-cols-2" : "grid-cols-1")}>
          <PayOption active={form.payWith === "cash"} onClick={() => onChange({ payWith: "cash" })} icon={<Banknote className="size-4" />} label={t("cashAtCounter")} />
          {whish ? <PayOption active={form.payWith === "whish"} onClick={() => onChange({ payWith: "whish" })} icon={<Smartphone className="size-4" />} label={t("whish")} /> : null}
        </div>
      </div>
    </div>
  );
}

function PayOption({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("flex items-center justify-center gap-2 rounded-2xl border bg-white px-3 py-3 text-sm font-semibold", active ? "border-cedar ring-2 ring-cedar/20" : "border-sand")}
    >
      {icon}
      {label}
    </button>
  );
}

/** Sends a takeaway order; it lands on the owner's orders board and inbox as "Takeaway". */
export async function placeTakeaway(
  entity: PublicEntity,
  lines: OrderLineInput[],
  form: TakeawayForm,
  { fromLink = false, label }: { fromLink?: boolean; label: string },
): Promise<{ order: Order; whish?: WhishInstructions }> {
  const result = await api<{ order: Order; whish?: WhishInstructions }>(`/api/restaurants/${entity.slug}/pickup`, {
    method: "POST",
    body: { name: form.name, phone: form.phone, at: form.at || undefined, payWith: form.payWith, fromLink, lines, car: form.curbside ? form.car : undefined },
  });
  guestName.set(form.name);
  rememberOrder(entity, lines);
  wallet.add({
    slug: entity.slug,
    business: entity.name,
    kind: "pickup",
    code: result.order.pickup!.code,
    label: `${label} #${result.order.number}`,
    href: `/r/${entity.slug}/pickup?order=${result.order.id}`,
  });
  return result;
}
