import { HEIGHT, WIDTH, circle, drawScore, roundRect, type GameFactory } from "./engine";

/*
 * Kaak Stack: a timing game. A kaak bar slides across; tap to drop it on the tower. Only the part
 * that lands on the bar below stays, the rest falls off, so the bars get shorter. A perfect drop
 * keeps the full width. One point per bar; missing the tower ends the game.
 */

const BAR = 26;
const BASE_WIDTH = 200;
const FLOOR = HEIGHT - 40;

type Bar = { x: number; width: number; tint: number };
type Falling = { x: number; y: number; width: number; speed: number; tint: number };

export const createKaakStack: GameFactory = (palette, random) => {
  const tower: Bar[] = [{ x: (WIDTH - BASE_WIDTH) / 2, width: BASE_WIDTH, tint: 0 }];
  const falling: Falling[] = [];
  let moving: Bar = { x: 0, width: BASE_WIDTH, tint: 1 };
  let direction = 1;
  let over = false;
  let score = 0;
  let perfect = 0;
  let camera = 0;

  const speed = () => 120 + Math.min(score, 25) * 9;
  const levelY = (level: number) => FLOOR - (level + 1) * BAR + camera;

  const drop = () => {
    const below = tower[tower.length - 1];
    const left = Math.max(moving.x, below.x);
    const right = Math.min(moving.x + moving.width, below.x + below.width);
    const overlap = right - left;
    if (overlap <= 0) {
      falling.push({ x: moving.x, y: levelY(tower.length), width: moving.width, speed: 0, tint: moving.tint });
      over = true;
      return;
    }
    let placed: Bar;
    if (Math.abs(moving.x - below.x) < 4) {
      // A perfect drop snaps in place and keeps the width.
      placed = { x: below.x, width: below.width, tint: moving.tint };
      perfect += 1;
    } else {
      placed = { x: left, width: overlap, tint: moving.tint };
      perfect = 0;
      const cutX = moving.x < below.x ? moving.x : right;
      falling.push({ x: cutX, y: levelY(tower.length), width: moving.width - overlap, speed: 0, tint: moving.tint });
    }
    tower.push(placed);
    score += 1;
    direction = random() < 0.5 ? 1 : -1;
    moving = { x: direction > 0 ? -placed.width : WIDTH, width: placed.width, tint: (moving.tint + 1) % 4 };
  };

  return {
    tap: () => {
      if (!over) {
        drop();
      }
    },
    step: (dt) => {
      // The view follows the tower up.
      const target = Math.max(0, (tower.length - 9) * BAR);
      camera += (target - camera) * Math.min(1, dt * 6);
      for (const piece of falling) {
        piece.speed += 900 * dt;
        piece.y += piece.speed * dt;
      }
      while (falling.length && falling[0].y > HEIGHT + 50) {
        falling.shift();
      }
      if (over) {
        return;
      }
      moving.x += direction * speed() * dt;
      if (moving.x > WIDTH - moving.width + 40 || moving.x < -40) {
        direction *= -1;
        moving.x = Math.max(-40, Math.min(WIDTH - moving.width + 40, moving.x));
      }
    },
    draw: (ctx) => {
      ctx.fillStyle = palette.surface;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      // A bakery counter.
      ctx.fillStyle = palette.primary;
      ctx.fillRect(0, FLOOR + camera, WIDTH, HEIGHT);

      const tints = ["#c98b45", "#d99a52", "#b97a3a", "#e0a965"];
      const bar = (x: number, y: number, width: number, tint: number) => {
        ctx.fillStyle = tints[tint % 4];
        roundRect(ctx, x, y + 2, width, BAR - 4, 11);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        roundRect(ctx, x + 4, y + 5, Math.max(width - 8, 0), 5, 3);
        ctx.fill();
        // Sesame seeds.
        ctx.fillStyle = "#f6ebcf";
        for (let seed = x + 8; seed < x + width - 6; seed += 13) {
          ctx.beginPath();
          ctx.ellipse(seed, y + 15 + ((seed / 13) % 2) * 3, 2.2, 1.2, 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      tower.forEach((level, index) => bar(level.x, levelY(index), level.width, level.tint));
      for (const piece of falling) {
        bar(piece.x, piece.y, piece.width, piece.tint);
      }
      if (!over) {
        bar(moving.x, levelY(tower.length), moving.width, moving.tint);
      }
      if (perfect >= 2 && !over) {
        circle(ctx, WIDTH - 30, 30, 14, palette.accent);
        ctx.fillStyle = palette.ink;
        ctx.font = "bold 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`×${perfect}`, WIDTH - 30, 31);
      }
      drawScore(ctx, palette, score);
    },
    score: () => score,
    over: () => over,
  };
};
