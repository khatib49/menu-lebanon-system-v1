"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ImagePlus, Loader2, Trash2, X } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { cn } from "@/components/ui";
import { upload } from "@/lib/api-client";
import type { LocalizedText } from "@/lib/types";

/** Small form building blocks shared by the owner and super admin screens. */

export const inputClass =
  "w-full rounded-xl border border-sand bg-white px-3 py-2.5 text-sm outline-none focus:border-cedar disabled:opacity-60";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block space-y-1.5 text-sm font-medium", className)}>
      <span>{label}</span>
      {children}
      {hint ? <span className="block text-xs font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

/** Arabic and English side by side. */
export function BilingualInput({
  label,
  value,
  onChange,
  multiline = false,
  maxLength = 120,
}: {
  label: string;
  value: LocalizedText;
  onChange: (value: LocalizedText) => void;
  multiline?: boolean;
  maxLength?: number;
}) {
  const Tag = multiline ? "textarea" : "input";
  return (
    <fieldset className="space-y-1.5 text-sm font-medium">
      <legend className="mb-1.5">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["ar", "en"] as const).map((lang) => (
          <Tag
            key={lang}
            aria-label={`${label} (${lang === "ar" ? "العربية" : "English"})`}
            placeholder={lang === "ar" ? "العربية" : "English"}
            dir={lang === "ar" ? "rtl" : "ltr"}
            maxLength={maxLength}
            rows={multiline ? 2 : undefined}
            value={value[lang]}
            onChange={(event) => onChange({ ...value, [lang]: event.target.value })}
            className={cn(inputClass, multiline && "resize-none")}
          />
        ))}
      </div>
    </fieldset>
  );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50", checked ? "bg-cedar" : "bg-sand")}
      >
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "start-[22px]" : "start-0.5")} />
      </button>
      <span>{label}</span>
    </label>
  );
}

/** Uploads an image to the business and returns its URL; shows the current image with change / remove. */
export function ImageField({
  slug,
  value,
  onChange,
  label,
  aspect = "aspect-video",
  contain = false,
}: {
  slug: string;
  value?: string;
  onChange: (url: string | undefined) => void;
  label: string;
  aspect?: string;
  contain?: boolean;
}) {
  const { t } = useLocale();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const { url } = await upload<{ url: string }>(`/api/restaurants/${slug}/uploads`, form);
      onChange(url);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
      if (input.current) {
        input.current.value = "";
      }
    }
  };

  return (
    <div className="space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      <div className={cn("relative overflow-hidden rounded-2xl border border-dashed border-sand bg-sand/30", aspect)}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className={cn("absolute inset-0 size-full", contain ? "object-contain p-2" : "object-cover")} />
        ) : null}
        <div className={cn("absolute inset-0 flex items-center justify-center gap-2", value && "items-end justify-end p-2")}>
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/95 px-3 py-1.5 text-xs font-semibold text-ink shadow"
          >
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
            {value ? t("change") : t("uploadPhoto")}
          </button>
          {value ? (
            <button
              type="button"
              onClick={() => onChange(undefined)}
              aria-label={t("remove")}
              className="inline-flex items-center rounded-xl bg-white/95 p-1.5 text-terracotta shadow"
            >
              <Trash2 className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void send(file);
          }
        }}
      />
      {error ? <p className="text-xs font-normal text-terracotta">{error}</p> : null}
    </div>
  );
}

/** A centred dialog on desktop, a bottom sheet on phones. Escape closes it. */
export function Dialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const { t } = useLocale();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-cream shadow-xl sm:rounded-3xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-sand px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label={t("close")} className="rounded-full p-1 hover:bg-sand">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="flex flex-wrap items-center gap-2 border-t border-sand px-5 py-4">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  return message ? <p className="rounded-xl bg-terracotta-soft p-3 text-sm text-terracotta">{message}</p> : null;
}
