"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import { Button, LanguageToggle, Logo, Spinner, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { brandStyle } from "@/lib/brand-style";
import type { FeatureKey, PublicEntity } from "@/lib/types";

/**
 * Frame of the business's public pages that are not tied to a table (book, gift card, pick-up,
 * prescription): loads the business, applies its brand, and shows its name and logo on top.
 */
export function VenueShell({
  slug,
  feature,
  title,
  children,
}: {
  slug: string;
  /** The page needs this plan feature; otherwise it says the service is not offered. */
  feature?: FeatureKey;
  title: string;
  children: (entity: PublicEntity) => ReactNode;
}) {
  const { t, pick } = useLocale();
  const [entity, setEntity] = useState<PublicEntity | null | undefined>(undefined);

  useEffect(() => {
    api<PublicEntity>(`/api/restaurants/${slug}`)
      .then(setEntity)
      .catch(() => setEntity(null));
  }, [slug]);

  const offered = entity && entity.access.status !== "suspended" && (!feature || entity.access.features.includes(feature));

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col bg-cream" style={entity ? brandStyle(entity.brand) : undefined}>
      <header className="relative overflow-hidden bg-cedar px-5 pb-6 pt-4 text-white">
        <div className="pointer-events-none absolute -end-16 -top-20 size-56 rounded-full bg-white/10" />
        <div className="relative flex items-center justify-between">
          <Link href="/discover" className="text-white/90">
            <Logo />
          </Link>
          <LanguageToggle className="border-white/30 bg-black/20 text-white hover:bg-black/30" />
        </div>
        <div className="relative mt-5 flex items-center gap-3">
          {entity?.brand.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={entity.brand.logo} alt="" className="size-12 rounded-2xl bg-white object-contain p-1" />
          ) : null}
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wider text-white/75">{entity ? pick(entity.name) : ""}</p>
            <h1 className="font-display text-2xl font-bold">{title}</h1>
          </div>
        </div>
      </header>
      {entity === undefined ? (
        <Spinner />
      ) : !entity ? (
        <p className="py-24 text-center text-muted">{t("businessNotFound")}</p>
      ) : !offered ? (
        <p className="px-8 py-24 text-center text-muted">{t("serviceNotOffered")}</p>
      ) : (
        <main className="flex flex-1 flex-col gap-4 p-4">{children(entity)}</main>
      )}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5 text-sm font-semibold">
      <span>{label}</span>
      {children}
      {hint ? <span className="block text-xs font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

export const fieldClass = "w-full rounded-2xl border border-sand bg-white px-4 py-3 text-sm font-normal outline-none focus:border-cedar";

/** A submit button with the request's error under it. */
export function SubmitRow({
  busy,
  disabled,
  label,
  error,
  hint,
  onClick,
}: {
  busy: boolean;
  disabled?: boolean;
  label: string;
  error: string | null;
  /** Why the button is greyed out, shown under it. */
  hint?: string | null;
  onClick: () => void;
}) {
  return (
    <>
      {error ? <p className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{error}</p> : null}
      <Button className="w-full py-3.5" loading={busy} disabled={disabled} onClick={onClick}>
        {label}
      </Button>
      {disabled && hint ? (
        <p role="status" className="text-center text-xs font-medium text-muted">
          {hint}
        </p>
      ) : null}
    </>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (value: T) => void }) {
  return (
    <div className="grid rounded-2xl border border-sand bg-white p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={cn("rounded-xl px-3 py-2 text-sm font-semibold transition", value === key ? "bg-cedar text-white" : "text-muted")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
