/** Colour helpers for brand colours (#rrggbb), used by the server and the browser. */

type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((channel) => Math.round(Math.max(0, Math.min(255, channel))).toString(16).padStart(2, "0")).join("")}`;
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours (1 to 21). */
export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

/** Mixes `hex` with `other` (0 = hex, 1 = other). */
export function mix(hex: string, other: string, amount: number): string {
  const a = hexToRgb(hex);
  const b = hexToRgb(other);
  return rgbToHex([0, 1, 2].map((index) => a[index] + (b[index] - a[index]) * amount) as Rgb);
}

/** Darkens a colour step by step until white text on it reaches `ratio` (4.5 = readable body text). */
export function darkenForWhiteText(hex: string, ratio = 4.5): string {
  let color = hex;
  for (let step = 0; step < 20 && contrast(color, "#ffffff") < ratio; step += 1) {
    color = mix(color, "#000000", 0.08);
  }
  return color;
}

/** Black or white, whichever reads better on `hex`. */
export function textOn(hex: string): string {
  return contrast(hex, "#ffffff") >= contrast(hex, "#1c1917") ? "#ffffff" : "#1c1917";
}

export function saturation(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}

export function hue(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (delta === 0) {
    return 0;
  }
  const raw = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return (raw * 60 + 360) % 360;
}

/**
 * A palette from colours picked out of a logo (most used first): the strongest colour for buttons,
 * the most different one for offers, and a soft tint of the main colour for the background.
 */
export function paletteFromColors(colors: string[], fallback: { primary: string; accent: string }) {
  const usable = colors.filter((color) => saturation(color) > 0.25 && contrast(color, "#ffffff") > 1.4);
  const primarySource = usable[0] ?? fallback.primary;
  const primary = darkenForWhiteText(primarySource);
  const hueDistance = (color: string) => {
    const distance = Math.abs(hue(color) - hue(primarySource));
    return Math.min(distance, 360 - distance);
  };
  const accent = [...usable.slice(1)].sort((first, second) => hueDistance(second) - hueDistance(first))[0] ?? fallback.accent;
  return { primary, accent, surface: mix(primarySource, "#ffffff", 0.93) };
}
