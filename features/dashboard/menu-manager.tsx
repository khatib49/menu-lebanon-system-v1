"use client";

import { useRef, useState } from "react";
import { Box, Camera, Loader2, ScanLine, Trash2 } from "lucide-react";
import { DishPhoto } from "@/components/dish-photo";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api, upload } from "@/lib/api-client";
import type { MenuItem } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";

export function MenuManager() {
  const { t, pick } = useLocale();
  const { data } = useDashboard();
  const { restaurant } = data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t("menu")}</h1>
      <ScanGuide />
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
      <MediaUpload item={item} kind="photo" accept="image/jpeg,image/png,image/webp" onDone={refresh} onError={setMessage}>
        {(busy) => (
          <span className="relative block size-16 overflow-hidden rounded-xl">
            <DishPhoto item={item} emojiClassName="text-3xl" className="size-16 rounded-xl" />
            <span className="absolute inset-x-0 bottom-0 grid place-items-center bg-ink/55 py-0.5 text-white">
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}
            </span>
          </span>
        )}
      </MediaUpload>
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
      <ModelControls item={item} onChange={refresh} onError={setMessage} />
      {message ? <span className="w-full text-xs text-muted">{message}</span> : null}
    </div>
  );
}

type MediaKind = "photo" | "glb" | "usdz";

/** Wraps any content in a file picker that uploads to the dish. */
function MediaUpload({
  item,
  kind,
  accept,
  onDone,
  onError,
  children,
}: {
  item: MenuItem;
  kind: MediaKind;
  accept: string;
  onDone: () => Promise<void>;
  onError: (message: string | null) => void;
  children: (busy: boolean) => React.ReactNode;
}) {
  const { t, pick } = useLocale();
  const { slug } = useDashboard();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const send = async (file: File) => {
    setBusy(true);
    onError(null);
    try {
      const form = new FormData();
      form.set("kind", kind);
      form.set("file", file);
      await upload(`/api/restaurants/${slug}/menu/items/${item.id}/media`, form);
      await onDone();
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
      if (input.current) {
        input.current.value = "";
      }
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        aria-label={`${kind === "photo" ? t("uploadPhoto") : kind === "glb" ? t("uploadModel") : t("uploadUsdz")}: ${pick(item.name)}`}
        className="shrink-0"
      >
        {children(busy)}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void send(file);
          }
        }}
      />
    </>
  );
}

function ModelControls({
  item,
  onChange,
  onError,
}: {
  item: MenuItem;
  onChange: () => Promise<void>;
  onError: (message: string | null) => void;
}) {
  const { t } = useLocale();
  const { slug } = useDashboard();
  const chip = "inline-flex items-center gap-1.5 rounded-xl border border-sand px-3 py-1.5 text-xs font-medium hover:bg-sand/50";

  const remove = async () => {
    try {
      await api(`/api/restaurants/${slug}/menu/items/${item.id}/media?kind=glb`, { method: "DELETE" });
      await onChange();
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : t("somethingWrong"));
    }
  };

  return (
    <div className="flex w-full flex-wrap items-center gap-2 ps-[4.75rem]">
      <span className={cn("inline-flex items-center gap-1 text-xs", item.model3d ? "font-semibold text-cedar" : "text-muted")}>
        <Box className="size-3.5" />
        {item.model3d ? t("model3d") : t("noModel")}
      </span>
      <MediaUpload item={item} kind="glb" accept=".glb,model/gltf-binary" onDone={onChange} onError={onError}>
        {(busy) => (
          <span className={chip}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <ScanLine className="size-3.5" />}
            {t("uploadModel")}
          </span>
        )}
      </MediaUpload>
      {item.model3d ? (
        <>
          <MediaUpload item={item} kind="usdz" accept=".usdz,model/vnd.usdz+zip" onDone={onChange} onError={onError}>
            {(busy) => (
              <span className={chip}>
                {busy ? <Loader2 className="size-3.5 animate-spin" /> : null}
                {t("uploadUsdz")}
                {item.model3d?.usdz ? " ✓" : ""}
              </span>
            )}
          </MediaUpload>
          <button type="button" onClick={remove} className={cn(chip, "text-terracotta")}>
            <Trash2 className="size-3.5" />
            {t("remove")}
          </button>
        </>
      ) : null}
    </div>
  );
}

function ScanGuide() {
  const { t } = useLocale();
  return (
    <details className="rounded-3xl border border-sand bg-white p-5">
      <summary className="flex cursor-pointer items-center gap-2 font-semibold">
        <ScanLine className="size-5 text-cedar" />
        {t("scanGuideTitle")}
      </summary>
      <ol className="mt-3 list-decimal space-y-1.5 ps-5 text-sm text-muted">
        <li>{t("scanGuide1")}</li>
        <li>{t("scanGuide2")}</li>
        <li>{t("scanGuide3")}</li>
        <li>{t("scanGuide4")}</li>
      </ol>
    </details>
  );
}
