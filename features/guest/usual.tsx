"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { History, X } from "lucide-react";
import { DishPhoto } from "@/components/dish-photo";
import { useLocale } from "@/components/locale-provider";
import { Button, Money } from "@/components/ui";
import type { TakeawayCart } from "@/features/venue/takeaway-cart";
import { api } from "@/lib/api-client";
import { formatUsd } from "@/lib/format";
import { fill } from "@/lib/i18n";
import type { Allergen, LocalizedText, PublicEntity } from "@/lib/types";
import { checkUsual, type Usual, type UsualLine } from "@/lib/usual";
import { whatsappOrdering } from "@/lib/whatsapp-order";
import { avoidList, deviceId, guestName } from "./device";
import { cartLineKey, useGuest, type CartLine } from "./guest-context";
import { Sheet } from "./menu-extras";
import { forgetOrder, noteOrder, useLastOrder } from "./usual-memory";
import { useWhatsappHandover, WhatsappSendButton, WhatsappSentPanel } from "./whatsapp-order";

/*
 * "Your usual": a returning guest sees what they had last time and orders it again in one tap. Where orders go
 * through WhatsApp that tap opens WhatsApp with the order written out, and the guest presses send there. Everywhere
 * else, and whenever something on the menu changed since, the tap fills the cart and opens it: nothing reaches a
 * kitchen before the guest has seen it.
 */

/** Dishes listed on the card. A longer order is always looked over in the cart first. */
const SHOWN_LINES = 4;

/** The last order against the menu of this moment. `venue`: today's prices and stock, undefined while they load, null when they can't be. */
function useUsual(entity: PublicEntity, avoid: Allergen[], enabled: boolean): { usual: Usual | null; venue: PublicEntity | null | undefined } {
  const { slug } = entity;
  const order = useLastOrder(slug, enabled);
  const [venue, setVenue] = useState<PublicEntity | null | undefined>(undefined);
  const wanted = order !== null;
  useEffect(() => {
    if (!wanted) {
      return;
    }
    const load = () => {
      if (document.visibilityState === "visible") {
        api<PublicEntity>(`/api/restaurants/${slug}`)
          .then(setVenue)
          .catch(() => setVenue(null));
      }
    };
    load();
    document.addEventListener("visibilitychange", load);
    return () => document.removeEventListener("visibilitychange", load);
  }, [slug, wanted]);
  const usual = useMemo(() => {
    const checked = order ? checkUsual(venue ?? entity, order, avoid) : null;
    return checked?.lines.length ? checked : null;
  }, [order, venue, entity, avoid]);
  return { usual, venue };
}

/** Keeps a price's $ in front of it inside an Arabic sentence. */
const ltr = (text: string): string => `\u2066${text}\u2069`;

const toCartLine = ({ itemId, quantity, optionIds, note, unitPrice }: UsualLine): Omit<CartLine, "key"> => ({ itemId, quantity, optionIds, note, unitPrice });

/** At the table: `tableIsOrdering` when dishes are waiting in the table's shared order. */
export function TableUsual({ avoid, tableIsOrdering, onReview }: { avoid: Allergen[]; tableIsOrdering: boolean; onReview: () => void }) {
  // Each order on WhatsApp has its own id, so the card starts afresh once one is done.
  const [round, setRound] = useState(0);
  return <TableUsualCard key={round} avoid={avoid} tableIsOrdering={tableIsOrdering} onReview={onReview} onDone={() => setRound(round + 1)} />;
}

function TableUsualCard({ avoid, tableIsOrdering, onReview, onDone }: { avoid: Allergen[]; tableIsOrdering: boolean; onReview: () => void; onDone: () => void }) {
  const { t } = useLocale();
  const { restaurant, slug, table, has, preview, cart, addToCart } = useGuest();
  const { usual, venue } = useUsual(restaurant, avoid, has("ordering") && !preview);
  const whatsapp = useWhatsappHandover();

  if (whatsapp.handover) {
    return (
      <Sheet onClose={onDone} label={t("yourOrder")}>
        <WhatsappSentPanel handover={whatsapp.handover} onClose={onDone} />
      </Sheet>
    );
  }
  if (!usual) {
    return null;
  }

  const review = () => {
    usual.lines.forEach((line) => addToCart(toCartLine(line)));
    onReview();
  };
  // Straight to WhatsApp only when the card shows the whole order, exactly as it was, and there is no other order to join.
  const could = !usual.changed && usual.lines.length <= SHOWN_LINES && cart.length === 0 && !tableIsOrdering;
  const straight = could && venue && whatsappOrdering(venue.options);
  // The button waits for today's menu rather than changing under the guest's finger.
  const loading = could && venue === undefined && whatsappOrdering(restaurant.options);
  const dishes = usual.lines.map((line) => ({ ...toCartLine(line), guestId: deviceId(), guestName: guestName.get() || undefined }));

  return (
    <UsualCard entity={restaurant} usual={usual} cart={cart} onReview={review} onOpenCart={onReview} loading={loading} className="px-4 pt-5">
      {straight ? (
        <>
          <WhatsappSendButton
            venue={venue}
            dishes={dishes}
            clientId={whatsapp.clientId}
            onOpen={(link) => whatsapp.start(link, `/api/restaurants/${slug}/tables/${table}/orders`, { lines: dishes }, () => noteOrder(restaurant, dishes))}
          />
          <button type="button" onClick={review} className="mt-1 min-h-11 w-full text-sm font-semibold text-cedar">
            {t("changeUsual")}
          </button>
        </>
      ) : null}
    </UsualCard>
  );
}

