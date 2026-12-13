"use client";

import type { MenuItem } from "@/lib/types";
import { cn } from "./ui";

/** The dish's real photo, or its emoji on a sand tile until a photo is uploaded. */
export function DishPhoto({
  item,
  className,
  emojiClassName = "text-4xl",
  eager = false,
}: {
  item: Pick<MenuItem, "photo" | "emoji" | "name">;
  className?: string;
  emojiClassName?: string;
  eager?: boolean;
}) {
  if (!item.photo) {
    return (
      <span aria-hidden className={cn("grid place-items-center bg-sand/60", emojiClassName, className)}>
        {item.emoji}
      </span>
    );
  }
  return (
    // Plain <img>: photos come from the restaurant's own uploads and are already sized for the menu.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={item.photo.url}
      alt={item.name.en}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cn("bg-sand/60 object-cover", className)}
    />
  );
}

/** "Photo: author · licence" line for photos whose licence asks for credit. */
export function PhotoCredit({ item, className }: { item: Pick<MenuItem, "photo">; className?: string }) {
  const credit = item.photo?.credit;
  if (!credit) {
    return null;
  }
  return (
    <a href={credit.source} target="_blank" rel="noreferrer" className={cn("block truncate text-[10px] text-muted hover:underline", className)} dir="ltr">
      Photo: {credit.author} · {credit.license}
    </a>
  );
}

/** "3D scan: author · licence" line for scans whose licence asks for credit (shown in the 3D view). */
export function ModelCredit({ item, className }: { item: Pick<MenuItem, "model3d">; className?: string }) {
  const credit = item.model3d?.credit;
  if (!credit) {
    return null;
  }
  return (
    <a href={credit.source} target="_blank" rel="noreferrer" className={cn("block truncate text-[10px] text-muted hover:underline", className)} dir="ltr">
      3D scan: {credit.author} · {credit.license}
    </a>
  );
}
