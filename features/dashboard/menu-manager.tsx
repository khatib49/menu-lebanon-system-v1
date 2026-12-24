"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Box, Camera, Eye, Flame, FolderPlus, Heart, Loader2, Pencil, Plus, ScanLine, Trash2 } from "lucide-react";
import { DishPhoto } from "@/components/dish-photo";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api, upload } from "@/lib/api-client";
import { formatUsd } from "@/lib/format";
import { fill } from "@/lib/i18n";
import { basePrice } from "@/lib/menu";
import type { Allergen, LocalizedText, MenuCategory, MenuItem } from "@/lib/types";
import { allergenKeys, allergenLabel } from "@/features/guest/menu-extras";
import { useDashboard } from "./dashboard-shell";
import { MenuImportLink } from "./menu-import-link";
import { BilingualInput, Dialog, ErrorNote, Field, ImageField, inputClass, Switch } from "./form-kit";

const tagKeys = ["vegetarian", "spicy", "gluten-free", "nuts"] as const;

const blankText = (): LocalizedText => ({ ar: "", en: "" });

export function MenuManager() {
  const { t, pick } = useLocale();
  const { data, slug } = useDashboard();
  const { restaurant } = data;
  const [editingCategory, setEditingCategory] = useState<MenuCategory | "new" | null>(null);
  const [editingItem, setEditingItem] = useState<{ item?: MenuItem; categoryId: string } | null>(null);
  const has3d = restaurant.access.features.includes("menu_3d");
  const offers = restaurant.items.filter((item) => basePrice(item) < item.price).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{t("menuEditor")}</h1>
          <p className="text-sm text-muted">
            {fill(t("menuSummary"), { categories: restaurant.categories.length, items: restaurant.items.length, offers })}
          </p>
        </div>
        <a href={`/r/${slug}/t/1/menu`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-2xl border border-sand bg-white px-4 py-2.5 text-sm font-semibold">
          <Eye className="size-4" />
          {t("previewMenu")}
        </a>
        <Button variant="secondary" onClick={() => setEditingCategory("new")}>
          <FolderPlus className="size-4" />
          {t("addCategory")}
        </Button>
        <Button disabled={restaurant.categories.length === 0} onClick={() => setEditingItem({ categoryId: restaurant.categories[0]?.id ?? "" })}>
          <Plus className="size-4" />
          {t("addItem")}
        </Button>
      </div>

      <MenuImportLink />

      {has3d ? <ScanGuide /> : null}

      {restaurant.categories.length === 0 ? (
        <Card className="py-12 text-center text-muted">{t("addFirstCategory")}</Card>
      ) : null}

      {restaurant.categories.map((category, index) => {
        const items = restaurant.items.filter((item) => item.categoryId === category.id);
        const banner = category.banner ?? items.find((item) => item.photo)?.photo?.url;
        return (
          <section key={category.id} className="overflow-hidden rounded-3xl border border-sand bg-white shadow-sm">
            <div className="relative isolate flex min-h-28 items-end gap-3 bg-cedar p-4 text-white">
              {banner ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={banner} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
              ) : null}
              <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 to-black/10" />
              <div className="min-w-0 flex-1">
                <h2 className="text-xl font-bold">{pick(category.name)}</h2>
                {category.tagline && pick(category.tagline) ? <p className="text-sm text-white/85">{pick(category.tagline)}</p> : null}
                {!category.banner ? <p className="mt-1 text-xs text-white/70">{t("bannerHint")}</p> : null}
              </div>
              <div className="flex shrink-0 gap-1">
                <IconButton label={t("moveUp")} disabled={index === 0} onClick={() => moveCategory(slug, category.id, index - 1)}>
                  <ArrowUp className="size-4" />
                </IconButton>
                <IconButton label={t("moveDown")} disabled={index === restaurant.categories.length - 1} onClick={() => moveCategory(slug, category.id, index + 1)}>
                  <ArrowDown className="size-4" />
                </IconButton>
                <IconButton label={t("editCategory")} onClick={() => setEditingCategory(category)}>
                  <Pencil className="size-4" />
                </IconButton>
              </div>
            </div>
            <div className="divide-y divide-sand">
              {items.map((item) => (
                <MenuItemEditor key={item.id} item={item} onEdit={() => setEditingItem({ item, categoryId: item.categoryId })} has3d={has3d} />
              ))}
              <button
                type="button"
                onClick={() => setEditingItem({ categoryId: category.id })}
                className="flex w-full items-center justify-center gap-1.5 px-4 py-3 text-sm font-semibold text-cedar hover:bg-cedar-soft"
              >
                <Plus className="size-4" />
                {fill(t("addItemTo"), { category: pick(category.name) })}
              </button>
            </div>
          </section>
        );
      })}

      {editingCategory ? (
        <CategoryDialog category={editingCategory === "new" ? undefined : editingCategory} onClose={() => setEditingCategory(null)} />
      ) : null}
      {editingItem ? (
        <ItemDialog item={editingItem.item} categoryId={editingItem.categoryId} onClose={() => setEditingItem(null)} />
      ) : null}
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-full bg-white/20 text-white backdrop-blur hover:bg-white/30 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function moveCategory(slug: string, categoryId: string, position: number) {
  // The dashboard polls every few seconds, so the new order shows up without a manual refresh.
  void api(`/api/restaurants/${slug}/menu/categories/${categoryId}`, { method: "PATCH", body: { position } });
}

function CategoryDialog({ category, onClose }: { category?: MenuCategory; onClose: () => void }) {
  const { t } = useLocale();
  const { slug, refresh } = useDashboard();
  const [name, setName] = useState<LocalizedText>(category?.name ?? blankText());
  const [tagline, setTagline] = useState<LocalizedText>(category?.tagline ?? blankText());
  const [banner, setBanner] = useState<string | undefined>(category?.banner);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  const body = { name, tagline, banner: banner ?? null };
  return (
    <Dialog
      title={category ? t("editCategory") : t("addCategory")}
      onClose={onClose}
      footer={
        <>
          {category ? (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("confirmDeleteCategory"))) {
                  void run(() => api(`/api/restaurants/${slug}/menu/categories/${category.id}`, { method: "DELETE" }));
                }
              }}
            >
              <Trash2 className="size-4" />
              {t("delete")}
            </Button>
          ) : null}
          <span className="flex-1" />
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            loading={busy}
            onClick={() =>
              run(() =>
                category
                  ? api(`/api/restaurants/${slug}/menu/categories/${category.id}`, { method: "PATCH", body })
                  : api(`/api/restaurants/${slug}/menu/categories`, { method: "POST", body }),
              )
            }
          >
            {t("save")}
          </Button>
        </>
      }
    >
      <BilingualInput label={t("categoryName")} value={name} onChange={setName} maxLength={40} />
      <BilingualInput label={t("bannerLine")} value={tagline} onChange={setTagline} maxLength={80} />
      <ImageField slug={slug} label={t("bannerPhoto")} value={banner} onChange={setBanner} aspect="aspect-[5/2]" />
      <p className="text-xs text-muted">{t("bannerHint")}</p>
      <ErrorNote message={error} />
    </Dialog>
  );
}

