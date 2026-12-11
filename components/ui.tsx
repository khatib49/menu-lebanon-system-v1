"use client";

import { Languages, Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { formatLbp, formatUsd } from "@/lib/format";
import { useLocale } from "./locale-provider";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** `light`: a white button on a coloured background (headers, game overlays). */
  variant?: "primary" | "secondary" | "ghost" | "danger" | "light";
  loading?: boolean;
};

export function Button({ variant = "primary", loading, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-cedar text-white hover:bg-cedar-dark",
        variant === "secondary" && "border border-sand bg-white text-ink hover:bg-sand/50",
        variant === "ghost" && "text-ink hover:bg-sand/60",
        variant === "danger" && "bg-terracotta-soft text-terracotta hover:bg-terracotta hover:text-white",
        variant === "light" && "bg-white text-cedar shadow-sm hover:bg-white/90",
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/**
 * `onDark`: for photo or coloured headers. Kept as its own set of classes because `cn` only joins
 * strings, so passing a second background through `className` would clash with the default one.
 */
export function LanguageToggle({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  const { t, toggleLocale } = useLocale();
  return (
    <button
      type="button"
      onClick={toggleLocale}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
        onDark
          ? "border-white/30 bg-black/30 text-white backdrop-blur-sm hover:bg-black/40"
          : "border-sand bg-white/80 hover:bg-white",
        className,
      )}
    >
      <Languages className="size-3.5" />
      {t("language")}
    </button>
  );
}

/** USD amount with its Lebanese pound equivalent underneath. */
export function Money({
  value,
  rate,
  className,
  showLbp = true,
}: {
  value: number;
  rate?: number;
  className?: string;
  showLbp?: boolean;
}) {
  return (
    <span className={cn("inline-flex flex-col tabular-nums", className)} dir="ltr">
      <span>{formatUsd(value)}</span>
      {showLbp && rate ? <span className="text-[0.7em] font-normal text-muted">{formatLbp(value, rate)}</span> : null}
    </span>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-3xl border border-sand bg-white p-5 shadow-sm", className)}>{children}</div>;
}

export function Spinner() {
  const { t } = useLocale();
  return (
    <div className="flex flex-1 items-center justify-center gap-2 py-24 text-muted">
      <Loader2 className="size-5 animate-spin" />
      {t("loading")}
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-bold", className)}>
      <span className="grid size-8 place-items-center rounded-xl bg-cedar text-base text-white">ط</span>
      Tawla
    </span>
  );
}
