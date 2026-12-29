"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { DishPhoto, ModelCredit, PhotoCredit } from "@/components/dish-photo";
import { useLocale } from "@/components/locale-provider";
import { DishModel } from "@/components/model-viewer";
import { LanguageToggle, Money } from "@/components/ui";
import { basePrice } from "@/lib/menu";
import { recommendedItems, showcaseItems, signatureItem } from "@/lib/showcase";
import type { MenuItem } from "@/lib/types";
import { useGuest } from "./guest-context";
import { CallWaiterButton } from "./service";
import { WifiButton } from "./wifi";

/** Where a dish opens: its sheet on the menu (sizes, 3D, add to order). */
const dishHref = (basePath: string, item: MenuItem) => `${basePath}/menu?item=${encodeURIComponent(item.id)}`;

/**
 * The first screen a guest sees: the business's logo in a circle with its dishes turning around it,
 * its name, and the menu button, all inside the first screen. Under it, a cue to scroll for the
 * speciality of the house and the recommended dishes.
 */
export function GuestOpening() {
  const { t, pick } = useLocale();
  const { restaurant, table, basePath, has, words } = useGuest();
  const { brand } = restaurant;
  const ring = showcaseItems(restaurant);
  const signature = signatureItem(restaurant);
  const hasSpecials = Boolean(signature) || recommendedItems(restaurant, signature).length > 0;

  const toSpecials = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("specials")?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  return (
    <section className="relative isolate flex min-h-[calc(100svh-var(--demo-bar,0rem))] flex-col overflow-hidden rounded-b-[2.5rem] bg-cedar px-5 pb-6 pt-4 text-white">
      {brand.cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={brand.cover} alt="" className="absolute inset-0 -z-10 size-full object-cover opacity-15" />
      ) : null}
      <div aria-hidden className="pointer-events-none absolute start-1/2 top-1/3 -z-10 size-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold/25 blur-3xl rtl:translate-x-1/2" />

      <div className="flex items-center justify-between gap-2">
        <span className="whitespace-nowrap rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
          {pick(words.spot)} {table}
        </span>
        <div className="flex items-center gap-2">
          <WifiButton />
          {has("table_service") ? <CallWaiterButton short={restaurant.wifi} /> : null}
          <LanguageToggle onDark />
        </div>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-4">
        <div className="orbit">
          <div className="orbit-ring" aria-hidden>
            {ring.map((item, index) => (
              <div
                key={item.id}
                className="orbit-slot"
                style={{ "--a": `${(index * 360) / ring.length}deg`, "--d": `${0.35 + index * 0.09}s` } as CSSProperties}
              >
                <div className="orbit-upright">
                  {item.cutout ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.cutout} alt="" decoding="async" className="size-full object-contain drop-shadow-xl" />
                  ) : (
                    <DishPhoto item={item} eager className="block size-full rounded-full ring-2 ring-white/70" emojiClassName="text-3xl" />
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="orbit-logo grid place-items-center overflow-hidden rounded-full bg-cream shadow-2xl ring-4 ring-gold">
            {brand.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={brand.logo} alt={pick(restaurant.name)} className="size-[88%] rounded-full object-contain" />
            ) : (
              <span className="font-display text-4xl font-bold text-cedar">{pick(restaurant.name).slice(0, 1)}</span>
            )}
          </div>
        </div>
        <div className="text-center">
          <h1 className="font-display text-3xl font-bold">{pick(restaurant.name)}</h1>
          {pick(restaurant.tagline) ? <p className="mt-1 text-sm text-white/80">{pick(restaurant.tagline)}</p> : null}
        </div>
      </div>

      <Link
        href={`${basePath}/menu`}
        className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gold px-6 py-3.5 font-semibold text-on-gold shadow-lg transition active:scale-[0.98]"
      >
        {t("viewFullMenu")}
        <ArrowRight className="size-4 rtl:rotate-180" />
      </Link>
      {hasSpecials ? (
        <button
          type="button"
          onClick={toSpecials}
          className="mt-2 inline-flex min-h-11 items-center justify-center gap-1.5 self-center px-3 text-sm text-white/80"
        >
          <ChevronDown className="size-4 motion-safe:animate-bounce" />
          {t("scrollForSpecials")}
        </button>
      ) : null}
    </section>
  );
}

/** Under the opening: the speciality of the house (in 3D when it has a model) and the recommended dishes. */
export function HouseSpecials() {
  const { t, pick } = useLocale();
  const { restaurant, basePath } = useGuest();
  const signature = signatureItem(restaurant);
  const recommended = recommendedItems(restaurant, signature);
  if (!signature && !recommended.length) {
    return null;
  }

  return (
    <section id="specials" className="scroll-mt-4 space-y-8 px-5 pt-8">
      {signature ? (
        <article className="overflow-hidden rounded-3xl border border-sand bg-white shadow-sm">
          <p className="px-5 pt-5 text-xs font-semibold uppercase tracking-widest text-muted">{t("houseSpeciality")}</p>
          <div className="relative aspect-square w-full">
            {signature.model3d ? (
              <DishModel
                src={signature.model3d.glb}
                iosSrc={signature.model3d.usdz}
                poster={signature.cutout ?? signature.photo?.url}
                alt={pick(signature.name)}
                lazy
                className="block size-full"
              />
            ) : signature.cutout ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={signature.cutout} alt={pick(signature.name)} loading="lazy" className="size-full object-contain p-8" />
            ) : (
              <DishPhoto item={signature} className="block size-full" emojiClassName="text-8xl" />
            )}
          </div>
          <div className="space-y-2 px-5 pb-5">
            <h2 className="font-display text-2xl font-bold">{pick(signature.name)}</h2>
            {pick(signature.description) ? <p className="line-clamp-2 text-sm text-muted">{pick(signature.description)}</p> : null}
            <div className="flex items-center justify-between gap-3 pt-1">
              <Money value={basePrice(signature)} showLbp={false} className="text-lg font-bold" />
              <Link
                href={dishHref(basePath, signature)}
                className="inline-flex min-h-11 items-center rounded-full border border-cedar px-4 text-sm font-semibold text-cedar transition active:scale-[0.97]"
              >
                {t("seeTheDish")}
              </Link>
            </div>
            {signature.model3d ? <ModelCredit item={signature} className="text-[11px]" /> : <PhotoCredit item={signature} className="text-[11px]" />}
          </div>
        </article>
      ) : null}

      {recommended.length ? (
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted">{t("recommended")}</p>
          <h2 className="mt-1 font-display text-2xl font-bold">{t("startWithThese")}</h2>
          <div className="snap-row -mx-5 mt-3 flex gap-3 overflow-x-auto px-5 pb-2">
            {recommended.map((item) => (
              <Link key={item.id} href={dishHref(basePath, item)} className="w-36 shrink-0 transition active:scale-[0.97]">
                <DishPhoto item={item} className="block aspect-square w-full rounded-3xl" emojiClassName="text-4xl" />
                <span className="mt-2 block truncate text-sm font-semibold">{pick(item.name)}</span>
                <Money value={basePrice(item)} showLbp={false} className="text-xs font-bold" />
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
