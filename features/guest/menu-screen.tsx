"use client";

import { createContext, use, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, CheckCircle2, ChevronLeft, ChevronRight, CloudOff, Flame, Heart, List, Minus, Plus, Search, ShoppingBag, Sparkles, Users, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DishPhoto, PhotoCredit } from "@/components/dish-photo";
import { DishModel } from "@/components/model-viewer";
import { Button, LanguageToggle, Money, cn } from "@/components/ui";
import { formatUsd } from "@/lib/format";
import { fill } from "@/lib/i18n";
import { basePrice } from "@/lib/menu";
import { api } from "@/lib/api-client";
import type { GuestAssistantReply } from "@/lib/assistant";
import type { BillView, MenuCategory, MenuItem, Order } from "@/lib/types";
import { abVariant, deviceId, guestName, isOffline, offlineQueue, tasteHistory } from "./device";
import {
  AllergenChips,
  BarcodeScanButton,
  ItemDetails,
  NameField,
  Sheet,
  StockAlertForm,
  SurpriseButton,
  TableCartBar,
  TableCartSheet,
  useAvoid,
  useTableCart,
  useTastePicks,
} from "./menu-extras";
import { GuestAssistant, SuggestedItems } from "./guest-assistant";
import { useGuest } from "./guest-context";
import { DishViewer } from "./dish-viewer";
import { QuickAddButton } from "./quick-add";
import { RewardsOfferPopup } from "./rewards";
import { CallWaiterButton } from "./service";

type MenuActions = {
  openItem: (item: MenuItem) => void;
  view3d: (item: MenuItem) => void;
};

const MenuActionsContext = createContext<MenuActions | null>(null);

function useMenuActions(): MenuActions {
  const context = useContext(MenuActionsContext);
  if (!context) {
    throw new Error("useMenuActions must be used inside MenuFrame");
  }
  return context;
}

/** Items on a hot offer, still available. */
function hotOffers(items: MenuItem[]): MenuItem[] {
  return items.filter((item) => item.available && basePrice(item) < item.price);
}

/** What the menu pages share: the item sheet, the 3D viewer, the cart bar and sheet, and the assistant. */
function MenuFrame({ children }: { children: ReactNode }) {
  const { t } = useLocale();
  const { cart, has, preview } = useGuest();
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [viewerItem, setViewerItem] = useState<MenuItem | null>(null);
  // Coming from the public menu link with dishes already chosen: open the cart straight away.
  const [cartOpen, setCartOpen] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("cart") === "1" && cart.length > 0);
  const [tableCartOpen, setTableCartOpen] = useState(false);
  const [sentFromTable, setSentFromTable] = useState(false);
  const { cart: tableCart, refresh: refreshTableCart } = useTableCart();
  const { setBill, refreshOrders } = useGuest();
  const actions = useMemo<MenuActions>(() => ({ openItem: setSelectedItem, view3d: setViewerItem }), []);

  const cartCount = cart.reduce((sum, line) => sum + line.quantity, 0);
  const cartTotal = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  return (
    <MenuActionsContext.Provider value={actions}>
      <main className="flex flex-1 flex-col pb-28">
        {has("rewards") && !preview ? <RewardsOfferPopup /> : null}
        {children}
      </main>

      {cartCount > 0 || tableCart.lines.length > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md p-4">
          <TableCartBar cart={tableCart} onOpen={() => setTableCartOpen(true)} />
          {cartCount > 0 ? (
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center gap-3 rounded-2xl bg-cedar px-5 py-4 text-white shadow-lg"
          >
            <span className="grid size-7 place-items-center rounded-full bg-white/20 text-sm font-bold">{cartCount}</span>
            <span className="flex-1 text-start font-semibold">{t("viewOrder")}</span>
            <Money value={cartTotal} className="font-bold" showLbp={false} />
          </button>
          ) : null}
        </div>
      ) : null}
      {tableCartOpen ? (
        <TableCartSheet
          cart={tableCart}
          refresh={refreshTableCart}
          onClose={() => setTableCartOpen(false)}
          onSent={(result) => {
            setBill(result.bill);
            void refreshOrders();
            setTableCartOpen(false);
            setSentFromTable(true);
          }}
        />
      ) : null}
      {sentFromTable ? <OrderSentSheet onClose={() => setSentFromTable(false)} /> : null}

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
      {has("ai_menu_assistant") ? <GuestAssistant raised={cartCount > 0} /> : null}
      {cartOpen ? <CartSheet onClose={() => setCartOpen(false)} onShared={() => void refreshTableCart()} /> : null}
      {viewerItem ? <DishViewer item={viewerItem} onClose={() => setViewerItem(null)} /> : null}
    </MenuActionsContext.Provider>
  );
}

