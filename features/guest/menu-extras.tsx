"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BellPlus, ChefHat, Clock, Layers, ScanLine, Sparkles, Trash2, Users, Wand2, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { DishPhoto } from "@/components/dish-photo";
import { Button, Money, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill, type TranslationKey } from "@/lib/i18n";
import { unitPriceFor } from "@/lib/menu";
import type { Allergen, BillView, MenuItem, Order } from "@/lib/types";
import { useGuest } from "./guest-context";
import { avoidList, deviceId, guestName, tasteHistory } from "./device";
import { forgetDish, rememberOrder } from "./usual-memory";
import { useOrderVenue, useWhatsappHandover, WhatsappSendButton, WhatsappSentPanel } from "./whatsapp-order";
import { whatsappOrdering } from "@/lib/whatsapp-order";

/*
 * Extras of the guest menu: the allergy filter, "Surprise me", picks from the guest's taste,
 * the dish's story and details, "tell me when it is back", the shared table cart and the
 * barcode scanner.
 */

export const allergenKeys: Allergen[] = ["nuts", "gluten", "dairy", "egg", "sesame", "fish"];

export const allergenLabel: Record<Allergen, TranslationKey> = {
  nuts: "allergenNuts",
  gluten: "allergenGluten",
  dairy: "allergenDairy",
  egg: "allergenEgg",
  sesame: "allergenSesame",
  fish: "allergenFish",
};

export function Sheet({ children, onClose, label }: { children: ReactNode; onClose: () => void; label?: string }) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] bg-cream p-5 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

function SheetTitle({ icon, title, onClose }: { icon: ReactNode; title: string; onClose: () => void }) {
  const { t } = useLocale();
  return (
    <div className="mb-4 flex items-center justify-between">
      <h3 className="flex items-center gap-2 text-xl font-bold">
        {icon}
        {title}
      </h3>
      <button type="button" onClick={onClose} aria-label={t("close")} className="rounded-full p-1 hover:bg-sand">
        <X className="size-5" />
      </button>
    </div>
  );
}

// ---------- Allergies ----------

/** The allergies this phone avoids, remembered for next time. */
export function useAvoid(): { avoid: Allergen[]; toggle: (allergen: Allergen) => void; safe: (item: MenuItem) => boolean; unlisted: (items: MenuItem[]) => number } {
  const [avoid, setAvoid] = useState<Allergen[]>(() => avoidList.get());
  return {
    avoid,
    toggle: (allergen) => {
      const next = avoid.includes(allergen) ? avoid.filter((entry) => entry !== allergen) : [...avoid, allergen];
      avoidList.set(next);
      setAvoid(next);
    },
    safe: (item) => !(item.allergens ?? []).some((allergen) => avoid.includes(allergen)),
    // The filter can't judge a dish whose allergens nobody filled in, so the guest is told to ask.
    unlisted: (items) => (avoid.length ? items.filter((item) => !item.allergens).length : 0),
  };
}

export function AllergenChips({ avoid, toggle, hidden, unlisted }: { avoid: Allergen[]; toggle: (allergen: Allergen) => void; hidden: number; unlisted: number }) {
  const { t } = useLocale();
  return (
    <div className="px-4 pt-3">
      <div className="snap-row flex items-center gap-2 overflow-x-auto pb-1" role="group" aria-label={t("avoidAllergens")}>
        <span className="shrink-0 text-xs font-semibold text-muted">{t("avoid")}</span>
        {allergenKeys.map((allergen) => (
          <button
            key={allergen}
            type="button"
            aria-pressed={avoid.includes(allergen)}
            onClick={() => toggle(allergen)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition",
              avoid.includes(allergen) ? "border-terracotta bg-terracotta text-white" : "border-sand bg-white text-ink",
            )}
          >
            {t(allergenLabel[allergen])}
          </button>
        ))}
      </div>
      {hidden > 0 ? <p className="mt-1 text-xs text-muted">{fill(t("hiddenForAllergies"), { count: hidden })}</p> : null}
      {unlisted > 0 ? <p className="mt-1 text-xs font-medium text-terracotta">{fill(t("allergensNotListed"), { count: unlisted })}</p> : null}
    </div>
  );
}

