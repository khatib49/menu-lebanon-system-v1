/*
 * A tiny game engine for the "while you wait" games: each game is a plain object that updates its
 * state, draws itself on a canvas and answers taps and directions. Everything is drawn with shapes
 * in the business's own colours: no outside art or sprites.
 */

export const WIDTH = 360;
export const HEIGHT = 480;

export type Direction = "up" | "down" | "left" | "right";

export type Palette = {
  primary: string;
  accent: string;
  surface: string;
  ink: string;
  sand: string;
  danger: string;
};

export type Game = {
  /** Advances the game by `dt` seconds. */
  step: (dt: number) => void;
  draw: (ctx: CanvasRenderingContext2D) => void;
  tap?: () => void;
  direction?: (direction: Direction) => void;
  score: () => number;
  over: () => boolean;
};

export type GameFactory = (palette: Palette, random: () => number) => Game;

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Score in the top corner, with a soft plate behind it. */
export function drawScore(ctx: CanvasRenderingContext2D, palette: Palette, score: number): void {
  ctx.fillStyle = "rgba(255,255,255,0.8)";
  roundRect(ctx, WIDTH / 2 - 36, 12, 72, 36, 18);
  ctx.fill();
  ctx.fillStyle = palette.ink;
  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(score), WIDTH / 2, 31);
}

/** A seeded random generator, so a test can replay the same game. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 1_000_000) / 1_000_000;
  };
}
