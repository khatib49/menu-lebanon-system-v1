import { readFile } from "node:fs/promises";
import path from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { readColor } from "./catalog";
import { askClaude } from "./claude";
import { isDemoSlug } from "./demo-slug";
import { contrast, darkenForWhiteText, mix, paletteFromColors } from "./color";
import { readMedia } from "./media";
import { businessTypes } from "./platform";
import { getRestaurant, requireFeature, StoreError } from "./store";
import type { BrandFont, Locale } from "./types";

/**
 * The AI design helper on the Brand page. It looks at the owner's logo and suggests the menu colours,
 * a font and tips on the logo itself. Without an API key (or when Claude is unavailable) it still
 * suggests a palette worked out from the logo's colours, which the browser picks out of the image.
 */

export type BrandSuggestion = {
  source: "ai" | "colors";
  summary: string;
  primary: string;
  accent: string;
  surface: string;
  font: BrandFont;
  logoFeedback: string[];
  tips: string[];
};

const suggestionSchema = {
  type: "object",
  properties: {
    summary: { type: "string", description: "One or two sentences on the brand's feel and the suggested look." },
    primary: { type: "string", description: "Buttons and headers, #rrggbb. White text must be readable on it." },
    accent: { type: "string", description: "Offer badges and highlights, #rrggbb." },
    surface: { type: "string", description: "Page background, a very light #rrggbb." },
    font: { type: "string", enum: ["modern", "rounded", "elegant"] },
    logoFeedback: { type: "array", items: { type: "string" }, description: "2-4 concrete points about the logo itself." },
    tips: { type: "array", items: { type: "string" }, description: "2-4 tips for photos, banners and the menu." },
  },
  required: ["summary", "primary", "accent", "surface", "font", "logoFeedback", "tips"],
  additionalProperties: false,
};

const imageTypes = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** Reads the logo the owner uploaded (or a bundled sample image) for Claude to look at. */
async function loadLogo(url: string): Promise<Anthropic.Beta.BetaImageBlockParam | null> {
  try {
    let bytes: Uint8Array;
    let type: string;
    const uploaded = /^\/api\/media\/([\w.-]+)$/.exec(url);
    const bundled = /^\/photos\/([\w-]+\.(jpg|png|webp))$/.exec(url);
    if (uploaded) {
      ({ bytes, type } = await readMedia(uploaded[1]));
    } else if (bundled) {
      bytes = await readFile(path.join(process.cwd(), "public", "photos", bundled[1]));
      type = imageTypes[bundled[2] as keyof typeof imageTypes];
    } else {
      return null;
    }
    if (!Object.values(imageTypes).includes(type as (typeof imageTypes)[keyof typeof imageTypes])) {
      return null;
    }
    return {
      type: "image",
      source: { type: "base64", media_type: type as (typeof imageTypes)[keyof typeof imageTypes], data: Buffer.from(bytes).toString("base64") },
    };
  } catch {
    return null;
  }
}

function readColors(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .slice(0, 8)
    .filter((color): color is string => typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color))
    .map((color) => color.toLowerCase());
}

function fallbackSuggestion(type: keyof typeof businessTypes, colors: string[], locale: Locale): BrandSuggestion {
  const defaults = businessTypes[type].brand;
  const palette = paletteFromColors(colors, defaults);
  const fromLogo = colors.length > 0;
  return {
    source: "colors",
    summary:
      locale === "ar"
        ? fromLogo
          ? "ألوان مأخوذة من الشعار: اللون الأقوى للأزرار، واللون الأكثر اختلافا للعروض، ولون فاتح جدا للخلفية."
          : "ألوان مقترحة لنوع نشاطك. ارفع الشعار لنقترح ألوانا منه."
        : fromLogo
          ? "Colours taken from your logo: the strongest one for buttons, the most different one for offers, and a very light tint for the background."
          : "Suggested colours for your type of business. Upload your logo to get colours from it.",
    ...palette,
    font: defaults.font,
    logoFeedback: [],
    tips:
      locale === "ar"
        ? ["استعمل صورا حقيقية لأطباقك بإضاءة طبيعية.", "ضع صورة عريضة لكل فئة ليظهر البانر بشكل جميل.", "اجعل الشعار على خلفية شفافة (PNG)."]
        : ["Use real photos of your dishes in natural light.", "Give every category a wide photo so its banner looks great.", "Use a logo with a transparent background (PNG)."],
  };
}

