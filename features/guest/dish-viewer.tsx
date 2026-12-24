"use client";

import { basePrice } from "@/lib/menu";
import { Box, ScanLine, X } from "lucide-react";
import { DishModel } from "@/components/model-viewer";
import { ModelCredit } from "@/components/dish-photo";
import { useLocale } from "@/components/locale-provider";
import { Money } from "@/components/ui";
import type { MenuItem } from "@/lib/types";
import { useDishView } from "./dish-view";
import { useGuest } from "./guest-context";
import { QuickAddButton } from "./quick-add";

/** Full-screen 3D view of one dish, with the AR "see it on your table" button. */
export function DishViewer({ item, onClose }: { item: MenuItem; onClose: () => void }) {
  const { t, pick } = useLocale();
  const { restaurant, slug, has, preview } = useGuest();
  useDishView(slug, item, has("ordering") && !preview);

  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-ink/50" role="dialog" aria-modal="true" aria-label={pick(item.name)}>
      <div className="flex h-full w-full max-w-md flex-col bg-gradient-to-b from-sand to-cream">
        <div className="flex items-center justify-between p-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold">
            <Box className="size-3.5" />
            {t("view3d")}
          </span>
          <button type="button" onClick={onClose} aria-label={t("close")} className="grid size-9 place-items-center rounded-full bg-white shadow-sm">
            <X className="size-5" />
          </button>
        </div>

        <DishModel
          src={item.model3d?.glb ?? ""}
          iosSrc={item.model3d?.usdz}
          poster={item.photo?.url}
          alt={pick(item.name)}
          ar
          className="block min-h-0 w-full flex-1"
        >
          <button
            slot="ar-button"
            type="button"
            className="absolute inset-x-0 bottom-4 mx-auto inline-flex w-fit items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lg"
          >
            <ScanLine className="size-4" />
            {t("viewOnTable")}
          </button>
        </DishModel>

        <div className="space-y-3 rounded-t-[2rem] bg-white p-5 shadow-[0_-8px_30px_rgba(0,0,0,0.06)]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold">{pick(item.name)}</h2>
              <p className="mt-1 text-sm text-muted">{pick(item.ingredients)}</p>
            </div>
            <Money value={basePrice(item)} rate={restaurant.lbpRate} className="items-end text-lg font-bold" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted">{t("arHint")}</p>
            <QuickAddButton item={item} />
          </div>
          <ModelCredit item={item} />
        </div>
      </div>
    </div>
  );
}
