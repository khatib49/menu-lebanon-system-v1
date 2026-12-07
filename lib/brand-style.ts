import type { CSSProperties } from "react";
import { darkenForWhiteText, mix, textOn } from "./color";
import type { Brand, BrandFont } from "./types";

const fontStacks: Record<BrandFont, string> = {
  modern: '"Segoe UI", "Noto Sans Arabic", "Noto Sans", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", "Noto Sans Arabic", system-ui, sans-serif',
  elegant: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Noto Naskh Arabic", "Times New Roman", serif',
};

/**
 * CSS variables that re-theme the guest pages with a business's brand. The app's colour tokens
 * (cedar, cream, gold…) read these, so every screen follows the brand without its own styles.
 * The main colour is darkened if needed so white text on buttons stays readable.
 */
export function brandStyle(brand: Brand): CSSProperties {
  const primary = darkenForWhiteText(brand.primary);
  return {
    "--color-cedar": primary,
    "--color-cedar-dark": mix(primary, "#000000", 0.2),
    "--color-cedar-soft": mix(brand.primary, "#ffffff", 0.86),
    "--color-gold": brand.accent,
    "--color-on-gold": textOn(brand.accent),
    "--color-cream": brand.surface,
    "--color-sand": mix(brand.surface, "#8a7a5c", 0.16),
    "--font-display": fontStacks[brand.font],
  } as CSSProperties;
}

export { fontStacks };
