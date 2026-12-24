"use client";

import { useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DishPhoto } from "@/components/dish-photo";
import { Button, Money, cn } from "@/components/ui";
import { basePrice } from "@/lib/menu";
import type { MenuItem } from "@/lib/types";
import { useDishView } from "./dish-view";
import { Sheet } from "./menu-extras";

/** A dish as the guest chose it: options, kitchen note and quantity. */
export type ChosenLine = {
  itemId: string;
  quantity: number;
  optionIds: string[];
  note?: string;
  unitPrice: number;
};

/** True when the guest must pick something (a size, a spice level) before the dish can be added. */
export const needsChoice = (item: MenuItem): boolean => (item.modifierGroups ?? []).some((group) => group.required);

export function QuantityStepper({ value, onChange, min = 1 }: { value: number; onChange: (value: number) => void; min?: number }) {
  return (
    <div className="inline-flex items-center gap-3 rounded-full border border-sand bg-white p-1" dir="ltr">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} className="grid size-9 place-items-center rounded-full hover:bg-sand" aria-label="-">
        <Minus className="size-4" />
      </button>
      <span className="w-5 text-center font-semibold tabular-nums">{value}</span>
      <button type="button" onClick={() => onChange(value + 1)} className="grid size-9 place-items-center rounded-full hover:bg-sand" aria-label="+">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/**
 * The options, kitchen note, quantity and "Add" button of a dish. The one place guests customise a dish,
 * whether they order at the table, from the menu link or for pick-up.
 */
export function ItemChoices({ item, rate, onAdd }: { item: MenuItem; rate?: number; onAdd: (line: ChosenLine) => void }) {
  const { t, pick } = useLocale();
  const groups = item.modifierGroups ?? [];
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<string[]>(() =>
    groups.filter((group) => group.required && !group.multiple).map((group) => group.options[0].id),
  );

  const toggleOption = (groupId: string, optionId: string) => {
    const group = groups.find((candidate) => candidate.id === groupId)!;
    setSelected((current) => {
      if (group.multiple) {
        return current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId];
      }
      const groupOptionIds = group.options.map((option) => option.id);
      return [...current.filter((id) => !groupOptionIds.includes(id)), optionId];
    });
  };

  const unitPrice =
    basePrice(item) +
    groups
      .flatMap((group) => group.options)
      .filter((option) => selected.includes(option.id))
      .reduce((sum, option) => sum + option.priceDelta, 0);

  const missingRequired = groups.some((group) => group.required && !group.options.some((option) => selected.includes(option.id)));

  return (
    <>
      {groups.map((group) => (
        <fieldset key={group.id} className="mt-5">
          <legend className="mb-2 flex w-full items-center justify-between text-sm font-semibold">
            {pick(group.name)}
            <span className="text-xs font-normal text-muted">{group.required ? t("required") : t("optional")}</span>
          </legend>
          <div className="space-y-2">
            {group.options.map((option) => (
              <label
                key={option.id}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border bg-white px-4 py-3",
                  selected.includes(option.id) ? "border-cedar" : "border-sand",
                )}
              >
                <input
                  type={group.multiple ? "checkbox" : "radio"}
                  name={`${item.id}-${group.id}`}
                  checked={selected.includes(option.id)}
                  onChange={() => toggleOption(group.id, option.id)}
                  className="size-4 accent-cedar"
                />
                <span className="flex-1 text-sm">{pick(option.name)}</span>
                {option.priceDelta > 0 ? (
                  <span className="text-xs text-muted" dir="ltr">
                    +${option.priceDelta.toFixed(2)}
                  </span>
                ) : null}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <label className="mt-5 block text-sm font-semibold">
        {t("note")}
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("notePlaceholder")}
          maxLength={200}
          className="mt-2 w-full rounded-2xl border border-sand bg-white px-4 py-3 text-sm font-normal outline-none focus:border-cedar"
        />
      </label>

      <div className="sticky bottom-0 -mx-5 mt-6 flex items-center gap-3 bg-cream px-5 pb-1 pt-3">
        <QuantityStepper value={quantity} onChange={setQuantity} />
        <Button
          className="flex-1"
          disabled={missingRequired}
          onClick={() => onAdd({ itemId: item.id, quantity, optionIds: selected, note: note.trim() || undefined, unitPrice })}
        >
          {t("addToOrder")}
          <Money value={unitPrice * quantity} showLbp={false} rate={rate} />
        </Button>
      </div>
    </>
  );
}

/** A dish opened from the menu link or the pick-up page: photo, details and the same choices as at the table. */
export function DishSheet({ slug, item, rate, onClose, onAdd }: { slug: string; item: MenuItem; rate: number; onClose: () => void; onAdd: (line: ChosenLine) => void }) {
  const { t, pick } = useLocale();
  useDishView(slug, item, true);
  const price = basePrice(item);
  return (
    <Sheet onClose={onClose} label={pick(item.name)}>
      {item.photo ? (
        <div className="-mx-5 -mt-5 mb-4">
          <DishPhoto item={item} eager className="block aspect-[4/3] w-full rounded-t-[2rem]" />
        </div>
      ) : null}
      <div className="flex items-start gap-4">
        <div className="flex-1">
          <h3 className="font-display text-xl font-bold">{pick(item.name)}</h3>
          <Money value={price} rate={rate} className={cn("mt-1 text-base font-bold", price < item.price && "text-terracotta")} />
          <p className="mt-1 text-sm text-muted">{pick(item.description)}</p>
          {item.tags?.length ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.tags.map((tag) => (
                <span key={tag} className="rounded-full bg-cedar-soft px-2 py-0.5 text-[11px] text-cedar">
                  {t(tag)}
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" onClick={onClose} aria-label={t("close")} className="grid size-10 place-items-center rounded-full hover:bg-sand">
          <X className="size-5" />
        </button>
      </div>
      <ItemChoices
        item={item}
        rate={rate}
        onAdd={(line) => {
          onAdd(line);
          onClose();
        }}
      />
    </Sheet>
  );
}
