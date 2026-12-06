"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { MenuItem } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";

export function MenuManager() {
  const { t, pick } = useLocale();
  const { data } = useDashboard();
  const { restaurant } = data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("menu")}</h1>
      {restaurant.categories.map((category) => (
        <section key={category.id}>
          <h2 className="mb-2 font-bold">{pick(category.name)}</h2>
          <Card className="divide-y divide-sand p-0">
            {restaurant.items
              .filter((item) => item.categoryId === category.id)
              .map((item) => (
                <MenuItemEditor key={item.id} item={item} />
              ))}
          </Card>
        </section>
      ))}
    </div>
  );
}

function MenuItemEditor({ item }: { item: MenuItem }) {
  const { t, pick } = useLocale();
  const { slug, refresh } = useDashboard();
  const [price, setPrice] = useState(item.price.toFixed(2));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const save = async (changes: { available?: boolean; price?: number }) => {
    setSaving(true);
    setMessage(null);
    try {
      await api(`/api/restaurants/${slug}/menu/items/${item.id}`, { method: "PATCH", body: changes });
      await refresh();
      setMessage(t("saved"));
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setSaving(false);
    }
  };

  const priceChanged = Number(price) !== item.price;

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="text-2xl">{item.emoji}</span>
      <div className="min-w-40 flex-1">
        <p className="font-medium">{pick(item.name)}</p>
        <p className="text-xs text-muted">{pick(item.description)}</p>
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-sand px-3 py-1.5" dir="ltr">
        <span className="text-muted">$</span>
        <input
          aria-label={t("price")}
          inputMode="decimal"
          value={price}
          onChange={(event) => setPrice(event.target.value.replace(/[^\d.]/g, ""))}
          className="w-16 bg-transparent text-sm font-semibold outline-none"
        />
      </div>
      {priceChanged ? (
        <Button className="px-3 py-1.5 text-xs" loading={saving} onClick={() => save({ price: Number(price) })}>
          {t("save")}
        </Button>
      ) : null}
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <button
          type="button"
          role="switch"
          aria-checked={item.available}
          disabled={saving}
          onClick={() => save({ available: !item.available })}
          className={cn(
            "relative h-6 w-11 rounded-full transition",
            item.available ? "bg-cedar" : "bg-sand",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 size-5 rounded-full bg-white shadow transition-all",
              item.available ? "start-[22px]" : "start-0.5",
            )}
          />
        </button>
        <span className={item.available ? "text-cedar" : "text-muted"}>
          {item.available ? t("available") : t("unavailable")}
        </span>
      </label>
      {message ? <span className="w-full text-xs text-muted">{message}</span> : null}
    </div>
  );
}