function matches(item: MenuItem, query: string): boolean {
  return (
    item.barcode === query ||
    item.name.ar.includes(query) ||
    item.name.en.toLowerCase().includes(query) ||
    item.description.en.toLowerCase().includes(query) ||
    item.description.ar.includes(query)
  );
}

/** Menu home: the business's hero, hot offers, a banner for each category, and the most loved items. */
export function MenuScreen() {
  const { t, pick } = useLocale();
  const { restaurant, basePath, words } = useGuest();
  const [query, setQuery] = useState("");
  const { avoid, toggle, safe } = useAvoid();
  const picks = useTastePicks();
  const visible = restaurant.items.filter(safe);
  const normalizedQuery = query.trim().toLowerCase();
  const results = normalizedQuery ? visible.filter((item) => matches(item, normalizedQuery)) : [];
  const offers = hotOffers(visible);
  const loved = visible.filter((item) => item.popular && item.available).slice(0, 8);
  const categories = restaurant.categories
    .map((category) => ({ category, items: visible.filter((item) => item.categoryId === category.id) }))
    .filter((entry) => entry.items.length > 0);
  const hasBarcodes = restaurant.items.some((item) => item.barcode);

  return (
    <MenuFrame>
      <MenuHero />

      <div className="relative z-10 -mt-7 px-4">
        <label className="flex items-center gap-2 rounded-2xl border border-sand bg-white px-4 py-3 shadow-md">
          <Search className="size-4 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`${t("searchIn")} ${pick(words.menu)}`}
            aria-label={t("searchMenu")}
            className="w-full bg-transparent text-sm outline-none"
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label={t("close")} className="text-muted">
              <X className="size-4" />
            </button>
          ) : hasBarcodes ? (
            <BarcodeScanButton onCode={setQuery} />
          ) : null}
        </label>
      </div>
      <AllergenChips avoid={avoid} toggle={toggle} hidden={restaurant.items.length - visible.length} />

      {normalizedQuery ? (
        <section className="space-y-3 px-4 pt-5">
          {results.length === 0 ? <p className="py-16 text-center text-muted">{t("noResults")}</p> : null}
          {results.map((item) => (
            <MenuItemRow key={item.id} item={item} />
          ))}
        </section>
      ) : (
        <>
          <div className="px-4 pt-4">
            <SurpriseButton avoid={avoid} />
          </div>

          {picks ? (
            <section className="pt-6">
              <SectionTitle icon={<Sparkles className="size-5 text-gold" />} title={fill(t("becauseYouLiked"), { dish: pick(picks.because.name) })} />
              <div className="snap-row flex gap-3 overflow-x-auto px-4 pb-2 scroll-ps-4">
                {picks.items.filter(safe).map((item) => (
                  <MiniCard key={item.id} item={item} />
                ))}
              </div>
            </section>
          ) : null}

          {offers.length > 0 ? (
            <section className="pt-6">
              <SectionTitle icon={<Flame className="size-5 text-terracotta" />} title={t("hotOffers")} />
              <div className="snap-row flex gap-3 overflow-x-auto px-4 pb-2 scroll-ps-4">
                {offers.map((item) => (
                  <OfferCard key={item.id} item={item} />
                ))}
              </div>
            </section>
          ) : null}

          <section className="pt-6">
            <SectionTitle title={t("exploreCategories")} />
            {categories.length === 0 ? <p className="px-4 py-10 text-center text-muted">{t("menuEmpty")}</p> : null}
            <div className="grid grid-cols-2 gap-3 px-4">
              {categories.map(({ category, items }, index) => (
                <CategoryBanner
                  key={category.id}
                  href={`${basePath}/menu/${category.id}`}
                  category={category}
                  items={items}
                  // A bento layout: every third banner spans the full width, and so does a last one left alone.
                  wide={index % 3 === 0 || (index % 3 === 1 && index === categories.length - 1)}
                />
              ))}
            </div>
          </section>

          {loved.length > 0 ? (
            <section className="pt-7">
              <SectionTitle icon={<Heart className="size-5 text-terracotta" />} title={t("mostLoved")} />
              <div className="snap-row flex gap-3 overflow-x-auto px-4 pb-2 scroll-ps-4">
                {loved.map((item) => (
                  <MiniCard key={item.id} item={item} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </MenuFrame>
  );
}

function SectionTitle({ title, icon }: { title: string; icon?: ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2 px-4 font-display text-lg font-bold">
      {icon}
      {title}
    </h2>
  );
}

/** Top of the menu: the brand's cover photo (or colours), logo and name. */
function MenuHero() {
  const { t, pick } = useLocale();
  const { restaurant, basePath, words, table, has } = useGuest();
  const { brand } = restaurant;
  return (
    <header className="relative overflow-hidden bg-cedar text-white">
      {brand.cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brand.cover} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <>
          <div className="pointer-events-none absolute -end-20 -top-24 size-72 rounded-full bg-white/10" />
          <div className="pointer-events-none absolute -bottom-28 -start-16 size-64 rounded-full bg-gold/30" />
        </>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" />
      <div className="relative flex items-center gap-2 px-4 pt-4">
        <BackLink href={basePath} />
        <span className="rounded-full bg-black/25 px-3 py-1 text-xs font-medium backdrop-blur">
          {pick(words.spot)} {table}
        </span>
        <span className="flex-1" />
        {has("table_service") ? <CallWaiterButton /> : null}
        <LanguageToggle className="border-white/30 bg-black/20 text-white hover:bg-black/30" />
      </div>
      <div className="relative flex items-end gap-3 px-5 pb-12 pt-16">
        {brand.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={brand.logo} alt="" className="size-16 shrink-0 rounded-2xl bg-white object-contain p-1 shadow-lg" />
        ) : null}
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-white/75">{pick(words.menu)}</p>
          <h1 className="font-display text-3xl font-bold leading-tight">{pick(restaurant.name)}</h1>
          {pick(restaurant.tagline) ? <p className="mt-0.5 text-sm text-white/85">{pick(restaurant.tagline)}</p> : null}
        </div>
      </div>
      <span className="sr-only">{t("viewMenu")}</span>
    </header>
  );
}

function BackLink({ href }: { href: string }) {
  const { t, locale } = useLocale();
  const BackIcon = locale === "ar" ? ChevronRight : ChevronLeft;
  return (
    <Link href={href} aria-label={t("back")} className="grid size-9 place-items-center rounded-full bg-black/25 text-white backdrop-blur">
      <BackIcon className="size-5" />
    </Link>
  );
}

/** Price, with the old price struck through while a hot offer runs. */
function PriceTag({ item, rate, className }: { item: MenuItem; rate?: number; className?: string }) {
  const price = basePrice(item);
  const onOffer = price < item.price;
  return (
    <span className={cn("inline-flex items-baseline gap-1.5", className)}>
      <Money value={price} rate={rate} className={onOffer ? "text-terracotta" : undefined} />
      {onOffer ? (
        <s className="text-xs font-normal text-muted" dir="ltr">
          {formatUsd(item.price)}
        </s>
      ) : null}
    </span>
  );
}

function percentOff(item: MenuItem): number {
  return Math.round((1 - basePrice(item) / item.price) * 100);
}

function OfferCard({ item }: { item: MenuItem }) {
  const { pick } = useLocale();
  const { openItem } = useMenuActions();
  return (
    <div className="relative w-64 shrink-0 overflow-hidden rounded-3xl bg-white shadow-sm">
      <button type="button" onClick={() => openItem(item)} className="block w-full text-start" aria-label={pick(item.name)}>
        <span className="relative block">
          <DishPhoto item={item} emojiClassName="text-6xl" className="block aspect-[4/3] w-full" />
          <span className="absolute start-3 top-3 rounded-full bg-gold px-2.5 py-1 text-xs font-extrabold text-on-gold shadow" dir="ltr">
            −{percentOff(item)}%
          </span>
        </span>
        <span className="block px-3.5 pt-3 font-display font-semibold">{pick(item.name)}</span>
        <span className="block truncate px-3.5 text-xs text-muted">{pick(item.description)}</span>
      </button>
      <div className="flex items-center justify-between px-3.5 pb-3.5 pt-2">
        <PriceTag item={item} className="text-sm font-bold" />
        <QuickAddButton item={item} />
      </div>
    </div>
  );
}

function MiniCard({ item }: { item: MenuItem }) {
  const { pick } = useLocale();
  const { openItem } = useMenuActions();
  return (
    <div className="w-36 shrink-0">
      <button type="button" onClick={() => openItem(item)} className="block w-full text-start" aria-label={pick(item.name)}>
        <DishPhoto item={item} emojiClassName="text-4xl" className="block aspect-square w-full rounded-3xl" />
        <span className="mt-2 block truncate text-sm font-semibold">{pick(item.name)}</span>
      </button>
      <div className="mt-1 flex items-center justify-between">
        <PriceTag item={item} className="text-xs font-bold" />
        <QuickAddButton item={item} />
      </div>
    </div>
  );
}

/** A category's banner: its own photo, else a photo of one of its items, else the brand colours. */
function CategoryBanner({ href, category, items, wide }: { href: string; category: MenuCategory; items: MenuItem[]; wide: boolean }) {
  const { t, pick } = useLocale();
  const image = category.banner ?? items.find((item) => item.photo)?.photo?.url;
  const offers = hotOffers(items).length;
  return (
    <Link
      href={href}
      className={cn(
        "group relative isolate flex overflow-hidden rounded-3xl bg-cedar text-white shadow-sm",
        wide ? "col-span-2 h-44" : "h-52",
      )}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover transition duration-500 group-hover:scale-105" />
      ) : (
        <span aria-hidden className="absolute -end-4 -top-6 -z-10 text-[7rem] opacity-30">
          {items[0]?.emoji}
        </span>
      )}
      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
      {offers > 0 ? (
        <span className="absolute end-3 top-3 inline-flex items-center gap-1 rounded-full bg-gold px-2 py-0.5 text-[11px] font-bold text-on-gold">
          <Flame className="size-3" />
          {offers}
        </span>
      ) : null}
      <span className="mt-auto block w-full p-4">
        <span className="block font-display text-xl font-bold leading-tight">{pick(category.name)}</span>
        {category.tagline && pick(category.tagline) ? (
          <span className="mt-0.5 line-clamp-2 block text-xs text-white/85">{pick(category.tagline)}</span>
        ) : null}
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
          {items.length === 1 ? t("oneItem") : fill(t("itemsCount"), { count: items.length })}
        </span>
      </span>
    </Link>
  );
}

/** One category's items, with the other categories one tap away. */
export function CategoryScreen({ params }: { params: Promise<{ category: string }> }) {
  const { category: categoryId } = use(params);
  const { t, pick } = useLocale();
  const { restaurant, basePath, has } = useGuest();
  const [viewMode, setView] = useState<"list" | "3d">("list");
  const { avoid, toggle, safe } = useAvoid();
  const category = restaurant.categories.find((candidate) => candidate.id === categoryId);
  const allItems = restaurant.items.filter((item) => item.categoryId === categoryId);
  const items = allItems.filter(safe);
  const image = category?.banner ?? items.find((item) => item.photo)?.photo?.url;
  const has3d = has("menu_3d") && items.some((item) => item.model3d);
  const view = has3d ? viewMode : "list";
  const shown = view === "3d" ? items.filter((item) => item.model3d) : items;

  if (!category) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-muted">{t("noResults")}</p>
        <Link href={`${basePath}/menu`} className="font-semibold text-cedar">
          {t("back")}
        </Link>
      </main>
    );
  }

  return (
    <MenuFrame>
      <header className="relative isolate overflow-hidden bg-cedar text-white">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
        ) : null}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
        <div className="flex items-center gap-2 px-4 pt-4">
          <BackLink href={`${basePath}/menu`} />
          <span className="flex-1" />
          {has("table_service") ? <CallWaiterButton /> : null}
          <LanguageToggle className="border-white/30 bg-black/20 text-white hover:bg-black/30" />
        </div>
        <div className="px-5 pb-6 pt-14">
          <h1 className="font-display text-3xl font-bold">{pick(category.name)}</h1>
          {category.tagline && pick(category.tagline) ? <p className="mt-1 text-sm text-white/85">{pick(category.tagline)}</p> : null}
        </div>
      </header>

      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-sand bg-cream/95 py-3 ps-4 backdrop-blur">
        <nav className="snap-row flex min-w-0 flex-1 gap-2 overflow-x-auto">
          {restaurant.categories
            .filter((candidate) => restaurant.items.some((item) => item.categoryId === candidate.id))
            .map((candidate) => (
              <Link
                key={candidate.id}
                href={`${basePath}/menu/${candidate.id}`}
                replace
                aria-current={candidate.id === categoryId ? "page" : undefined}
                className={cn(
                  "shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition",
                  candidate.id === categoryId ? "bg-ink text-white" : "bg-white text-ink",
                )}
              >
                {pick(candidate.name)}
              </Link>
            ))}
        </nav>
        {has3d ? (
          <div className="me-4 flex shrink-0 rounded-2xl border border-sand bg-white p-1" role="group">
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
                aria-label={label}
                onClick={() => setView(mode)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-xl px-2 py-1 text-xs font-semibold transition",
                  view === mode ? "bg-ink text-white" : "text-muted",
                )}
              >
                <Icon className="size-4" />
                {mode === "3d" ? "3D" : null}
              </button>
            ))}
          </div>
        ) : (
          <span className="w-2 shrink-0" />
        )}
      </div>

      <AllergenChips avoid={avoid} toggle={toggle} hidden={allItems.length - items.length} />
      <div className="px-4 pt-4">
        {view === "list" ? (
          <div className="space-y-3">
            {shown.map((item) => (
              <MenuItemRow key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {shown.map((item) => (
              <Dish3dCard key={item.id} item={item} />
            ))}
          </div>
        )}
      </div>
    </MenuFrame>
  );
}

function MenuItemRow({ item }: { item: MenuItem }) {
  const { t, pick } = useLocale();
  const { restaurant } = useGuest();
  const { openItem, view3d } = useMenuActions();
  const onSelect = () => openItem(item);
  const onView3d = () => view3d(item);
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
        className="flex min-w-0 flex-1 flex-col gap-1 pb-9 text-start"
      >
        <span className="flex items-center gap-2">
          <span className="font-semibold">{pick(item.name)}</span>
          {basePrice(item) < item.price ? (
            <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-on-gold">
              {item.promoLabel ? `${pick(item.promoLabel)} ` : ""}
              <bdi dir="ltr">−{percentOff(item)}%</bdi>
            </span>
          ) : item.popular ? (
            <span className="rounded-full bg-cedar-soft px-2 py-0.5 text-[10px] font-semibold text-cedar">
              {t("popular")}
            </span>
          ) : null}
        </span>
        <span className="line-clamp-2 text-xs text-muted">{pick(item.description)}</span>
      </button>
      <PriceTag
        item={item}
        rate={restaurant.lbpRate}
        className="pointer-events-none absolute bottom-3 start-[7.75rem] text-sm font-bold"
      />
      <QuickAddButton item={item} className="absolute bottom-3 end-3" />
    </div>
  );
}

