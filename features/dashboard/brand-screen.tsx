"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Lock, Palette, Sparkles, Wand2 } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api, ApiError } from "@/lib/api-client";
import type { BrandSuggestion } from "@/lib/brand-ai";
import { fontStacks } from "@/lib/brand-style";
import { contrast, darkenForWhiteText, rgbToHex } from "@/lib/color";
import { fill } from "@/lib/i18n";
import { SHOWCASE_MAX, SHOWCASE_MIN } from "@/lib/showcase";
import type { Brand, BrandFont, BrandShowcase, LocalizedText, MenuItem } from "@/lib/types";
import { useDashboard } from "./dashboard-shell";
import { ErrorNote, ImageField, inputClass } from "./form-kit";

const fonts: BrandFont[] = ["modern", "rounded", "elegant"];

/** Ready-made looks the owner can start from (colors are brand data, applied with brandStyle). */
const themePresets: Array<{ name: LocalizedText; primary: string; accent: string; surface: string; font: BrandFont }> = [
  { name: { ar: "أرز", en: "Cedar" }, primary: "#1f6f4a", accent: "#d9a441", surface: "#faf6ef", font: "modern" },
  { name: { ar: "ليالي بيروت", en: "Beirut nights" }, primary: "#1d2b53", accent: "#e0a84f", surface: "#f5f3ef", font: "elegant" },
  { name: { ar: "متوسّط", en: "Mediterranean" }, primary: "#1b6ca8", accent: "#f2b134", surface: "#f6fafd", font: "rounded" },
  { name: { ar: "رمل جبيل", en: "Byblos sand" }, primary: "#8a5a2b", accent: "#c8553d", surface: "#fbf5ec", font: "elegant" },
  { name: { ar: "فرن", en: "Bakery" }, primary: "#b5523b", accent: "#e8b04a", surface: "#fff8ef", font: "rounded" },
  { name: { ar: "صيدلية", en: "Pharmacy" }, primary: "#0f8f6f", accent: "#3cb4e6", surface: "#f4fbf9", font: "modern" },
];

/**
 * Picks the main colours out of an image in the browser: the image is shrunk to 64×64, the pixels are
 * grouped into coarse colour buckets, and near-white, near-black and transparent pixels are skipped.
 * Returns up to 6 colours, most used first.
 */
async function extractColors(url: string): Promise<string[]> {
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  await image.decode();
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    return [];
  }
  context.drawImage(image, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let index = 0; index < data.length; index += 4) {
    const [r, g, b, a] = [data[index], data[index + 1], data[index + 2], data[index + 3]];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (a < 128 || (min > 235 && max > 235) || max < 20) {
      continue;
    }
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  return [...buckets.values()]
    .sort((first, second) => second.count - first.count)
    .slice(0, 6)
    .map((bucket) => rgbToHex([bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count]));
}