// ---------- Surprise me ----------

type Surprise = { lines: Array<{ itemId: string; quantity: number; optionIds: string[] }>; total: number; note: { ar: string; en: string }; source: "ai" | "rules" };

export function SurpriseButton({ avoid }: { avoid: Allergen[] }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-3xl bg-ink px-4 py-3 text-start text-white shadow-sm"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-gold text-on-gold">
          <Wand2 className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{t("surpriseMe")}</span>
          <span className="block text-xs text-white/75">{t("surpriseMeHint")}</span>
        </span>
      </button>
      {open ? <SurpriseSheet avoid={avoid} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function SurpriseSheet({ avoid, onClose }: { avoid: Allergen[]; onClose: () => void }) {
  const { t, pick } = useLocale();
  const { slug, restaurant, addToCart, has } = useGuest();
  const [people, setPeople] = useState(2);
  const [budget, setBudget] = useState("30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Surprise | null>(null);

  const ask = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await api<Surprise>(`/api/restaurants/${slug}/surprise`, { method: "POST", body: { people, budget: Number(budget), avoid } }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  const addAll = () => {
    for (const line of result?.lines ?? []) {
      const item = restaurant.items.find((candidate) => candidate.id === line.itemId);
      if (item) {
        addToCart({ itemId: item.id, quantity: line.quantity, optionIds: line.optionIds, unitPrice: unitPriceFor(item, line.optionIds) });
      }
    }
    onClose();
  };

  return (
    <Sheet onClose={onClose} label={t("surpriseMe")}>
      <SheetTitle icon={<Wand2 className="size-5 text-gold" />} title={t("surpriseMe")} onClose={onClose} />
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1.5 text-sm font-medium">
          <span>{t("people")}</span>
          <div className="flex items-center justify-between rounded-2xl border border-sand bg-white p-1" dir="ltr">
            <button type="button" aria-label="-" className="grid size-9 place-items-center rounded-xl hover:bg-sand" onClick={() => setPeople(Math.max(1, people - 1))}>
              −
            </button>
            <span className="font-bold tabular-nums">{people}</span>
            <button type="button" aria-label="+" className="grid size-9 place-items-center rounded-xl hover:bg-sand" onClick={() => setPeople(Math.min(20, people + 1))}>
              +
            </button>
          </div>
        </label>
        <label className="space-y-1.5 text-sm font-medium">
          <span>{t("budget")}</span>
          <div className="flex items-center gap-1 rounded-2xl border border-sand bg-white px-3 py-2.5" dir="ltr">
            <span className="text-muted">$</span>
            <input
              inputMode="decimal"
              aria-label={t("budget")}
              value={budget}
              onChange={(event) => setBudget(event.target.value.replace(/[^\d.]/g, ""))}
              className="w-full bg-transparent font-semibold outline-none"
            />
          </div>
        </label>
      </div>
      {avoid.length ? (
        <p className="mt-2 text-xs text-muted">
          {t("avoid")}: {avoid.map((allergen) => t(allergenLabel[allergen])).join("، ")}
        </p>
      ) : null}
      <Button className="mt-4 w-full" loading={busy} onClick={ask}>
        <Sparkles className="size-4" />
        {result ? t("tryAnother") : t("buildMyOrder")}
      </Button>
      {error ? <p className="mt-3 rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
      {result ? (
        <div className="mt-4 space-y-3 rounded-3xl bg-white p-4">
          <p className="text-sm text-muted">{pick(result.note)}</p>
          <ul className="divide-y divide-sand">
            {result.lines.map((line) => {
              const item = restaurant.items.find((candidate) => candidate.id === line.itemId);
              return item ? (
                <li key={line.itemId} className="flex items-center gap-3 py-2">
                  <DishPhoto item={item} emojiClassName="text-2xl" className="size-11 shrink-0 rounded-xl" />
                  <span className="flex-1 text-sm font-medium">
                    {line.quantity} × {pick(item.name)}
                  </span>
                  <Money value={unitPriceFor(item, line.optionIds) * line.quantity} showLbp={false} className="text-sm" />
                </li>
              ) : null;
            })}
          </ul>
          <div className="flex items-center justify-between border-t border-sand pt-3 font-bold">
            <span>{t("total")}</span>
            <Money value={result.total} rate={restaurant.lbpRate} className="items-end" />
          </div>
          {has("ordering") ? (
            <Button className="w-full" onClick={addAll}>
              {t("addAllToOrder")}
            </Button>
          ) : (
            <p className="text-center text-xs text-muted">{t("askStaffToOrder")}</p>
          )}
        </div>
      ) : null}
    </Sheet>
  );
}

// ---------- Taste profile ----------

/** "Because you liked X": dishes close to what this phone ordered before, not yet tried. */
export function useTastePicks(): { because: MenuItem; items: MenuItem[] } | null {
  const { slug, restaurant } = useGuest();
  const [history] = useState(() => tasteHistory.get(slug));
  if (history.length === 0) {
    return null;
  }
  const counts = new Map<string, number>();
  for (const id of history) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const favouriteId = [...counts].sort((first, second) => second[1] - first[1])[0][0];
  const because = restaurant.items.find((item) => item.id === favouriteId);
  if (!because) {
    return null;
  }
  const tried = new Set(history);
  const candidates = restaurant.items.filter((item) => item.available && !tried.has(item.id));
  const items = [
    ...candidates.filter((item) => item.categoryId === because.categoryId),
    ...candidates.filter((item) => item.categoryId !== because.categoryId && item.popular),
  ].slice(0, 6);
  return items.length ? { because, items } : null;
}

// ---------- Dish details ----------

export function ItemDetails({ item }: { item: MenuItem }) {
  const { t, pick } = useLocale();
  const { restaurant } = useGuest();
  const combo = (item.comboItemIds ?? []).map((id) => restaurant.items.find((candidate) => candidate.id === id)).filter(Boolean) as MenuItem[];
  const story = item.story ? pick(item.story) : "";
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {item.prepMinutes ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-muted">
            <Clock className="size-3" />
            {fill(t("aboutMinutes"), { minutes: item.prepMinutes })}
          </span>
        ) : null}
        {(item.allergens ?? []).map((allergen) => (
          <span key={allergen} className="rounded-full bg-terracotta-soft px-2 py-0.5 font-medium text-terracotta">
            {t("contains")} {t(allergenLabel[allergen])}
          </span>
        ))}
      </div>
      {combo.length ? (
        <div className="rounded-2xl bg-white p-3">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
            <Layers className="size-4 text-cedar" />
            {t("comboIncludes")}
          </p>
          <ul className="flex flex-wrap gap-2">
            {combo.map((entry) => (
              <li key={entry.id} className="inline-flex items-center gap-1.5 rounded-full bg-sand/60 px-2.5 py-1 text-xs">
                <span aria-hidden>{entry.emoji}</span>
                {pick(entry.name)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {story ? (
        <div className="rounded-2xl border border-gold/40 bg-gold/10 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
            <ChefHat className="size-4" />
            {t("chefStory")}
          </p>
          <p className="text-sm leading-relaxed">{story}</p>
        </div>
      ) : null}
      {item.videoUrl ? (
        <video src={item.videoUrl} controls playsInline preload="none" className="aspect-video w-full rounded-2xl bg-ink" aria-label={t("dishVideo")} />
      ) : null}
    </div>
  );
}

/** For a sold-out item: leave a name and phone to get a WhatsApp when it is back. */
export function StockAlertForm({ item }: { item: MenuItem }) {
  const { t, locale } = useLocale();
  const { slug } = useGuest();
  const [name, setName] = useState(() => guestName.get());
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/restaurants/${slug}/stock-alerts`, { method: "POST", body: { itemId: item.id, name, phone, locale } });
      guestName.set(name);
      setDone(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return <p className="mt-5 rounded-2xl bg-cedar-soft p-4 text-center text-sm font-semibold text-cedar">{t("stockAlertSaved")}</p>;
  }
  return (
    <div className="mt-5 space-y-2 rounded-2xl bg-white p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <BellPlus className="size-4 text-cedar" />
        {t("notifyWhenBack")}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder={t("yourName")} aria-label={t("yourName")} className="rounded-xl border border-sand px-3 py-2 text-sm outline-none focus:border-cedar" />
        <input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="03 123 456" inputMode="tel" aria-label={t("phone")} dir="ltr" className="rounded-xl border border-sand px-3 py-2 text-sm outline-none focus:border-cedar" />
      </div>
      {error ? <p className="text-xs text-terracotta">{error}</p> : null}
      <Button className="w-full" loading={busy} disabled={!name.trim() || !phone.trim()} onClick={send}>
        {t("notifyMe")}
      </Button>
    </div>
  );
}

// ---------- Ordering with the table ----------

type TableCart = { lines: Array<{ id: string; guestId: string; guestName: string; itemId: string; quantity: number; optionIds: string[]; unitPrice: number; note?: string }>; total: number };

/** The table's shared cart, refreshed every few seconds while the menu is open. */
export function useTableCart(): { cart: TableCart; refresh: () => Promise<void> } {
  const { slug, table, has, preview } = useGuest();
  const [cart, setCart] = useState<TableCart>({ lines: [], total: 0 });
  const enabled = has("ordering") && !preview;
  const url = `/api/restaurants/${slug}/tables/${table}/cart`;
  const refresh = async () => {
    setCart(await api<TableCart>(url));
  };
  useEffect(() => {
    if (!enabled) {
      return;
    }
    const load = () =>
      api<TableCart>(url)
        .then(setCart)
        .catch(() => undefined);
    load();
    const interval = window.setInterval(load, 5000);
    return () => window.clearInterval(interval);
  }, [enabled, url]);
  return { cart, refresh };
}

/** Asks once for the guest's first name, so the table sees who ordered what. */
export function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useLocale();
  return (
    <label className="block text-sm font-semibold">
      {t("yourName")}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={30}
        placeholder={t("yourNamePlaceholder")}
        className="mt-2 w-full rounded-2xl border border-sand bg-white px-4 py-3 text-sm font-normal outline-none focus:border-cedar"
      />
    </label>
  );
}

export function TableCartBar({ cart, onOpen }: { cart: TableCart; onOpen: () => void }) {
  const { t } = useLocale();
  if (cart.lines.length === 0) {
    return null;
  }
  const people = new Set(cart.lines.map((line) => line.guestId)).size;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="mb-2 flex w-full items-center gap-3 rounded-2xl border border-cedar/30 bg-white px-4 py-3 text-start shadow"
    >
      <Users className="size-5 text-cedar" />
      <span className="flex-1 text-sm font-semibold">
        {t("tableOrder")} · {fill(t("peopleAdded"), { count: people })}
      </span>
      <Money value={cart.total} showLbp={false} className="text-sm font-bold" />
    </button>
  );
}

export function TableCartSheet({
  cart,
  refresh,
  onClose,
  onSent,
}: {
  cart: TableCart;
  refresh: () => Promise<void>;
  onClose: () => void;
  onSent: (result: { bill: BillView; order: Order }) => void;
}) {
  const { t, pick } = useLocale();
  const { slug, table, restaurant } = useGuest();
  const venue = useOrderVenue();
  const whatsapp = useWhatsappHandover();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const me = deviceId();
  const byPerson = new Map<string, TableCart["lines"]>();
  for (const line of cart.lines) {
    byPerson.set(line.guestName, [...(byPerson.get(line.guestName) ?? []), line]);
  }

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  const url = `/api/restaurants/${slug}/tables/${table}/cart/send`;
  const rememberMine = () => {
    const mine = cart.lines.filter((line) => line.guestId === me);
    tasteHistory.add(slug, mine.map((line) => line.itemId));
    rememberOrder(restaurant, mine);
  };

  if (whatsapp.handover) {
    return (
      <Sheet onClose={onClose} label={t("tableOrder")}>
        <WhatsappSentPanel handover={whatsapp.handover} onClose={onClose} />
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} label={t("tableOrder")}>
      <SheetTitle icon={<Users className="size-5 text-cedar" />} title={t("tableOrder")} onClose={onClose} />
      <p className="mb-3 text-sm text-muted">{t("tableOrderHint")}</p>
      {cart.lines.length === 0 ? <p className="py-8 text-center text-muted">{t("emptyOrder")}</p> : null}
      <div className="space-y-3">
        {[...byPerson].map(([person, lines]) => (
          <div key={person} className="rounded-2xl bg-white p-3">
            <p className="mb-1 text-sm font-bold">{person}</p>
            <ul className="divide-y divide-sand">
              {lines.map((line) => {
                const item = restaurant.items.find((candidate) => candidate.id === line.itemId);
                return (
                  <li key={line.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="flex-1">
                      {line.quantity} × {item ? pick(item.name) : line.itemId}
                    </span>
                    <Money value={line.unitPrice * line.quantity} showLbp={false} />
                    {line.guestId === me ? (
                      <button
                        type="button"
                        aria-label={t("remove")}
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            await api(`/api/restaurants/${slug}/tables/${table}/cart?line=${line.id}&guest=${me}`, { method: "DELETE" });
                            forgetDish(slug, line);
                            await refresh();
                          })
                        }
                        className="rounded-full p-1 text-terracotta hover:bg-terracotta-soft"
                      >
                        <Trash2 className="size-4" />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {cart.lines.length ? (
        <>
          <div className="mt-4 flex items-center justify-between border-t border-sand pt-3 font-bold">
            <span>{t("total")}</span>
            <Money value={cart.total} rate={restaurant.lbpRate} className="items-end" />
          </div>
          {error ? <p className="mt-3 rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
          {whatsappOrdering(venue.options) ? (
            <WhatsappSendButton
              venue={venue}
              dishes={cart.lines}
              clientId={whatsapp.clientId}
              onOpen={(link) => whatsapp.start(link, url, { lineIds: cart.lines.map((line) => line.id) }, rememberMine, () => void refresh())}
            />
          ) : (
            <Button
              className="mt-4 w-full"
              loading={busy}
              onClick={() =>
                run(async () => {
                  const result = await api<{ bill: BillView; order: Order }>(url, { method: "POST" });
                  rememberMine();
                  await refresh();
                  onSent(result);
                })
              }
            >
              {t("sendAllToKitchen")}
            </Button>
          )}
        </>
      ) : null}
    </Sheet>
  );
}

// ---------- Barcode ----------

type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };

/** Scans a product barcode with the camera, where the browser can (Chrome on Android, recent Safari). */
export function BarcodeScanButton({ onCode }: { onCode: (code: string) => void }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const [supported] = useState(() => typeof window !== "undefined" && "BarcodeDetector" in window);
  if (!supported) {
    return null;
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t("scanBarcode")} className="text-muted hover:text-ink">
        <ScanLine className="size-4" />
      </button>
      {open ? (
        <BarcodeSheet
          onClose={() => setOpen(false)}
          onCode={(code) => {
            onCode(code);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function BarcodeSheet({ onClose, onCode }: { onClose: () => void; onCode: (code: string) => void }) {
  const { t } = useLocale();
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  });

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    const Constructor = (window as unknown as { BarcodeDetector: new (options: { formats: string[] }) => Detector }).BarcodeDetector;
    const detector = new Constructor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
    const scan = async () => {
      if (stopped || !video.current) {
        return;
      }
      try {
        const codes = await detector.detect(video.current);
        if (codes[0]?.rawValue) {
          onCodeRef.current(codes[0].rawValue);
          return;
        }
      } catch {
        // The frame was not ready; try the next one.
      }
      window.setTimeout(scan, 300);
    };
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((media) => {
        stream = media;
        if (video.current) {
          video.current.srcObject = media;
          void video.current.play();
          void scan();
        }
      })
      .catch(() => setError(t("cameraBlocked")));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [t]);

  return (
    <Sheet onClose={onClose} label={t("scanBarcode")}>
      <SheetTitle icon={<ScanLine className="size-5" />} title={t("scanBarcode")} onClose={onClose} />
      {error ? <p className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
      <video ref={video} muted playsInline className="aspect-[4/3] w-full rounded-2xl bg-ink object-cover" />
      <p className="mt-2 text-center text-xs text-muted">{t("scanHint")}</p>
    </Sheet>
  );
}