function Dish3dCard({ item }: { item: MenuItem }) {
  const { pick } = useLocale();
  const { view3d } = useMenuActions();
  const onOpen = () => view3d(item);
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
          <PriceTag item={item} className="text-sm font-bold" />
          <QuickAddButton item={item} />
        </div>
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
  const { restaurant, addToCart, has, slug, preview } = useGuest();
  const groups = item.modifierGroups ?? [];

  // Photo tests count who saw which photo.
  useEffect(() => {
    if (item.photoB && !preview) {
      void api(`/api/restaurants/${slug}/ab`, { method: "POST", body: { itemId: item.id, variant: abVariant(item.id), event: "view" } }).catch(() => undefined);
    }
  }, [item.id, item.photoB, preview, slug]);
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
          <h3 className="font-display text-xl font-bold">{pick(item.name)}</h3>
          <PriceTag item={item} rate={restaurant.lbpRate} className="mt-1 text-base font-bold" />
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

      <ItemDetails item={item} />

      {item.available ? (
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

      {has("ordering") ? (
      <>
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
      </>
      ) : (
        <p className="mt-5 rounded-2xl bg-white p-4 text-center text-sm text-muted">{t("askStaffToOrder")}</p>
      )}
      </>
      ) : (
        <>
          <p className="mt-5 rounded-2xl bg-terracotta-soft p-3 text-center text-sm font-semibold text-terracotta">{t("unavailable")}</p>
          {preview ? null : <StockAlertForm item={item} />}
        </>
      )}
    </Sheet>
  );
}

