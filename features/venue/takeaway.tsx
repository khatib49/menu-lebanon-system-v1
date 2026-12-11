"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Banknote, Smartphone } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { OrderLineInput } from "@/lib/store";
import type { Order, PublicEntity, WhishInstructions } from "@/lib/types";
import { guestName, wallet } from "@/features/guest/device";
import { Field, fieldClass } from "./venue-shell";

export type PayWith = "cash" | "whish";

export type TakeawayForm = {
  name: string;
  phone: string;
  /** "" = as soon as possible, otherwise an ISO time. */
  at: string;
  payWith: PayWith;
};

/** Pick-up times every 15 minutes over the next 3 hours, starting 20 minutes from now. */
export function pickupSlots(now = new Date()): Date[] {
  const first = new Date(now.getTime() + 20 * 60 * 1000);
  first.setMinutes(Math.ceil(first.getMinutes() / 15) * 15, 0, 0);
  return Array.from({ length: 12 }, (_, index) => new Date(first.getTime() + index * 15 * 60 * 1000));
}

export function useTakeawayForm(): [TakeawayForm, (patch: Partial<TakeawayForm>) => void] {
  const [form, setForm] = useState<TakeawayForm>(() => ({ name: guestName.get(), phone: "", at: "", payWith: "cash" }));
  return [form, (patch) => setForm((current) => ({ ...current, ...patch }))];
}

export const takeawayReady = (form: TakeawayForm): boolean => form.name.trim().length >= 2 && form.phone.trim().length >= 6;

/** Name, phone, pick-up time and how to pay (cash at the counter, or Whish when the business set its number). */
export function TakeawayFields({ entity, form, onChange }: { entity: PublicEntity; form: TakeawayForm; onChange: (patch: Partial<TakeawayForm>) => void }) {
  const { t, locale } = useLocale();
  const slots = useMemo(() => pickupSlots(), []);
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
          <option value="">{t("asap")}</option>
          {slots.map((slot) => (
            <option key={slot.toISOString()} value={slot.toISOString()}>
              {time(slot)}
            </option>
          ))}
        </select>
      </Field>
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
    body: { name: form.name, phone: form.phone, at: form.at || undefined, payWith: form.payWith, fromLink, lines },
  });
  guestName.set(form.name);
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
