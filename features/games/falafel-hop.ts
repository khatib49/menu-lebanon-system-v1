import { HEIGHT, WIDTH, circle, drawScore, roundRect, type GameFactory } from "./engine";

/*
 * Falafel Hop: a tap-to-fly game. A falafel ball floats over the mountains; each tap gives it a
 * hop, and it must pass through the gaps between cedar trees (rising from the ground) and hanging
 * vines (from the top). One point for each gap passed.
 */

const GRAVITY = 900;
const HOP = -300;
const SPEED = 130;
const GAP = 150;
const SPACING = 190;
const COLUMN = 56;
const BALL = 15;
const GROUND = HEIGHT - 40;

type Column = { x: number; gapTop: number; passed: boolean };

export const createFalafelHop: GameFactory = (palette, random) => {
  let y = HEIGHT / 2 - 40;
  let velocity = 0;
  let started = false;
  let over = false;
  let score = 0;
  let time = 0;
  const columns: Column[] = [];
  const x = 90;

  const addColumn = (at: number) => columns.push({ x: at, gapTop: 70 + random() * (GROUND - GAP - 120), passed: false });
  for (let index = 0; index < 3; index += 1) {
    addColumn(WIDTH + 80 + index * SPACING);
  }

  const hits = (column: Column) => {
    const inside = x + BALL > column.x && x - BALL < column.x + COLUMN;
    return inside && (y - BALL < column.gapTop || y + BALL > column.gapTop + GAP);
  };

  return {
    tap: () => {
      if (over) {
        return;
      }
      started = true;
      velocity = HOP;
    },
    step: (dt) => {
      time += dt;
      if (!started || over) {
        return;
      }
      velocity += GRAVITY * dt;
      y += velocity * dt;
      for (const column of columns) {
        column.x -= SPEED * dt;
        if (!column.passed && column.x + COLUMN < x - BALL) {
          column.passed = true;
          score += 1;
        }
        if (hits(column)) {
          over = true;
        }
      }
      if (columns[0].x + COLUMN < -10) {
        columns.shift();
        addColumn(columns[columns.length - 1].x + SPACING);
      }
      if (y + BALL >= GROUND || y - BALL <= 0) {
        y = Math.min(y, GROUND - BALL);
        over = true;
      }
    },
    draw: (ctx) => {
      ctx.fillStyle = palette.surface;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      // Sun and far mountains.
      circle(ctx, WIDTH - 70, 90, 34, palette.accent);
      ctx.fillStyle = palette.sand;
      ctx.beginPath();
      ctx.moveTo(0, GROUND);
      for (let peak = 0; peak <= WIDTH; peak += 90) {
        ctx.lineTo(peak + 45, GROUND - 90 - ((peak / 90) % 2) * 30);
        ctx.lineTo(peak + 90, GROUND);
      }
      ctx.fill();

      for (const column of columns) {
        // Hanging vine from the top: a stem with leaves.
        ctx.fillStyle = palette.primary;
        roundRect(ctx, column.x + COLUMN / 2 - 6, -10, 12, column.gapTop + 10, 6);
        ctx.fill();
        for (let leaf = 20; leaf < column.gapTop - 6; leaf += 26) {
          circle(ctx, column.x + COLUMN / 2 + (leaf % 52 === 20 ? 12 : -12), leaf, 9, palette.primary);
        }
        circle(ctx, column.x + COLUMN / 2, column.gapTop - 4, 12, palette.primary);
        // Cedar tree from the ground: a trunk and stacked tiers.
        const top = column.gapTop + GAP;
        ctx.fillStyle = "#7a5230";
        ctx.fillRect(column.x + COLUMN / 2 - 7, top + 30, 14, GROUND - top - 30);
        ctx.fillStyle = palette.primary;
        for (let tier = 0; tier < 3; tier += 1) {
          const tierY = top + tier * 22;
          const half = COLUMN / 2 - 10 + tier * 8;
          ctx.beginPath();
          ctx.moveTo(column.x + COLUMN / 2, tierY);
          ctx.lineTo(column.x + COLUMN / 2 + half, tierY + 26);
          ctx.lineTo(column.x + COLUMN / 2 - half, tierY + 26);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.fillStyle = palette.primary;
      ctx.fillRect(0, GROUND, WIDTH, HEIGHT - GROUND);

      // The falafel: a crisp brown ball with sesame seeds, tilted by its speed.
      ctx.save();
      ctx.translate(x, y + (started ? 0 : Math.sin(time * 4) * 6));
      ctx.rotate(Math.max(-0.5, Math.min(0.9, velocity / 600)));
      circle(ctx, 0, 0, BALL, "#8a5a2b");
      circle(ctx, -4, -4, BALL - 6, "#a8743d");
      ctx.fillStyle = "#f4e6c4";
      for (const [seedX, seedY] of [
        [-6, -7],
        [5, -5],
        [-2, 6],
        [7, 4],
      ]) {
        ctx.beginPath();
        ctx.ellipse(seedX, seedY, 2.4, 1.3, 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      drawScore(ctx, palette, score);
    },
    score: () => score,
    over: () => over,
  };
};
