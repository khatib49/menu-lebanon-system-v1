"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Box, CheckCircle2, List, Minus, Plus, Search, ShoppingBag, Sparkles, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DishPhoto, PhotoCredit } from "@/components/dish-photo";
import { DishModel } from "@/components/model-viewer";
import { Button, Money, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { GuestAssistantReply } from "@/lib/assistant";
import type { BillView, MenuItem } from "@/lib/types";
import { GuestAssistant, SuggestedItems } from "./guest-assistant";
import { useGuest } from "./guest-context";
import { DishViewer } from "./dish-viewer";
import { GuestHeader } from "./guest-shell";
import { QuickAddButton } from "./quick-add";
import { RewardsOfferPopup } from "./rewards";
import { CallWaiterButton } from "./service";

export function MenuScreen() {
  const { t, pick } = useLocale();
  const { restaurant, basePath, cart } = useGuest();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState(restaurant.categories[0]?.id);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [viewerItem, setViewerItem] = useState<MenuItem | null>(null);
  const [viewMode, setView] = useState<"list" | "3d">("list");
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const normalizedQuery = query.trim().toLowerCase();
  const sections = useMemo(
    () =>
      restaurant.categories
        .map((category) => ({
          category,
          items: restaurant.items.filter(
            (item) =>
              item.categoryId === category.id &&
              (!normalizedQuery ||
                item.name.ar.includes(normalizedQuery) ||
                item.name.en.toLowerCase().includes(normalizedQuery)),
          ),
        }))
        .filter((section) => section.items.length > 0),
    [restaurant, normalizedQuery],
  );

  // The 3D menu only lists dishes with a real 3D scan.
  const has3d = restaurant.items.some((item) => item.model3d);
  const view = has3d ? viewMode : "list";
  const visibleSections = view === "3d" ? sections.map((section) => ({ ...section, items: section.items.filter((item) => item.model3d) })).filter((section) => section.items.length > 0) : sections;

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  const scrollTo = (categoryId: string) => {
    setActiveCategory(categoryId);
    sectionRefs.current[categoryId]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <main className="flex flex-1 flex-col pb-28">
      <GuestHeader title={pick(restaurant.name)} backHref={basePath} action={<CallWaiterButton />} />
      <RewardsOfferPopup />

      <div className="sticky top-[61px] z-10 space-y-3 bg-cream/95 px-4 pb-3 pt-3 backdrop-blur">
        <div className="flex gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-sand bg-white px-3 py-2.5">
            <Search className="size-4 text-muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchMenu")}
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          {has3d ? (
          <div className="flex shrink-0 rounded-2xl border border-sand bg-white p-1" role="group">
            {(
              [
                ["list", List, t("listView")],
                ["3d", Box, t("menu3d")],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => setView(mode)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition",
                  view === mode ? "bg-ink text-white" : "text-muted",
                )}
              >
                <Icon className="size-4" />
                <span className={mode === "list" ? "sr-only" : undefined}>{mode === "3d" ? "3D" : label}</span>
              </button>
            ))}
          </div>
          ) : null}
        </div>
        <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]">
          {restaurant.categories.map((category) => (
            <button
              key={category.id}
              type="button"
              onClick={() => scrollTo(category.id)}
              className={cn(
                "shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition",
                activeCategory === category.id ? "bg-ink text-white" : "bg-white text-ink",
              )}
            >
              {pick(category.name)}
            </button>
          ))}
        </nav>
      </div>

      <div className="space-y-8 px-4 pt-2">
        {visibleSections.length === 0 ? <p className="py-16 text-center text-muted">{t("noResults")}</p> : null}
        {visibleSections.map(({ category, items }) => (
          <section
            key={category.id}
            ref={(element) => {
              sectionRefs.current[category.id] = element;
            }}
            className="scroll-mt-40"
          >
            <h2 className="mb-3 text-lg font-bold">{pick(category.name)}</h2>
            {view === "list" ? (
              <div className="space-y-3">
                {items.map((item) => (
                  <MenuItemRow
                    key={item.id}
                    item={item}
                    onSelect={() => setSelectedItem(item)}
                    onView3d={() => setViewerItem(item)}
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {items.map((item) => (
                  <Dish3dCard key={item.id} item={item} onOpen={() => setViewerItem(item)} />
                ))}
              </div>
            )}
          </section>
        ))}
      </div>

      {cartCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md p-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center gap-3 rounded-2xl bg-cedar px-5 py-4 text-white shadow-lg"
          >
            <span className="grid size-7 place-items-center rounded-full bg-white/20 text-sm font-bold">
              {cartCount}
            </span>
            <span className="flex-1 text-start font-semibold">{t("viewOrder")}</span>
            <Money value={cartTotal} className="font-bold" showLbp={false} />
          </button>
        </div>
      ) : null}

      {selectedItem ? (
        <ItemSheet
          item={selectedItem}
          onClose={() => setSelectedItem(null)}
          onView3d={() => {
            setViewerItem(selectedItem);
            setSelectedItem(null);
          }}
        />
      ) : null}
      <GuestAssistant raised={cartCount > 0} />
      {cartOpen ? <CartSheet onClose={() => setCartOpen(false)} /> : null}
      {viewerItem ? <DishViewer item={viewerItem} onClose={() => setViewerItem(null)} /> : null}
    </main>
  );
}