/** Keeps the AI's colours valid and readable, whatever it answered. */
function cleanSuggestion(raw: Partial<BrandSuggestion>, fallback: BrandSuggestion): BrandSuggestion {
  const color = (value: unknown, backup: string) => {
    try {
      return readColor(value, "colour");
    } catch {
      return backup;
    }
  };
  const primary = darkenForWhiteText(color(raw.primary, fallback.primary));
  let surface = color(raw.surface, fallback.surface);
  if (contrast(surface, "#1c1917") < 12) {
    surface = mix(surface, "#ffffff", 0.7);
  }
  const list = (value: unknown) =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string").slice(0, 4) : [];
  return {
    source: "ai",
    summary: typeof raw.summary === "string" ? raw.summary : fallback.summary,
    primary,
    accent: color(raw.accent, fallback.accent),
    surface,
    font: ["modern", "rounded", "elegant"].includes(raw.font as string) ? (raw.font as BrandFont) : fallback.font,
    logoFeedback: list(raw.logoFeedback),
    tips: list(raw.tips),
  };
}

export async function suggestBrand(slug: string, body: Record<string, unknown>): Promise<BrandSuggestion> {
  requireFeature(slug, "custom_branding");
  const entity = getRestaurant(slug);
  const locale: Locale = body.locale === "en" ? "en" : "ar";
  const colors = readColors(body.colors);
  const fallback = fallbackSuggestion(entity.type, colors, locale);
  if (isDemoSlug(slug)) {
    return fallback;
  }
  const logoUrl = typeof body.logo === "string" ? body.logo : entity.brand.logo;
  const logo = logoUrl ? await loadLogo(logoUrl) : null;

  const info = businessTypes[entity.type];
  const system = [
    "You are a brand designer helping a small business in Lebanon style its digital menu (a phone web app).",
    "Look at the logo when there is one. Suggest a palette that matches it: `primary` for buttons and headers",
    "(white text must stay readable on it), `accent` for hot-offer badges, `surface` for a very light page background.",
    "Pick a font style: modern (clean sans), rounded (friendly) or elegant (serif).",
    "Then give short, concrete feedback on the logo for use on a phone (legibility when small, contrast, background,",
    "square version for the app icon), and tips for photos and category banners.",
    `Write every text field in ${locale === "ar" ? "Arabic (Lebanese-friendly Modern Standard Arabic)" : "English"}.`,
  ].join(" ");
  const facts = [
    `Business: ${entity.name.en} (${entity.name.ar}), a ${info.label.en.toLowerCase()}.`,
    entity.tagline.en ? `Tagline: ${entity.tagline.en}.` : "",
    colors.length ? `Main colours found in the logo, most used first: ${colors.join(", ")}.` : "",
    `Current menu colours: primary ${entity.brand.primary}, accent ${entity.brand.accent}, background ${entity.brand.surface}.`,
    logo ? "The logo is attached." : "There is no logo yet: suggest a look for this kind of business and what a good logo would need.",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const text = await askClaude({
      system,
      messages: [{ role: "user", content: [...(logo ? [logo] : []), { type: "text", text: facts }] }],
      effort: "low",
      schema: suggestionSchema,
    });
    return cleanSuggestion(JSON.parse(text) as Partial<BrandSuggestion>, fallback);
  } catch (error) {
    // No key, busy or a malformed answer: the palette from the logo's colours still helps.
    if ((error instanceof StoreError && error.status >= 500) || error instanceof SyntaxError) {
      return fallback;
    }
    throw error;
  }
}
