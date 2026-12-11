"use client";

import { Minus, Plus } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DishPhoto } from "@/components/dish-photo";
import { Money, cn } from "@/components/ui";
import { basePrice } from "@/lib/menu";
import type { MenuItem } from "@/lib/types";
import { needsChoice } from "@/features/guest/item-choices";
import type { TakeawayCart } from "./takeaway-cart";

/**
 * A dish on the menu link or the pick-up page. Tapping it opens its options; "+" adds the default
 * straight away, or opens the options when the dish needs a choice (a size, a spice level).
 */
export function TakeawayDishRow({
  item,
  rate,
  cart,
  canOrder,
  onOpen,
}: {
  item: MenuItem;
  rate: number;
  cart: TakeawayCart;
  canOrder: boolean;
  onOpen: () => void;
}) {
  const { t, pick } = useLocale();
  const price = basePrice(item);
  const quantity = cart.countOf(item.id);
  const customisable = Boolean(item.modifierGroups?.length);
  return (
    <div className={cn("relative flex gap-3 rounded-3xl border bg-white p-2.5", quantity ? "border-cedar" : "border-sand")}>
      <button type="button" onClick={onOpen} className="absolute inset-0 rounded-3xl" aria-label={pick(item.name)} />
      <DishPhoto item={item} emojiClassName="text-3xl" className="size-20 shrink-0 rounded-2xl" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="font-semibold leading-snug">{pick(item.name)}</p>
        <p className="line-clamp-2 text-xs text-muted">{pick(item.description)}</p>
        {customisable ? <p className="mt-0.5 text-[11px] font-medium text-cedar">{t("customisable")}</p> : null}
        <div className="mt-auto flex items-end justify-between gap-2 pt-1">
          <span className="flex items-end gap-2">
            <Money value={price} rate={rate} className={cn("text-sm font-bold", price < item.price && "text-terracotta")} />
            {price < item.price ? (
              <span className="text-xs text-muted line-through" dir="ltr">
                ${item.price.toFixed(2)}
              </span>
            ) : null}
          </span>
          {canOrder ? (
            <span className="relative flex items-center gap-1" dir="ltr">
              {quantity ? (
                <>
                  <button type="button" aria-label={`- ${pick(item.name)}`} onClick={() => cart.removeOne(item.id)} className="grid size-10 place-items-center rounded-full border border-sand bg-white">
                    <Minus className="size-4" />
                  </button>
                  <span className="w-5 text-center text-sm font-bold">{quantity}</span>
                </>
              ) : null}
              <button
                type="button"
                aria-label={`${t("add")} ${pick(item.name)}`}
                onClick={() => (needsChoice(item) ? onOpen() : cart.addDefault(item))}
                className="grid size-10 place-items-center rounded-full bg-cedar text-white"
              >
                <Plus className="size-4" />
              </button>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/** The basket's lines with their options and notes, each with − / +. */
export function BasketLines({ cart, items }: { cart: TakeawayCart; items: MenuItem[] }) {
  const { pick } = useLocale();
  const byId = new Map(items.map((item) => [item.id, item]));
  return (
    <ul className="space-y-3">
      {cart.lines.map((line) => {
        const item = byId.get(line.itemId);
        if (!item) {
          return null;
        }
        const options = (item.modifierGroups ?? []).flatMap((group) => group.options).filter((option) => line.optionIds.includes(option.id));
        return (
          <li key={line.key} className="flex items-start gap-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{pick(item.name)}</p>
              {options.length ? <p className="truncate text-xs text-muted">{options.map((option) => pick(option.name)).join(" · ")}</p> : null}
              {line.note ? <p className="truncate text-xs italic text-muted">“{line.note}”</p> : null}
            </div>
            <span className="flex items-center gap-1" dir="ltr">
              <button type="button" aria-label={`- ${pick(item.name)}`} onClick={() => cart.change(line.key, -1)} className="grid size-9 place-items-center rounded-full border border-sand bg-white">
                <Minus className="size-3.5" />
              </button>
              <span className="w-5 text-center font-bold">{line.quantity}</span>
              <button type="button" aria-label={`+ ${pick(item.name)}`} onClick={() => cart.change(line.key, 1)} className="grid size-9 place-items-center rounded-full border border-sand bg-white">
                <Plus className="size-3.5" />
              </button>
            </span>
            <Money value={line.unitPrice * line.quantity} showLbp={false} className="w-16 items-end pt-2" />
          </li>
        );
      })}
    </ul>
  );
}