function MenuItemRow({ item, onSelect, onView3d }: { item: MenuItem; onSelect: () => void; onView3d: () => void }) {
  const { t, pick } = useLocale();
  const { restaurant } = useGuest();
  return (
    <div
      className={cn(
        "relative flex w-full items-start gap-3 rounded-3xl border border-sand bg-white p-3 shadow-sm transition hover:shadow-md",
        !item.available && "opacity-55",
      )}
    >
      <span className="relative shrink-0">
        <button
          type="button"
          onClick={onSelect}
          disabled={!item.available}
          aria-label={pick(item.name)}
          className="block overflow-hidden rounded-2xl"
        >
          <DishPhoto item={item} className="block size-24 rounded-2xl" />
        </button>
        {item.model3d ? (
          <button
            type="button"
            onClick={onView3d}
            aria-label={`${t("view3d")}: ${pick(item.name)}`}
            className="absolute inset-x-0 -bottom-1.5 mx-auto inline-flex w-fit items-center gap-0.5 rounded-full bg-ink px-2 py-0.5 text-[10px] font-bold text-white shadow"
          >
            <Box className="size-3" />
            3D
          </button>
        ) : null}
      </span>
      <button
        type="button"
        onClick={onSelect}
        disabled={!item.available}
        className="flex min-w-0 flex-1 flex-col gap-1 pb-9 text-start"
      >
        <span className="flex items-center gap-2">
          <span className="font-semibold">{pick(item.name)}</span>
          {item.popular ? (
            <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-semibold text-[#8a6417]">
              {t("popular")}
            </span>
          ) : null}
        </span>
        <span className="line-clamp-2 text-xs text-muted">{pick(item.description)}</span>
      </button>
      <Money
        value={item.price}
        rate={restaurant.lbpRate}
        className="pointer-events-none absolute bottom-3 start-[7.75rem] text-sm font-bold"
      />
      <QuickAddButton item={item} className="absolute bottom-3 end-3" />
    </div>
  );
}

function Dish3dCard({ item, onOpen }: { item: MenuItem; onOpen: () => void }) {
  const { pick } = useLocale();
  return (
    <div className={cn("overflow-hidden rounded-3xl border border-sand bg-white shadow-sm", !item.available && "opacity-55")}>
      <button type="button" onClick={onOpen} aria-label={pick(item.name)} className="block w-full bg-gradient-to-b from-sand/70 to-white">
        {item.model3d ? (
          <DishModel src={item.model3d.glb} poster={item.photo?.url} alt={pick(item.name)} lazy className="pointer-events-none block aspect-square w-full" />
        ) : null}
      </button>
      <div className="space-y-2 p-3">
        <p className="truncate text-sm font-semibold">{pick(item.name)}</p>
        <div className="flex items-center justify-between">
          <Money value={item.price} showLbp={false} className="text-sm font-bold" />
          <QuickAddButton item={item} />
        </div>
      </div>
    </div>
  );
}

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40" onClick={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-cream p-5 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function QuantityStepper({ value, onChange, min = 1 }: { value: number; onChange: (value: number) => void; min?: number }) {
  return (
    <div className="inline-flex items-center gap-3 rounded-full border border-sand bg-white p-1" dir="ltr">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        className="grid size-8 place-items-center rounded-full hover:bg-sand"
        aria-label="-"
      >
        <Minus className="size-4" />
      </button>
      <span className="w-5 text-center font-semibold tabular-nums">{value}</span>
      <button
        type="button"
        onClick={() => onChange(value + 1)}
        className="grid size-8 place-items-center rounded-full hover:bg-sand"
        aria-label="+"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

function ItemSheet({ item, onClose, onView3d }: { item: MenuItem; onClose: () => void; onView3d: () => void }) {
  const { t, pick } = useLocale();
  const { restaurant, addToCart } = useGuest();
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
    item.price +
    groups
      .flatMap((group) => group.options)
      .filter((option) => selected.includes(option.id))
      .reduce((sum, option) => sum + option.priceDelta, 0);

  const missingRequired = groups.some(
    (group) => group.required && !group.options.some((option) => selected.includes(option.id)),
  );

  return (
    <Sheet onClose={onClose}>
      {item.photo ? (
        <div className="-mx-5 -mt-5 mb-4">
          <DishPhoto item={item} eager className="block aspect-[4/3] w-full rounded-t-[2rem]" />
          <PhotoCredit item={item} className="px-5 pt-1" />
        </div>
      ) : null}
      <div className="flex items-start gap-4">
        {item.photo ? null : <DishPhoto item={item} emojiClassName="text-5xl" className="size-20 shrink-0 rounded-2xl" />}
        <div className="flex-1">
          <h3 className="text-xl font-bold">{pick(item.name)}</h3>
          <p className="mt-1 text-sm text-muted">{pick(item.description)}</p>
          <p className="mt-1 text-xs text-muted">{pick(item.ingredients)}</p>
          {item.model3d ? (
            <button
              type="button"
              onClick={onView3d}
              className="mt-2 inline-flex items-center gap-1 rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white"
            >
              <Box className="size-3.5" />
              {t("view3d")}
            </button>
          ) : null}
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
        <button type="button" onClick={onClose} aria-label={t("close")} className="rounded-full p-1 hover:bg-sand">
          <X className="size-5" />
        </button>
      </div>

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
                className="flex cursor-pointer items-center gap-3 rounded-2xl border border-sand bg-white px-4 py-3"
              >
                <input
                  type={group.multiple ? "checkbox" : "radio"}
                  name={group.id}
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

      <div className="mt-6 flex items-center gap-3">
        <QuantityStepper value={quantity} onChange={setQuantity} />
        <Button
          className="flex-1"
          disabled={missingRequired}
          onClick={() => {
            addToCart({ itemId: item.id, quantity, optionIds: selected, note: note.trim() || undefined, unitPrice });
            onClose();
          }}
        >
          {t("addToOrder")}
          <Money value={unitPrice * quantity} showLbp={false} rate={restaurant.lbpRate} />
        </Button>
      </div>
    </Sheet>
  );
}

function CartSheet({ onClose }: { onClose: () => void }) {
  const { t, pick } = useLocale();
  const router = useRouter();
  const { locale } = useLocale();
  const { restaurant, slug, table, cart, changeQuantity, clearCart, setBill, refreshOrders, basePath } = useGuest();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [upsell, setUpsell] = useState<GuestAssistantReply | "loading" | null>(null);
  const total = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  const sendOrder = async () => {
    setSending(true);
    setError(null);
    try {
      const data = await api<{ bill: BillView }>(`/api/restaurants/${slug}/tables/${table}/orders`, {
        method: "POST",
        body: {
          lines: cart.map((line) => ({
            itemId: line.itemId,
            quantity: line.quantity,
            optionIds: line.optionIds,
            note: line.note,
          })),
        },
      });
      setBill(data.bill);
      clearCart();
      setSent(true);
      void refreshOrders();
      setUpsell("loading");
      api<GuestAssistantReply>(`/api/restaurants/${slug}/assistant/guest`, {
        method: "POST",
        body: { table, locale, mode: "upsell" },
      })
        .then(setUpsell)
        .catch(() => setUpsell(null));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <Sheet onClose={onClose}>
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <CheckCircle2 className="size-14 text-cedar" />
          <p className="text-lg font-bold">{t("orderSent")}</p>
          {upsell === "loading" ? (
            <p className="inline-flex items-center gap-2 text-sm text-muted">
              <Sparkles className="size-4 animate-pulse text-gold" />
              {t("thinking")}
            </p>
          ) : upsell && upsell.suggestedItemIds.length > 0 ? (
            <div className="mt-2 w-full space-y-3 rounded-3xl bg-white p-4 text-start">
              <p className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="size-4 text-gold" />
                {t("youMightLike")}
              </p>
              <p className="text-sm text-muted">{upsell.reply}</p>
              <SuggestedItems itemIds={upsell.suggestedItemIds} />
              {cart.length > 0 ? (
                <Button className="w-full" onClick={() => setSent(false)}>
                  {t("viewOrder")} ({cart.reduce((sum, line) => sum + line.quantity, 0)})
                </Button>
              ) : null}
            </div>
          ) : null}
          <div className="mt-4 grid w-full grid-cols-2 gap-3">
            <Button variant="secondary" onClick={onClose}>
              {t("viewMenu")}
            </Button>
            <Button onClick={() => router.push(`${basePath}/pay`)}>{t("payBill")}</Button>
          </div>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose}>
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xl font-bold">
          <ShoppingBag className="size-5" />
          {t("yourOrder")}
        </h3>
        <button type="button" onClick={onClose} aria-label={t("close")} className="rounded-full p-1 hover:bg-sand">
          <X className="size-5" />
        </button>
      </div>

      {cart.length === 0 ? <p className="py-10 text-center text-muted">{t("emptyOrder")}</p> : null}

      <ul className="mt-4 divide-y divide-sand">
        {cart.map((line) => {
          const item = restaurant.items.find((candidate) => candidate.id === line.itemId);
          const options = (item?.modifierGroups ?? [])
            .flatMap((group) => group.options)
            .filter((option) => line.optionIds.includes(option.id));
          return (
            <li key={line.key} className="flex items-center gap-3 py-3">
              {item ? <DishPhoto item={item} emojiClassName="text-2xl" className="size-11 shrink-0 rounded-xl" /> : null}
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item ? pick(item.name) : line.itemId}</p>
                {options.length || line.note ? (
                  <p className="truncate text-xs text-muted">
                    {[...options.map((option) => pick(option.name)), line.note].filter(Boolean).join(" · ")}
                  </p>
                ) : null}
                <Money value={line.unitPrice * line.quantity} showLbp={false} className="text-sm font-semibold" />
              </div>
              <QuantityStepper
                value={line.quantity}
                min={0}
                onChange={(value) => changeQuantity(line.key, value - line.quantity)}
              />
            </li>
          );
        })}
      </ul>

      {cart.length > 0 ? (
        <>
          <div className="mt-4 flex items-center justify-between border-t border-sand pt-4">
            <span className="font-semibold">{t("total")}</span>
            <Money value={total} rate={restaurant.lbpRate} className="items-end text-lg font-bold" />
          </div>
          {error ? <p className="mt-3 rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
          <Button className="mt-4 w-full" loading={sending} onClick={sendOrder}>
            {t("sendOrder")}
          </Button>
        </>
      ) : null}
    </Sheet>
  );
}
