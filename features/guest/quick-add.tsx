"use client";

import { Minus, Plus } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/components/ui";
import { defaultOptionIds, unitPriceFor } from "@/lib/menu";
import type { MenuItem } from "@/lib/types";
import { useGuest } from "./guest-context";

/**
 * One tap adds one portion to the cart with the default options; once the item
 * is in the cart it turns into a − / count / + stepper.
 */
export function QuickAddButton({ item, className }: { item: MenuItem; className?: string }) {
  const { t, pick } = useLocale();
  const { cart, addToCart, changeQuantity, has } = useGuest();
  const linesForItem = cart.filter((line) => line.itemId === item.id);
  const count = linesForItem.reduce((sum, line) => sum + line.quantity, 0);

  const addOne = () => {
    const optionIds = defaultOptionIds(item);
    addToCart({ itemId: item.id, quantity: 1, optionIds, unitPrice: unitPriceFor(item, optionIds) });
  };

  const removeOne = () => {
    const lastLine = linesForItem[linesForItem.length - 1];
    if (lastLine) {
      changeQuantity(lastLine.key, -1);
    }
  };

  if (!has("ordering")) {
    return null;
  }

  if (!item.available) {
    return <span className="text-xs font-medium text-terracotta">{t("unavailable")}</span>;
  }

  return (
    <span className={cn("inline-flex", className)}>
      <span
        className={cn("inline-flex items-center gap-1 rounded-full transition", count > 0 && "bg-cedar-soft p-0.5")}
        dir="ltr"
      >
        {count > 0 ? (
          <>
            <button
              type="button"
              onClick={removeOne}
              aria-label={`− ${pick(item.name)}`}
              className="grid size-8 place-items-center rounded-full bg-white text-cedar shadow-sm"
            >
              <Minus className="size-4" />
            </button>
            <span className="min-w-5 text-center text-sm font-bold text-cedar tabular-nums" aria-live="polite">
              {count}
            </span>
          </>
        ) : null}
        <button
          type="button"
          onClick={addOne}
          aria-label={`${t("add")} ${pick(item.name)}`}
          className="grid size-8 place-items-center rounded-full bg-cedar text-white shadow-sm transition active:scale-90"
        >
          <Plus className="size-4" />
        </button>
      </span>
    </span>
  );
}