/** On the menu link and the pick-up page: into the takeaway basket, then the usual checkout. */
export function TakeawayUsual({ entity, cart, onReview, className }: { entity: PublicEntity; cart: TakeawayCart; onReview: () => void; className?: string }) {
  const [avoid] = useState(() => avoidList.get());
  const { usual } = useUsual(entity, avoid, true);
  if (!usual) {
    return null;
  }
  const review = () => {
    cart.addAll(usual.lines.map(toCartLine));
    onReview();
  };
  return <UsualCard entity={entity} usual={usual} cart={cart.lines} onReview={review} onOpenCart={onReview} className={className} />;
}

function UsualCard({
  entity,
  usual,
  cart,
  onReview,
  onOpenCart,
  loading,
  className,
  children,
}: {
  entity: PublicEntity;
  usual: Usual;
  cart: CartLine[];
  /** Puts it in the cart and opens the cart. */
  onReview: () => void;
  onOpenCart: () => void;
  loading?: boolean;
  className?: string;
  /** Another way to order it, in place of the button. */
  children?: ReactNode;
}) {
  const { t, pick, locale } = useLocale();
  const shown = usual.lines.slice(0, SHOWN_LINES);
  const hidden = usual.lines.length - shown.length;
  // Tapped already: the button opens the cart rather than adding everything twice.
  const inCart = usual.lines.every((line) => (cart.find((candidate) => candidate.key === cartLineKey(line))?.quantity ?? 0) >= line.quantity);
  const date = new Date(usual.at).toLocaleDateString(locale === "ar" ? "ar-LB-u-nu-latn" : "en-GB", { day: "numeric", month: "long" });

  return (
    <section aria-label={t("yourUsual")} className={className}>
      <div className="rounded-3xl border border-cedar/30 bg-white p-4 shadow-sm">
        <div className="flex items-start gap-2">
          <History className="mt-1 size-5 shrink-0 text-cedar" />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-bold leading-tight">{t("yourUsual")}</h2>
            <p className="text-xs text-muted">{fill(t("usualFrom"), { date })}</p>
          </div>
          <button type="button" onClick={() => forgetOrder(entity.slug)} aria-label={t("forgetUsual")} className="-me-2 -mt-2 grid size-11 place-items-center rounded-full text-muted hover:bg-sand">
            <X className="size-4" />
          </button>
        </div>

        <ul className="mt-2 divide-y divide-sand">
          {shown.map((line) => {
            const options = (line.item.modifierGroups ?? []).flatMap((group) => group.options).filter((option) => line.optionIds.includes(option.id));
            const details = [...options.map((option) => pick(option.name)), line.note].filter(Boolean).join(" · ");
            return (
              <li key={cartLineKey(line)} className="flex items-center gap-3 py-2 text-sm">
                <DishPhoto item={entity.items.find((item) => item.id === line.itemId) ?? line.item} emojiClassName="text-xl" className="size-10 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug">
                    {line.quantity} × {pick(line.item.name)}
                  </p>
                  {details ? <p className="break-words text-xs text-muted">{details}</p> : null}
                </div>
                <span className="flex shrink-0 flex-col items-end">
                  <Money value={line.unitPrice * line.quantity} showLbp={false} className="font-semibold" />
                  {line.was !== undefined ? (
                    <span className="text-xs font-medium text-terracotta">{fill(t("usualWas"), { price: ltr(formatUsd(line.was * line.quantity)) })}</span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
        {hidden > 0 ? <p className="pb-1 text-xs font-semibold text-muted">{fill(t("usualMore"), { count: hidden })}</p> : null}

        <UsualChanges usual={usual} />

        <div className="mt-2 flex items-center justify-between border-t border-sand pt-3">
          <span className="text-sm font-semibold">{t("total")}</span>
          <Money value={usual.total} rate={entity.lbpRate} className="items-end font-bold" />
        </div>

        {children ?? (
          <>
            <Button className="mt-3 w-full" loading={loading} onClick={inCart ? onOpenCart : onReview}>
              {inCart ? t("viewOrder") : cart.length ? t("addUsualToOrder") : t("orderAgain")}
            </Button>
            {inCart ? null : <p className="mt-2 text-center text-xs text-muted">{t("orderAgainHint")}</p>}
          </>
        )}
      </div>
    </section>
  );
}

/** What is different from last time, before anything is ordered. */
function UsualChanges({ usual }: { usual: Usual }) {
  const { t, pick, locale } = useLocale();
  const names = (dishes: LocalizedText[]) => dishes.map(pick).join(locale === "ar" ? "، " : ", ");
  const notes = [
    usual.soldOut.length ? fill(t("usualSoldOut"), { dishes: names(usual.soldOut) }) : null,
    usual.removed.length ? fill(t("usualRemoved"), { dishes: names(usual.removed) }) : null,
    usual.avoided.length ? fill(t("usualAvoided"), { dishes: names(usual.avoided) }) : null,
    ...usual.lines.flatMap((line) =>
      line.swapped.map(({ from, to }) =>
        fill(t(from && to ? "usualSwapped" : from ? "usualOptionGone" : "usualOptionNew"), {
          dish: pick(line.item.name),
          from: from ? pick(from) : "",
          to: to ? pick(to) : "",
        }),
      ),
    ),
    usual.unlisted ? fill(t("allergensNotListed"), { count: usual.unlisted }) : null,
  ].filter((note) => note !== null);
  return notes.length ? (
    <ul className="mt-1 space-y-1 rounded-2xl bg-terracotta-soft p-3 text-xs font-medium text-terracotta">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  ) : null;
}