export function BrandScreen() {
  const { t, pick, locale } = useLocale();
  const { data, slug, refresh } = useDashboard();
  const { restaurant } = data;
  const canStyle = restaurant.access.features.includes("custom_branding");
  const [draft, setDraft] = useState<Brand>(restaurant.brand);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [logoColors, setLogoColors] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<BrandSuggestion | null>(null);
  const [thinking, setThinking] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const dirty = JSON.stringify(draft) !== JSON.stringify(restaurant.brand);

  const sendPreview = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: "tawla-brand-preview", brand: draft }, window.location.origin);
  }, [draft]);

  useEffect(() => {
    sendPreview();
  }, [sendPreview]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && (event.data as { type?: string })?.type === "tawla-preview-ready") {
        sendPreview();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [sendPreview]);

  useEffect(() => {
    if (!draft.logo) {
      return;
    }
    let cancelled = false;
    extractColors(draft.logo)
      .then((colors) => {
        if (!cancelled) {
          setLogoColors(colors);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [draft.logo]);

  const askAi = async () => {
    setThinking(true);
    setError(null);
    try {
      setSuggestion(
        await api<BrandSuggestion>(`/api/restaurants/${slug}/brand/suggest`, {
          method: "POST",
          body: { locale, logo: draft.logo, colors: draft.logo ? logoColors : [] },
        }),
      );
    } catch (caught) {
      setError(caught instanceof ApiError && caught.status === 503 ? t("aiNotOnYet") : caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setThinking(false);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const body: Record<string, unknown> = { logo: draft.logo ?? null, showcase: draft.showcase ?? null };
      if (canStyle) {
        Object.assign(body, { cover: draft.cover ?? null, primary: draft.primary, accent: draft.accent, surface: draft.surface, font: draft.font });
      }
      await api(`/api/restaurants/${slug}/brand`, { method: "PUT", body });
      await refresh();
      setMessage(t("saved"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof Brand>(key: K, value: Brand[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const lowContrast = contrast(draft.primary, "#ffffff") < 4.5;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-2xl font-bold">{t("brandDesign")}</h1>
          <p className="text-sm text-muted">{t("brandIntro")}</p>
        </div>
        {message ? <span className="text-sm text-cedar">{message}</span> : null}
        <Button variant="secondary" disabled={!dirty || saving} onClick={() => setDraft(restaurant.brand)}>
          {t("cancel")}
        </Button>
        <Button loading={saving} disabled={!dirty} onClick={save}>
          {t("save")}
        </Button>
      </div>
      <ErrorNote message={error} />

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card className="grid gap-5 sm:grid-cols-[10rem_1fr]">
            <ImageField slug={slug} label={t("logo")} value={draft.logo} onChange={(url) => set("logo", url)} aspect="aspect-square" contain />
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-xl bg-gold/20 text-ink">
                  <Sparkles className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">{t("aiDesigner")}</p>
                  <p className="text-xs text-muted">{t("aiDesignerHint")}</p>
                </div>
              </div>
              {logoColors.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted">{t("logoColors")}</span>
                  {logoColors.map((color) => (
                    <button
                      key={color}
                      type="button"
                      title={color}
                      aria-label={`${t("useAsMain")} ${color}`}
                      disabled={!canStyle}
                      onClick={() => set("primary", darkenForWhiteText(color))}
                      className="size-6 rounded-full border border-black/10"
                      style={{ background: color }}
                    />
                  ))}
                </div>
              ) : null}
              <Button variant="secondary" loading={thinking} disabled={!canStyle} onClick={askAi}>
                <Wand2 className="size-4" />
                {draft.logo ? t("suggestFromLogo") : t("suggestForMe")}
              </Button>
              {suggestion ? <SuggestionCard suggestion={suggestion} onApply={() => setDraft((current) => ({ ...current, primary: suggestion.primary, accent: suggestion.accent, surface: suggestion.surface, font: suggestion.font }))} /> : null}
            </div>
          </Card>

          <ShowcaseCard items={restaurant.items} value={draft.showcase} onChange={(showcase) => set("showcase", showcase)} />

          <Card className={cn("space-y-5", !canStyle && "opacity-70")}>
            {!canStyle ? (
              <p className="flex items-center gap-2 rounded-xl bg-sand/60 p-3 text-sm">
                <Lock className="size-4" />
                {t("lockedFeature")} · {t("upgradeHint")}
              </p>
            ) : null}
            <fieldset className="space-y-2" disabled={!canStyle}>
              <legend className="mb-2 text-sm font-medium">{t("themePresets")}</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {themePresets.map((preset) => {
                  const chosen = draft.primary === preset.primary && draft.accent === preset.accent && draft.surface === preset.surface;
                  return (
                    <button
                      key={preset.name.en}
                      type="button"
                      aria-pressed={chosen}
                      onClick={() => setDraft((current) => ({ ...current, primary: preset.primary, accent: preset.accent, surface: preset.surface, font: preset.font }))}
                      className={cn("flex items-center gap-2 rounded-2xl border p-2.5 text-start text-sm", chosen ? "border-cedar ring-2 ring-cedar/20" : "border-sand bg-white hover:border-cedar/40")}
                    >
                      <span className="flex shrink-0 overflow-hidden rounded-lg border border-sand">
                        {[preset.primary, preset.accent, preset.surface].map((color) => (
                          <span key={color} className="h-8 w-3" style={{ backgroundColor: color }} />
                        ))}
                      </span>
                      <span className="font-semibold" style={{ fontFamily: fontStacks[preset.font] }}>
                        {pick(preset.name)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <ImageField slug={slug} label={t("coverPhoto")} value={draft.cover} onChange={(url) => set("cover", url)} aspect="aspect-[3/1]" />
            <div className="grid gap-4 sm:grid-cols-3">
              <ColorInput label={t("mainColor")} hint={t("mainColorHint")} value={draft.primary} onChange={(value) => set("primary", value)} disabled={!canStyle} />
              <ColorInput label={t("accentColor")} hint={t("accentColorHint")} value={draft.accent} onChange={(value) => set("accent", value)} disabled={!canStyle} />
              <ColorInput label={t("backgroundColor")} hint={t("backgroundColorHint")} value={draft.surface} onChange={(value) => set("surface", value)} disabled={!canStyle} />
            </div>
            {lowContrast ? <p className="rounded-xl bg-gold/15 p-3 text-xs">{t("contrastNote")}</p> : null}
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">{t("fontStyle")}</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                {fonts.map((font) => (
                  <button
                    key={font}
                    type="button"
                    disabled={!canStyle}
                    aria-pressed={draft.font === font}
                    onClick={() => set("font", font)}
                    className={cn(
                      "rounded-2xl border p-4 text-start transition",
                      draft.font === font ? "border-cedar bg-cedar-soft" : "border-sand bg-white hover:border-cedar/40",
                    )}
                  >
                    <span className="block text-2xl font-bold" style={{ fontFamily: fontStacks[font] }}>
                      {locale === "ar" ? "أهلا" : "Aa"} · {restaurant.name.en.slice(0, 10)}
                    </span>
                    <span className="mt-1 block text-xs text-muted">{t(`font_${font}` as const)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </Card>
        </div>

        <div className="xl:sticky xl:top-6 xl:self-start">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Palette className="size-4" />
            {t("livePreview")}
          </p>
          <div className="mx-auto w-[340px] rounded-[2.5rem] border-[10px] border-ink bg-ink shadow-xl">
            <iframe
              ref={frame}
              title={t("livePreview")}
              src={`/r/${slug}/t/1?preview=1`}
              onLoad={sendPreview}
              className="h-[640px] w-full rounded-[1.8rem] bg-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The guest's opening screen: which dishes turn around the logo, and the speciality of the house. */
function ShowcaseCard({ items, value, onChange }: { items: MenuItem[]; value?: BrandShowcase; onChange: (value: BrandShowcase | undefined) => void }) {
  const { t, pick } = useLocale();
  const chosen = value?.itemIds ?? [];
  const withImage = items.filter((item) => item.cutout || item.photo);
  // Cut-outs first: they are made for the ring.
  const choices = [...withImage].sort((a, b) => Number(Boolean(b.cutout)) - Number(Boolean(a.cutout)));
  const update = (itemIds: string[], signatureId = value?.signatureId) =>
    onChange(itemIds.length || signatureId ? { itemIds, ...(signatureId ? { signatureId } : {}) } : undefined);
  const toggle = (id: string) => {
    if (chosen.includes(id)) {
      update(chosen.filter((other) => other !== id));
    } else if (chosen.length < SHOWCASE_MAX) {
      update([...chosen, id]);
    }
  };

  return (
    <Card className="space-y-4">
      <div>
        <p className="font-semibold">{t("openingScreen")}</p>
        <p className="text-xs text-muted">{t("openingScreenHint")}</p>
      </div>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{fill(t("ringDishes"), { count: chosen.length, max: SHOWCASE_MAX })}</legend>
        {choices.length ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {choices.map((item) => {
              const on = chosen.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && chosen.length >= SHOWCASE_MAX}
                  onClick={() => toggle(item.id)}
                  className={cn(
                    "relative flex min-h-11 flex-col items-center gap-1 rounded-2xl border p-2 text-center text-xs transition disabled:opacity-40",
                    on ? "border-cedar bg-cedar-soft" : "border-sand bg-white hover:border-cedar/40",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.cutout ?? item.photo?.url}
                    alt=""
                    loading="lazy"
                    className={cn("size-14", item.cutout ? "object-contain" : "rounded-full object-cover")}
                  />
                  <span className="line-clamp-2 font-medium">{pick(item.name)}</span>
                  {on ? (
                    <span className="absolute end-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-cedar text-white">
                      <Check className="size-3" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-muted">{t("ringNoImage")}</p>
        )}
        {chosen.length > 0 && chosen.length < SHOWCASE_MIN ? (
          <p className="rounded-xl bg-gold/15 p-3 text-xs">{fill(t("ringNeedsMore"), { min: SHOWCASE_MIN })}</p>
        ) : null}
      </fieldset>
      <label className="block space-y-1.5 text-sm font-medium">
        <span>{t("signatureDish")}</span>
        <select value={value?.signatureId ?? ""} onChange={(event) => update(chosen, event.target.value || undefined)} className={inputClass}>
          <option value="">{t("signatureAuto")}</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {pick(item.name)}
            </option>
          ))}
        </select>
      </label>
    </Card>
  );
}

function ColorInput({ label, hint, value, onChange, disabled }: { label: string; hint: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  // Follow outside changes (AI suggestion, logo colour) without an effect.
  if (synced !== value) {
    setSynced(value);
    setText(value);
  }
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input type="color" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className="size-11 shrink-0 cursor-pointer rounded-xl border border-sand bg-white p-1" aria-label={label} />
        <input
          dir="ltr"
          value={text}
          disabled={disabled}
          maxLength={7}
          onChange={(event) => {
            setText(event.target.value);
            if (/^#[0-9a-f]{6}$/i.test(event.target.value)) {
              onChange(event.target.value.toLowerCase());
            }
          }}
          className={cn(inputClass, "font-mono")}
          aria-label={`${label} (hex)`}
        />
      </span>
      <span className="block text-xs font-normal text-muted">{hint}</span>
    </label>
  );
}

function SuggestionCard({ suggestion, onApply }: { suggestion: BrandSuggestion; onApply: () => void }) {
  const { t } = useLocale();
  return (
    <div className="space-y-3 rounded-2xl border border-gold/40 bg-gold/10 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4 text-gold" />
        {suggestion.source === "ai" ? t("aiSuggestion") : t("logoPalette")}
      </p>
      <p className="text-sm">{suggestion.summary}</p>
      <div className="flex items-center gap-2">
        {[suggestion.primary, suggestion.accent, suggestion.surface].map((color) => (
          <span key={color} className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-xs" dir="ltr">
            <span className="size-4 rounded-full border border-black/10" style={{ background: color }} />
            {color}
          </span>
        ))}
        <span className="rounded-full bg-white px-2 py-1 text-xs" style={{ fontFamily: fontStacks[suggestion.font] }}>
          {t(`font_${suggestion.font}` as const)}
        </span>
      </div>
      {suggestion.logoFeedback.length > 0 ? (
        <div>
          <p className="text-xs font-semibold">{t("aboutYourLogo")}</p>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-xs text-muted">
            {suggestion.logoFeedback.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {suggestion.tips.length > 0 ? (
        <div>
          <p className="text-xs font-semibold">{t("designTips")}</p>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-xs text-muted">
            {suggestion.tips.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <Button className="w-full" onClick={onApply}>
        <Check className="size-4" />
        {t("applyDesign")}
      </Button>
      <p className="text-[11px] text-muted">{t("applyHint")}</p>
    </div>
  );
}