function ItemDialog({ item, categoryId, onClose }: { item?: MenuItem; categoryId: string; onClose: () => void }) {
  const { t, pick } = useLocale();
  const { slug, refresh, data } = useDashboard();
  const [draft, setDraft] = useState(() => ({
    categoryId: item?.categoryId ?? categoryId,
    name: item?.name ?? blankText(),
    description: item?.description ?? blankText(),
    ingredients: item?.ingredients ?? blankText(),
    price: item ? String(item.price) : "",
    onOffer: item?.offerPrice !== undefined,
    offerPrice: item?.offerPrice !== undefined ? String(item.offerPrice) : "",
    emoji: item?.emoji ?? "🍽️",
    available: item?.available ?? true,
    popular: item?.popular ?? false,
    tags: item?.tags ?? [],
    photo: item?.photo?.url,
    cutout: item?.cutout,
    photoB: item?.photoB?.url,
    allergens: item?.allergens ?? ([] as Allergen[]),
    story: item?.story ?? blankText(),
    videoUrl: item?.videoUrl ?? "",
    prepMinutes: item?.prepMinutes ? String(item.prepMinutes) : "",
    barcode: item?.barcode ?? "",
    comboItemIds: item?.comboItemIds ?? ([] as string[]),
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) => setDraft((current) => ({ ...current, [key]: value }));

  const price = Number(draft.price);
  const offer = Number(draft.offerPrice);
  const percent = draft.onOffer && price > 0 && offer > 0 && offer < price ? Math.round((1 - offer / price) * 100) : null;

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await refresh();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  const body = {
    categoryId: draft.categoryId,
    name: draft.name,
    description: draft.description,
    ingredients: draft.ingredients,
    price: draft.price,
    offerPrice: draft.onOffer ? draft.offerPrice : null,
    emoji: draft.emoji,
    available: draft.available,
    popular: draft.popular,
    tags: draft.tags,
    photo: draft.photo ?? null,
    cutout: draft.cutout ?? null,
    photoB: draft.photoB ?? null,
    // Untouched and never set: left as "not filled in", which guests see differently from "none".
    allergens: draft.allergens.length || item?.allergens ? draft.allergens : undefined,
    story: draft.story,
    videoUrl: draft.videoUrl.trim() || null,
    prepMinutes: draft.prepMinutes || null,
    barcode: draft.barcode.trim() || null,
    comboItemIds: draft.comboItemIds,
  };

  return (
    <Dialog
      title={item ? pick(item.name) : t("addItem")}
      onClose={onClose}
      footer={
        <>
          {item ? (
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("confirmDeleteItem"))) {
                  void run(() => api(`/api/restaurants/${slug}/menu/items/${item.id}`, { method: "DELETE" }));
                }
              }}
            >
              <Trash2 className="size-4" />
              {t("delete")}
            </Button>
          ) : null}
          <span className="flex-1" />
          <Button variant="secondary" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            loading={busy}
            onClick={() =>
              run(() =>
                item
                  ? api(`/api/restaurants/${slug}/menu/items/${item.id}`, { method: "PATCH", body })
                  : api(`/api/restaurants/${slug}/menu/items`, { method: "POST", body }),
              )
            }
          >
            {t("save")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
        <div className="space-y-4">
          <BilingualInput label={t("itemName")} value={draft.name} onChange={(value) => set("name", value)} maxLength={60} />
          <BilingualInput label={t("description")} value={draft.description} onChange={(value) => set("description", value)} multiline maxLength={200} />
        </div>
        <ImageField slug={slug} label={t("photo")} value={draft.photo} onChange={(value) => set("photo", value)} aspect="aspect-square" />
      </div>
      <BilingualInput label={t("ingredientsLabel")} value={draft.ingredients} onChange={(value) => set("ingredients", value)} multiline maxLength={300} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t("category")}>
          <select value={draft.categoryId} onChange={(event) => set("categoryId", event.target.value)} className={inputClass}>
            {data.restaurant.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {pick(category.name)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${t("price")} (USD)`}>
          <input inputMode="decimal" dir="ltr" value={draft.price} onChange={(event) => set("price", event.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
        </Field>
        <Field label={t("emojiLabel")} hint={t("emojiHint")}>
          <input value={draft.emoji} maxLength={4} onChange={(event) => set("emoji", event.target.value)} className={inputClass} />
        </Field>
      </div>

      <div className="space-y-3 rounded-2xl border border-gold/40 bg-gold/10 p-4">
        <Switch checked={draft.onOffer} onChange={(value) => set("onOffer", value)} label={t("hotOffer")} />
        {draft.onOffer ? (
          <div className="flex flex-wrap items-end gap-3">
            <Field label={`${t("offerPrice")} (USD)`} className="w-40">
              <input inputMode="decimal" dir="ltr" value={draft.offerPrice} onChange={(event) => set("offerPrice", event.target.value.replace(/[^\d.]/g, ""))} className={inputClass} />
            </Field>
            {percent !== null ? (
              <span className="mb-2 rounded-full bg-gold px-3 py-1 text-sm font-bold text-ink" dir="ltr">
                −{percent}%
              </span>
            ) : null}
          </div>
        ) : null}
        <p className="text-xs text-muted">{t("hotOfferHint")}</p>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <Switch checked={draft.available} onChange={(value) => set("available", value)} label={t("available")} />
        <Switch checked={draft.popular} onChange={(value) => set("popular", value)} label={t("mostLoved")} />
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Tags</legend>
        {tagKeys.map((tag) => {
          const on = draft.tags.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              aria-pressed={on}
              onClick={() => set("tags", on ? draft.tags.filter((candidate) => candidate !== tag) : [...draft.tags, tag])}
              className={cn("rounded-full border px-3 py-1 text-xs font-medium", on ? "border-cedar bg-cedar-soft text-cedar" : "border-sand bg-white")}
            >
              {t(tag)}
            </button>
          );
        })}
      </fieldset>

      <fieldset className="space-y-1.5 text-sm font-medium">
        <legend className="mb-1.5">{t("allergensLabel")}</legend>
        <div className="flex flex-wrap gap-2">
          {allergenKeys.map((allergen) => {
            const on = draft.allergens.includes(allergen);
            return (
              <button
                key={allergen}
                type="button"
                aria-pressed={on}
                onClick={() => set("allergens", on ? draft.allergens.filter((other) => other !== allergen) : [...draft.allergens, allergen])}
                className={cn("rounded-full border px-3 py-1 text-xs font-medium", on ? "border-terracotta bg-terracotta-soft text-terracotta" : "border-sand bg-white")}
              >
                {t(allergenLabel[allergen])}
              </button>
            );
          })}
        </div>
      </fieldset>

      <details className="rounded-2xl border border-sand bg-white px-4 py-3" open={Boolean(item?.story || item?.videoUrl || item?.barcode || item?.comboItemIds?.length || item?.photoB || item?.cutout)}>
        <summary className="cursor-pointer text-sm font-semibold">{t("moreDetails")}</summary>
        <div className="space-y-4 pt-4">
          <BilingualInput label={t("chefStory")} value={draft.story} onChange={(value) => set("story", value)} multiline maxLength={600} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={t("dishVideo")} hint={t("videoHint")}>
              <input value={draft.videoUrl} onChange={(event) => set("videoUrl", event.target.value)} placeholder="https://…" dir="ltr" className={inputClass} />
            </Field>
            <Field label={t("prepTime")} hint={t("prepTimeHint")}>
              <input inputMode="numeric" value={draft.prepMinutes} onChange={(event) => set("prepMinutes", event.target.value.replace(/\D/g, ""))} dir="ltr" className={inputClass} />
            </Field>
            <Field label={t("barcodeLabel")} hint={t("barcodeHint")}>
              <input inputMode="numeric" value={draft.barcode} onChange={(event) => set("barcode", event.target.value.replace(/\D/g, ""))} dir="ltr" className={inputClass} />
            </Field>
          </div>
          <fieldset className="space-y-1.5 text-sm font-medium">
            <legend className="mb-1.5">{t("comboLabel")}</legend>
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {data.restaurant.items
                .filter((other) => other.id !== item?.id && !other.comboItemIds?.length)
                .map((other) => {
                  const on = draft.comboItemIds.includes(other.id);
                  return (
                    <button
                      key={other.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set("comboItemIds", on ? draft.comboItemIds.filter((id) => id !== other.id) : [...draft.comboItemIds, other.id])}
                      className={cn("rounded-full border px-3 py-1 text-xs", on ? "border-cedar bg-cedar-soft text-cedar" : "border-sand bg-white")}
                    >
                      {pick(other.name)}
                    </button>
                  );
                })}
            </div>
            <span className="block text-xs font-normal text-muted">{t("comboHint")}</span>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-[12rem_1fr] sm:items-center">
            <ImageField slug={slug} label={t("photoBLabel")} value={draft.photoB} onChange={(value) => set("photoB", value)} aspect="aspect-square" />
            <p className="text-xs text-muted">{t("photoBHint")}</p>
            <ImageField slug={slug} label={t("cutoutPhoto")} value={draft.cutout} onChange={(value) => set("cutout", value)} aspect="aspect-square" contain />
            <p className="text-xs text-muted">{t("cutoutHint")}</p>
          </div>
        </div>
      </details>
      <ErrorNote message={error} />
    </Dialog>
  );
}

function MenuItemEditor({ item, onEdit, has3d }: { item: MenuItem; onEdit: () => void; has3d: boolean }) {
  const { t, pick } = useLocale();
  const { slug, refresh } = useDashboard();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const onOffer = basePrice(item) < item.price;

  const toggleAvailable = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await api(`/api/restaurants/${slug}/menu/items/${item.id}`, { method: "PATCH", body: { available: !item.available } });
      await refresh();
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setSaving(false);
    }
  };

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
      <button type="button" onClick={onEdit} className="min-w-40 flex-1 text-start">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{pick(item.name)}</span>
          {onOffer ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-gold/20 px-2 py-0.5 text-[11px] font-bold text-ink">
              <Flame className="size-3" />
              {t("hotOffer")}
            </span>
          ) : null}
          {item.popular ? <Heart className="size-3.5 fill-terracotta text-terracotta" aria-label={t("mostLoved")} /> : null}
        </span>
        <span className="line-clamp-1 text-xs text-muted">{pick(item.description)}</span>
      </button>
      <span className="text-sm font-semibold tabular-nums" dir="ltr">
        {onOffer ? (
          <>
            <span className="text-terracotta">{formatUsd(basePrice(item))}</span> <s className="text-xs text-muted">{formatUsd(item.price)}</s>
          </>
        ) : (
          formatUsd(item.price)
        )}
      </span>
      <Switch checked={item.available} onChange={() => void toggleAvailable()} disabled={saving} label={item.available ? t("available") : t("unavailable")} />
      <Button variant="secondary" className="px-3 py-1.5 text-xs" onClick={onEdit}>
        <Pencil className="size-3.5" />
        {t("edit")}
      </Button>
      {has3d ? <ModelControls item={item} onChange={refresh} onError={setMessage} /> : null}
      {message ? <span className="w-full text-xs text-terracotta">{message}</span> : null}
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