/** Shown after the table cart went to the kitchen. */
function OrderSentSheet({ onClose }: { onClose: () => void }) {
  const { t } = useLocale();
  const router = useRouter();
  const { basePath } = useGuest();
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

function CartSheet({ onClose, onShared }: { onClose: () => void; onShared: () => void }) {
  const { t, pick } = useLocale();
  const router = useRouter();
  const { locale } = useLocale();
  const { restaurant, slug, table, cart, changeQuantity, clearCart, setBill, refreshOrders, basePath } = useGuest();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [upsell, setUpsell] = useState<GuestAssistantReply | "loading" | null>(null);
  const [queued, setQueued] = useState(false);
  const [name, setName] = useState(() => guestName.get());
  const total = cart.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const lines = cart.map((line) => ({
    itemId: line.itemId,
    quantity: line.quantity,
    optionIds: line.optionIds,
    note: line.note,
    guestId: deviceId(),
    guestName: name.trim() || undefined,
  }));

  /** Counts orders for the dishes in a photo test, and remembers the guest's taste. */
  const afterOrder = () => {
    tasteHistory.add(slug, cart.map((line) => line.itemId));
    for (const line of cart) {
      if (restaurant.items.find((item) => item.id === line.itemId)?.photoB) {
        void api(`/api/restaurants/${slug}/ab`, { method: "POST", body: { itemId: line.itemId, variant: abVariant(line.itemId), event: "order" } }).catch(() => undefined);
      }
    }
  };

  const shareWithTable = async () => {
    if (!name.trim()) {
      setError(t("enterNameForTable"));
      return;
    }
    setSending(true);
    setError(null);
    try {
      guestName.set(name);
      await api(`/api/restaurants/${slug}/tables/${table}/cart`, { method: "POST", body: { guestId: deviceId(), guestName: name.trim(), lines } });
      afterOrder();
      clearCart();
      onShared();
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setSending(false);
    }
  };

  const sendOrder = async () => {
    setSending(true);
    setError(null);
    const url = `/api/restaurants/${slug}/tables/${table}/orders`;
    try {
      if (name.trim()) {
        guestName.set(name);
      }
      const data = await api<{ bill: BillView; order: Order }>(url, { method: "POST", body: { lines } });
      afterOrder();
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
      // No connection (power cut, weak signal): the order waits on the phone and goes out when it is back.
      if (isOffline(caught)) {
        offlineQueue.add({ url, body: { lines } });
        afterOrder();
        clearCart();
        setQueued(true);
      } else {
        setError(caught instanceof Error ? caught.message : t("somethingWrong"));
      }
    } finally {
      setSending(false);
    }
  };

  if (queued) {
    return (
      <Sheet onClose={onClose}>
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <CloudOff className="size-14 text-terracotta" />
          <p className="text-lg font-bold">{t("orderQueued")}</p>
          <p className="text-sm text-muted">{t("orderQueuedHint")}</p>
          <Button variant="secondary" className="mt-2 w-full" onClick={onClose}>
            {t("close")}
          </Button>
        </div>
      </Sheet>
    );
  }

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
          <div className="mt-4">
            <NameField value={name} onChange={setName} />
          </div>
          {error ? <p className="mt-3 rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
          <Button className="mt-4 w-full" loading={sending} onClick={sendOrder}>
            {t("sendOrder")}
          </Button>
          <Button variant="secondary" className="mt-2 w-full" disabled={sending} onClick={shareWithTable}>
            <Users className="size-4" />
            {t("addToTableOrder")}
          </Button>
          <p className="mt-2 text-center text-xs text-muted">{t("addToTableOrderHint")}</p>
        </>
      ) : null}
    </Sheet>
  );
}
