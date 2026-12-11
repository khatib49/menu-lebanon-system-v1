"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Gamepad2, Gift, MapPin, MessageCircle, Minus, Plus, ShoppingBag, Store, Utensils, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DishPhoto } from "@/components/dish-photo";
import { Button, LanguageToggle, Logo, Money, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { brandStyle } from "@/lib/brand-style";
import { fill } from "@/lib/i18n";
import { basePrice, defaultOptionIds, unitPriceFor } from "@/lib/menu";
import type { MenuItem, PublicEntity } from "@/lib/types";
import { Sheet } from "@/features/guest/menu-extras";
import { seedTableCart } from "@/features/guest/guest-context";
import { SubmitRow, Field, fieldClass, Segmented } from "@/features/venue/venue-shell";
import { TakeawayFields, placeTakeaway, takeawayReady, useTakeawayForm } from "@/features/venue/takeaway";

type LinkCart = Record<string, number>;

const cartChanged = "tawla-link-cart";

function subscribeCart(onChange: () => void): () => void {
  window.addEventListener(cartChanged, onChange);
  return () => window.removeEventListener(cartChanged, onChange);
}

/** The guest's choices on the link menu, kept for the browser tab (the page is server-rendered, so it starts empty). */
function useLinkCart(slug: string): [LinkCart, (next: LinkCart) => void] {
  const key = `tawla-link-cart:${slug}`;
  const raw = useSyncExternalStore(
    subscribeCart,
    () => window.sessionStorage.getItem(key),
    () => null,
  );
  const cart = useMemo<LinkCart>(() => (raw ? (JSON.parse(raw) as LinkCart) : {}), [raw]);
  const setCart = useCallback(
    (next: LinkCart) => {
      if (Object.keys(next).length) {
        window.sessionStorage.setItem(key, JSON.stringify(next));
      } else {
        window.sessionStorage.removeItem(key);
      }
      window.dispatchEvent(new Event(cartChanged));
    },
    [key],
  );
  return [cart, setCart];
}

/**
 * The business's public menu link (tawla.app/<slug>), for the Instagram bio, story links and
 * WhatsApp. It works without a table QR code: guests browse, then order Dine-in (into the table
 * flow) or Takeaway (the pick-up flow, cash or Whish).
 */
export function LinkMenuScreen({ slug, initial }: { slug: string; initial?: PublicEntity }) {
  const { t } = useLocale();
  const [entity, setEntity] = useState<PublicEntity | null | undefined>(initial);

  useEffect(() => {
    // Fresh prices and stock (the page may come from a cache or an old tab).
    api<PublicEntity>(`/api/restaurants/${slug}`)
      .then(setEntity)
      .catch(() => setEntity((current) => current ?? null));
  }, [slug]);

  if (entity === undefined) {
    return <Spinner />;
  }
  if (entity === null) {
    return <p className="py-24 text-center text-muted">{t("businessNotFound")}</p>;
  }
  if (entity.access.status === "suspended" || entity.access.status === "expired") {
    return <p className="px-8 py-24 text-center text-muted">{t("menuUnavailable")}</p>;
  }
  return <LinkMenu entity={entity} />;
}

function LinkMenu({ entity }: { entity: PublicEntity }) {
  const { t, pick } = useLocale();
  const [cart, setCart] = useLinkCart(entity.slug);
  const [checkout, setCheckout] = useState(false);
  const [activeCategory, setActiveCategory] = useState(entity.categories[0]?.id ?? "");
  const menuRef = useRef<HTMLDivElement>(null);

  const features = new Set(entity.access.features);
  const canDineIn = features.has("ordering") && entity.tableCount > 0;
  const canTakeaway = features.has("pickup") && entity.options.pickup;
  const canOrder = canDineIn || canTakeaway;
  const items = entity.items.filter((item) => item.available);
  const byId = useMemo(() => new Map(entity.items.map((item) => [item.id, item])), [entity.items]);
  const lines = Object.entries(cart)
    .map(([itemId, quantity]) => ({ item: byId.get(itemId), quantity }))
    .filter((line): line is { item: MenuItem; quantity: number } => Boolean(line.item?.available) && line.quantity > 0);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = Math.round(lines.reduce((sum, line) => sum + unitPriceFor(line.item, defaultOptionIds(line.item)) * line.quantity, 0) * 100) / 100;

  const change = (item: MenuItem, delta: number) => {
    const next = { ...cart, [item.id]: Math.max(0, (cart[item.id] ?? 0) + delta) };
    if (!next[item.id]) {
      delete next[item.id];
    }
    setCart(next);
  };
  const clear = () => setCart({});

  const jumpTo = (categoryId: string) => {
    setActiveCategory(categoryId);
    document.getElementById(`cat-${categoryId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const extras = [
    features.has("reservations") && entity.options.reservations ? { href: `/r/${entity.slug}/book`, icon: CalendarDays, label: t("bookTable") } : null,
    features.has("gift_cards") ? { href: `/r/${entity.slug}/gift`, icon: Gift, label: t("giftTitle") } : null,
    entity.options.games?.enabled ? { href: `/r/${entity.slug}/play`, icon: Gamepad2, label: t("miniGames") } : null,
  ].filter((entry): entry is { href: string; icon: typeof Gift; label: string } => entry !== null);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-cream pb-28" style={brandStyle(entity.brand)}>
      <header className="relative overflow-hidden bg-cedar text-white">
        {entity.brand.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={entity.brand.cover} alt="" className="absolute inset-0 size-full object-cover opacity-35" />
        ) : null}
        <div className="relative px-5 pb-6 pt-4">
          <div className="flex items-center justify-between">
            <Link href="/discover" className="text-white/90" aria-label="Tawla">
              <Logo />
            </Link>
            <LanguageToggle className="border-white/30 bg-black/20 text-white hover:bg-black/30" />
          </div>
          <div className="mt-6 flex items-center gap-3">
            {entity.brand.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={entity.brand.logo} alt="" className="size-16 rounded-2xl bg-white object-contain p-1 shadow" />
            ) : null}
            <div className="min-w-0">
              <h1 className="font-display text-3xl font-bold leading-tight">{pick(entity.name)}</h1>
              <p className="text-sm text-white/85">{pick(entity.tagline)}</p>
            </div>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-xs text-white/80">
            <MapPin className="size-3.5" />
            {pick(entity.address)}
          </p>
          {canOrder ? (
            <Button
              variant="light"
              className="mt-5 w-full py-3.5 text-base"
              onClick={() => (count ? setCheckout(true) : menuRef.current?.scrollIntoView({ behavior: "smooth" }))}
            >
              <ShoppingBag className="size-5" />
              {t("orderNow")}
            </Button>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {canDineIn ? <Chip icon={<Utensils className="size-3.5" />} label={t("dineIn")} /> : null}
            {canTakeaway ? <Chip icon={<Store className="size-3.5" />} label={t("takeaway")} /> : null}
            {entity.options.whish?.number && canTakeaway ? <Chip label={t("whishAccepted")} /> : null}
          </div>
        </div>
      </header>

      {extras.length || entity.options.whatsapp ? (
        <div className="flex gap-2 overflow-x-auto px-4 pt-4">
          {extras.map(({ href, icon: Icon, label }) => (
            <Link key={href} href={href} className="flex shrink-0 items-center gap-1.5 rounded-full border border-sand bg-white px-3 py-2 text-sm font-semibold">
              <Icon className="size-4 text-cedar" />
              {label}
            </Link>
          ))}
          {entity.options.whatsapp ? (
            <a
              href={`https://wa.me/${entity.options.whatsapp.replace(/\D/g, "")}`}
              target="_blank"
              rel="noreferrer"
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-sand bg-white px-3 py-2 text-sm font-semibold"
            >
              <MessageCircle className="size-4 text-cedar" />
              WhatsApp
            </a>
          ) : null}
        </div>
      ) : null}

      <nav className="sticky top-0 z-10 mt-3 flex gap-2 overflow-x-auto bg-cream/95 px-4 py-3 backdrop-blur" aria-label={t("categories")}>
        {entity.categories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => jumpTo(category.id)}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-sm font-semibold",
              activeCategory === category.id ? "bg-cedar text-white" : "border border-sand bg-white",
            )}
          >
            {pick(category.name)}
          </button>
        ))}
      </nav>

      <div ref={menuRef} className="flex flex-col gap-6 px-4 pt-2">
        {entity.categories.map((category) => {
          const inCategory = items.filter((item) => item.categoryId === category.id);
          return inCategory.length ? (
            <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-16 space-y-2">
              <h2 className="px-1 font-display text-xl font-bold">{pick(category.name)}</h2>
              {inCategory.map((item) => (
                <ItemRow key={item.id} item={item} rate={entity.lbpRate} quantity={cart[item.id] ?? 0} canOrder={canOrder} onChange={(delta) => change(item, delta)} />
              ))}
            </section>
          ) : null;
        })}
      </div>

      {count > 0 && canOrder ? (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md p-4">
          <button type="button" onClick={() => setCheckout(true)} className="flex w-full items-center gap-3 rounded-2xl bg-cedar px-5 py-4 text-white shadow-lg">
            <span className="grid size-7 place-items-center rounded-full bg-white/20 text-sm font-bold">{count}</span>
            <span className="flex-1 text-start font-semibold">{t("orderNow")}</span>
            <Money value={total} className="font-bold" showLbp={false} />
          </button>
        </div>
      ) : null}

      {checkout ? (
        <CheckoutSheet
          entity={entity}
          lines={lines}
          total={total}
          canDineIn={canDineIn}
          canTakeaway={canTakeaway}
          onClose={() => setCheckout(false)}
          onChange={change}
          onPlaced={clear}
        />
      ) : null}
    </div>
  );
}

