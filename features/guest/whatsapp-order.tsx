"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill } from "@/lib/i18n";
import { unitPriceFor } from "@/lib/menu";
import type { PublicEntity } from "@/lib/types";
import { whatsappCode, whatsappOrdering, whatsappOrderLink, type WhatsappOrderLine } from "@/lib/whatsapp-order";
import { isOffline, offlineQueue } from "./device";
import { useGuest } from "./guest-context";

/*
 * "Send order on WhatsApp" (see lib/whatsapp-order.ts). The message is written on the phone, so the button is a
 * plain link: WhatsApp opens on the tap itself, with no pop-up to block and no wait for our server. The order is
 * noted on the orders board in the background.
 */

/** The business as it is right now, so the message has today's prices, stock and number. Only fetched for WhatsApp ordering. */
export function useOrderVenue(): PublicEntity {
  const { slug, restaurant } = useGuest();
  const [latest, setLatest] = useState<PublicEntity | null>(null);
  const viaWhatsapp = whatsappOrdering(restaurant.options);
  useEffect(() => {
    if (viaWhatsapp) {
      // With no connection the menu already on the phone does the job: WhatsApp sends the message later by itself.
      api<PublicEntity>(`/api/restaurants/${slug}`)
        .then(setLatest)
        .catch(() => undefined);
    }
  }, [slug, viaWhatsapp]);
  return latest ?? restaurant;
}

type ChosenDish = { itemId: string; quantity: number; optionIds: string[]; note?: string; unitPrice: number; guestName?: string };

/** Each dish at its current price, and the ones that sold out since they were added. */
export function checkDishes<T extends ChosenDish>(venue: PublicEntity, dishes: T[]): { dishes: T[]; soldOut: T[] } {
  const find = (dish: T) => venue.items.find((item) => item.id === dish.itemId);
  return {
    dishes: dishes.map((dish) => {
      const item = find(dish);
      return item ? { ...dish, unitPrice: unitPriceFor(item, dish.optionIds) } : dish;
    }),
    soldOut: dishes.filter((dish) => !find(dish)?.available),
  };
}

function messageLines(venue: PublicEntity, dishes: ChosenDish[]): WhatsappOrderLine[] {
  return dishes.flatMap((dish) => {
    const item = venue.items.find((candidate) => candidate.id === dish.itemId);
    if (!item) {
      return [];
    }
    const modifiers = (item.modifierGroups ?? [])
      .flatMap((group) => group.options)
      .filter((option) => dish.optionIds.includes(option.id))
      .map((option) => option.name);
    return [{ name: item.name, modifiers, unitPrice: dish.unitPrice, quantity: dish.quantity, note: dish.note, guestName: dish.guestName }];
  });
}

export type WhatsappHandover = { link: string; problem: string | null };

/** Follows one order from the tap on. `handover` is set once WhatsApp was opened. */
export function useWhatsappHandover() {
  const { t } = useLocale();
  const [handover, setHandover] = useState<WhatsappHandover | null>(null);
  // The same id goes with every resend, and gives the order the code written in the message.
  const [clientId] = useState(() => crypto.randomUUID());

  const start = (link: string, url: string, body: Record<string, unknown>, onOpened: () => void, onRecorded?: () => void) => {
    const order = { ...body, via: "whatsapp", clientId };
    api(url, { method: "POST", body: order, keepalive: true }).then(onRecorded, (caught: unknown) => {
      if (isOffline(caught)) {
        offlineQueue.add({ url, body: order });
      } else {
        setHandover({ link, problem: caught instanceof Error ? caught.message : t("somethingWrong") });
      }
    });
    // After the tap is over: taking the link off the screen during it could stop WhatsApp from opening.
    window.setTimeout(() => {
      setHandover((current) => current ?? { link, problem: null });
      onOpened();
    }, 0);
  };
  return { handover, clientId, start };
}

/** The cart's main button where orders go through WhatsApp. `blocker`: why it can't be sent yet. */
export function WhatsappSendButton({
  venue,
  dishes,
  clientId,
  blocker,
  onOpen,
}: {
  venue: PublicEntity;
  dishes: ChosenDish[];
  clientId: string;
  blocker?: string | null;
  onOpen: (link: string) => void;
}) {
  const { t, locale } = useLocale();
  const { table, words } = useGuest();
  if (blocker) {
    return (
      <>
        <Button className="mt-4 w-full" disabled>
          <MessageCircle className="size-5" />
          {t("sendOrderWhatsapp")}
        </Button>
        <p className="mt-2 text-center text-sm font-semibold text-terracotta">{blocker}</p>
      </>
    );
  }
  const link = whatsappOrderLink(venue.options.whatsapp ?? "", {
    place: venue.name,
    spot: words.spot,
    table,
    lines: messageLines(venue, dishes),
    lbpRate: venue.lbpRate,
    code: whatsappCode(clientId),
    locale,
  });
  return (
    <>
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        onClick={() => onOpen(link)}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-cedar px-5 py-3 text-sm font-semibold text-white transition hover:bg-cedar-dark active:scale-[0.98]"
      >
        <MessageCircle className="size-5" />
        {t("sendOrderWhatsapp")}
      </a>
      <p className="mt-2 text-center text-xs text-muted">{t("sendOrderWhatsappHint")}</p>
    </>
  );
}

/** After WhatsApp opened: the order only reaches the business once the guest presses send there. */
export function WhatsappSentPanel({ handover, onClose }: { handover: WhatsappHandover; onClose: () => void }) {
  const { t, pick } = useLocale();
  const { restaurant } = useGuest();
  return (
    <div className="flex flex-col items-center gap-3 py-6 text-center">
      <MessageCircle className="size-14 text-cedar" />
      <p className="text-lg font-bold">{t("whatsappLastStep")}</p>
      <p className="text-sm text-muted">{fill(t("whatsappLastStepHint"), { place: pick(restaurant.name) })}</p>
      {handover.problem ? (
        <p role="alert" className="w-full rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">
          {t("whatsappProblem")} {handover.problem}
        </p>
      ) : null}
      <a
        href={handover.link}
        target="_blank"
        rel="noreferrer"
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-cedar px-5 py-3 text-sm font-semibold text-white hover:bg-cedar-dark"
      >
        <MessageCircle className="size-5" />
        {t("openWhatsappAgain")}
      </a>
      <Button variant="secondary" className="w-full" onClick={onClose}>
        {t("viewMenu")}
      </Button>
    </div>
  );
}
