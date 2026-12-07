"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CalendarCheck, Gift, ShoppingBag, Stamp, Ticket, Trash2, Wallet } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { fill, type TranslationKey } from "@/lib/i18n";
import type { PublicGiftCard } from "@/lib/types";
import { wallet, type WalletEntry } from "@/features/guest/device";
import { PlatformShell } from "./platform-shell";

const kindIcon = { reward: Ticket, gift: Gift, stamps: Stamp, booking: CalendarCheck, pickup: ShoppingBag } as const;
const kindLabel: Record<WalletEntry["kind"], TranslationKey> = {
  reward: "walletReward",
  gift: "walletGift",
  stamps: "walletStamps",
  booking: "walletBooking",
  pickup: "walletPickup",
};
const walletChange = "tawla-wallet-change";

/** Reward codes saved by the rewards card (tawla-rewards:<slug>), shown in the wallet too. */
function savedRewardCodes(): WalletEntry[] {
  const entries: WalletEntry[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (!key?.startsWith("tawla-rewards:")) {
      continue;
    }
    try {
      const saved = JSON.parse(window.localStorage.getItem(key) ?? "{}") as { codes?: string[] };
      const slug = key.slice("tawla-rewards:".length);
      for (const code of saved.codes ?? []) {
        entries.push({ slug, business: { ar: slug, en: slug }, kind: "reward", code, label: code, href: `/r/${slug}/t/1`, savedAt: "" });
      }
    } catch {
      // A damaged entry is skipped.
    }
  }
  return entries;
}

function readAll(): string {
  const own = wallet.get();
  const extra = savedRewardCodes().filter((entry) => !own.some((existing) => existing.code === entry.code));
  return JSON.stringify([...own, ...extra]);
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(walletChange, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(walletChange, onChange);
  };
}

/** Everything this phone collected across businesses: rewards, gift cards, stamp cards, bookings, pick-ups. */
export function WalletScreen() {
  const { t, pick } = useLocale();
  const raw = useSyncExternalStore(subscribe, readAll, () => "[]");
  const entries = JSON.parse(raw) as WalletEntry[];
  const [balances, setBalances] = useState<Record<string, number>>({});
  const giftKey = entries
    .filter((entry) => entry.kind === "gift")
    .map((entry) => `${entry.slug}/${entry.code}`)
    .join(",");

  useEffect(() => {
    for (const pair of giftKey ? giftKey.split(",") : []) {
      const [slug, code] = pair.split("/");
      api<{ gift: PublicGiftCard }>(`/api/restaurants/${slug}/gifts/${code}`)
        .then(({ gift }) => setBalances((current) => ({ ...current, [code]: gift.balance })))
        .catch(() => undefined);
    }
  }, [giftKey]);

  return (
    <PlatformShell title={t("walletTitle")} subtitle={t("walletHint")}>
      {entries.length === 0 ? (
        <Card className="space-y-3 py-10 text-center">
          <Wallet className="mx-auto size-12 text-muted" />
          <p className="text-muted">{t("walletEmpty")}</p>
          <Link href="/discover" className="font-semibold text-cedar underline">
            {t("discoverTitle")}
          </Link>
        </Card>
      ) : null}
      {entries.map((entry) => {
        const Icon = kindIcon[entry.kind];
        const balance = balances[entry.code];
        const progress = entry.progress;
        const inner = (
          <>
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-cedar-soft text-cedar">
              <Icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                {t(kindLabel[entry.kind])} · {pick(entry.business)}
              </p>
              <p className="truncate font-semibold">{entry.label}</p>
              {progress ? (
                <div className="mt-1.5 flex gap-1">
                  {Array.from({ length: progress.needed }, (_, index) => (
                    <span key={index} className={cn("size-3 rounded-full", index < progress.stamps ? "bg-gold" : "bg-sand")} />
                  ))}
                </div>
              ) : null}
              {balance !== undefined ? <p className="text-sm text-cedar">{fill(t("giftBalance"), { amount: `$${balance}` })}</p> : null}
            </div>
            <span className="font-mono text-sm font-bold tracking-wider" dir="ltr">
              {entry.code}
            </span>
          </>
        );
        return (
          <div key={`${entry.slug}-${entry.kind}-${entry.code}`} className="flex items-center gap-2">
            {entry.href ? (
              <Link href={entry.href} className="flex min-w-0 flex-1 items-center gap-3 rounded-3xl border border-sand bg-white p-3 hover:border-cedar">
                {inner}
              </Link>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-3 rounded-3xl border border-sand bg-white p-3">{inner}</div>
            )}
            {entry.savedAt ? (
              <button
                type="button"
                aria-label={t("removeFromWallet")}
                onClick={() => {
                  wallet.remove(entry);
                  window.dispatchEvent(new Event(walletChange));
                }}
                className="grid size-9 place-items-center rounded-full text-muted hover:bg-sand"
              >
                <Trash2 className="size-4" />
              </button>
            ) : null}
          </div>
        );
      })}
    </PlatformShell>
  );
}