function Chip({ icon, label }: { icon?: ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 font-semibold">
      {icon}
      {label}
    </span>
  );
}

function ItemRow({ item, rate, quantity, canOrder, onChange }: { item: MenuItem; rate: number; quantity: number; canOrder: boolean; onChange: (delta: number) => void }) {
  const { t, pick } = useLocale();
  const price = basePrice(item);
  return (
    <div className={cn("flex gap-3 rounded-3xl border bg-white p-2.5", quantity ? "border-cedar" : "border-sand")}>
      <DishPhoto item={item} emojiClassName="text-3xl" className="size-20 shrink-0 rounded-2xl" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="font-semibold leading-snug">{pick(item.name)}</p>
        <p className="line-clamp-2 text-xs text-muted">{pick(item.description)}</p>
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
            <span className="flex items-center gap-2" dir="ltr">
              {quantity ? (
                <>
                  <button type="button" aria-label={`- ${pick(item.name)}`} onClick={() => onChange(-1)} className="grid size-8 place-items-center rounded-full border border-sand">
                    <Minus className="size-4" />
                  </button>
                  <span className="w-4 text-center text-sm font-bold">{quantity}</span>
                </>
              ) : null}
              <button type="button" aria-label={`${t("add")} ${pick(item.name)}`} onClick={() => onChange(1)} className="grid size-8 place-items-center rounded-full bg-cedar text-white">
                <Plus className="size-4" />
              </button>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

type Mode = "dine_in" | "takeaway";

function CheckoutSheet({
  entity,
  lines,
  total,
  canDineIn,
  canTakeaway,
  onClose,
  onChange,
  onPlaced,
}: {
  entity: PublicEntity;
  lines: Array<{ item: MenuItem; quantity: number }>;
  total: number;
  canDineIn: boolean;
  canTakeaway: boolean;
  onClose: () => void;
  onChange: (item: MenuItem, delta: number) => void;
  onPlaced: () => void;
}) {
  const { t, pick } = useLocale();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(canTakeaway ? "takeaway" : "dine_in");
  const [table, setTable] = useState("");
  const [form, setForm] = useTakeawayForm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tableNumber = Number(table);
  const tableValid = Number.isInteger(tableNumber) && tableNumber >= 1 && tableNumber <= entity.tableCount;

  const submit = async () => {
    setError(null);
    if (mode === "dine_in") {
      // The table's own menu takes over: the same cart, group ordering, the bill and paying at the table.
      seedTableCart(
        entity.slug,
        tableNumber,
        lines.map(({ item, quantity }) => ({ itemId: item.id, quantity, optionIds: defaultOptionIds(item), unitPrice: unitPriceFor(item, defaultOptionIds(item)) })),
      );
      onPlaced();
      router.push(`/r/${entity.slug}/t/${tableNumber}/menu?cart=1`);
      return;
    }
    setBusy(true);
    try {
      const { order } = await placeTakeaway(
        entity,
        lines.map(({ item, quantity }) => ({ itemId: item.id, quantity, optionIds: defaultOptionIds(item) })),
        form,
        { fromLink: true, label: t("takeaway") },
      );
      onPlaced();
      router.push(`/r/${entity.slug}/pickup?order=${order.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose} label={t("yourOrder")}>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-xl font-bold">
          <ShoppingBag className="size-5 text-cedar" />
          {t("yourOrder")}
        </h3>
        <button type="button" onClick={onClose} aria-label={t("close")} className="rounded-full p-1 hover:bg-sand">
          <X className="size-5" />
        </button>
      </div>

      <ul className="mb-4 space-y-2">
        {lines.map(({ item, quantity }) => (
          <li key={item.id} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-semibold">{pick(item.name)}</span>
            <span className="flex items-center gap-2" dir="ltr">
              <button type="button" aria-label={`- ${pick(item.name)}`} onClick={() => onChange(item, -1)} className="grid size-7 place-items-center rounded-full border border-sand">
                <Minus className="size-3.5" />
              </button>
              <span className="w-4 text-center font-bold">{quantity}</span>
              <button type="button" aria-label={`+ ${pick(item.name)}`} onClick={() => onChange(item, 1)} className="grid size-7 place-items-center rounded-full border border-sand">
                <Plus className="size-3.5" />
              </button>
            </span>
            <Money value={unitPriceFor(item, defaultOptionIds(item)) * quantity} showLbp={false} className="w-16 items-end" />
          </li>
        ))}
      </ul>
      <div className="mb-4 flex items-center justify-between border-t border-sand pt-3 font-bold">
        <span>{t("total")}</span>
        <Money value={total} rate={entity.lbpRate} className="items-end" />
      </div>

      {canDineIn && canTakeaway ? (
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            ["dine_in", t("dineIn")],
            ["takeaway", t("takeaway")],
          ]}
        />
      ) : null}

      <div className="mt-4 space-y-3">
        {mode === "dine_in" ? (
          <>
            <p className="text-sm text-muted">{t("dineInIntro")}</p>
            <Field label={fill(t("tableNumberOf"), { count: entity.tableCount })}>
              <input value={table} onChange={(event) => setTable(event.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="1" dir="ltr" className={fieldClass} />
            </Field>
            <SubmitRow busy={false} disabled={!tableValid || lines.length === 0} label={t("continueToTable")} error={error} onClick={() => void submit()} />
          </>
        ) : (
          <>
            <TakeawayFields entity={entity} form={form} onChange={setForm} />
            <SubmitRow busy={busy} disabled={!takeawayReady(form) || lines.length === 0} label={t("placeTakeaway")} error={error} onClick={() => void submit()} />
          </>
        )}
      </div>
    </Sheet>
  );
}
