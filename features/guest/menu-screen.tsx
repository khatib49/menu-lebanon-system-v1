"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Minus, Plus, Search, ShoppingBag, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Money, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import type { BillView, MenuItem } from "@/lib/types";
import { useGuest } from "./guest-context";
import { GuestHeader } from "./guest-shell";

export function MenuScreen() {
  const { t, pick } = useLocale();
  const { restaurant, basePath, cart } = useGuest();
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState(restaurant.categories[0]?.id);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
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

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  const scrollTo = (categoryId: string) => {
    setActiveCategory(categoryId);
    sectionRefs.current[categoryId]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <main className="flex flex-1 flex-col pb-28">
      <GuestHeader title={pick(restaurant.name)} backHref={basePath} />

      <div className="sticky top-[61px] z-10 space-y-3 bg-cream/95 px-4 pb-3 pt-3 backdrop-blur">
        <label className="flex items-center gap-2 rounded-2xl border border-sand bg-white px-3 py-2.5">
          <Search className="size-4 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchMenu")}
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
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
        {sections.length === 0 ? <p className="py-16 text-center text-muted">{t("noResults")}</p> : null}
        {sections.map(({ category, items }) => (
          <section
            key={category.id}
            ref={(element) => {
              sectionRefs.current[category.id] = element;
            }}
            className="scroll-mt-40"
          >
            <h2 className="mb-3 text-lg font-bold">{pick(category.name)}</h2>
            <div className="space-y-3">
              {items.map((item) => (
                <MenuItemRow key={item.id} item={item} onSelect={() => setSelectedItem(item)} />
              ))}
            </div>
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

      {selectedItem ? <ItemSheet item={selectedItem} onClose={() => setSelectedItem(null)} /> : null}
      {cartOpen ? <CartSheet onClose={() => setCartOpen(false)} /> : null}
    </main>
  );
}

function MenuItemRow({ item, onSelect }: { item: MenuItem; onSelect: () => void }) {
  const { t, pick } = useLocale();
  const { restaurant } = useGuest();
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!item.available}
      className="flex w-full items-start gap-3 rounded-3xl border border-sand bg-white p-3 text-start shadow-sm transition hover:shadow-md disabled:opacity-55"
    >
      <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-sand/60 text-4xl">{item.emoji}</span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2">
          <span className="font-semibold">{pick(item.name)}</span>
          {item.popular ? (
            <span className="rounded-full bg-gold/20 px-2 py-0.5 text-[10px] font-semibold text-[#8a6417]">
              {t("popular")}
            </span>
          ) : null}
        </span>
        <span className="line-clamp-2 text-xs text-muted">{pick(item.description)}</span>
        <span className="mt-1 flex items-end justify-between">
          <Money value={item.price} rate={restaurant.lbpRate} className="text-sm font-bold" />
          {item.available ? (
            <span className="grid size-8 place-items-center rounded-full bg-cedar text-white">
              <Plus className="size-4" />
            </span>
          ) : (
            <span className="text-xs font-medium text-terracotta">{t("unavailable")}</span>
          )}
        </span>
      </span>
    </button>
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

function ItemSheet({ item, onClose }: { item: MenuItem; onClose: () => void }) {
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
      <div className="flex items-start gap-4">
        <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-sand/60 text-5xl">{item.emoji}</span>
        <div className="flex-1">
          <h3 className="text-xl font-bold">{pick(item.name)}</h3>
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
  const { restaurant, slug, table, cart, changeQuantity, clearCart, setBill, basePath } = useGuest();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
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
              <span className="text-2xl">{item?.emoji}</span>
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
