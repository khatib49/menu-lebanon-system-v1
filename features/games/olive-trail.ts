import { HEIGHT, WIDTH, circle, drawScore, roundRect, type Direction, type GameFactory } from "./engine";

/*
 * Olive Trail: a snake-style game on a grid. An olive branch grows each time it picks an olive;
 * a golden olive (now and then) is worth 3. Running into the edge or the branch itself ends it.
 */

const CELL = 20;
const COLS = WIDTH / CELL;
const TOP = 60;
const ROWS = Math.floor((HEIGHT - TOP) / CELL);

type Cell = { x: number; y: number };

const vectors: Record<Direction, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const opposite: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };

export const createOliveTrail: GameFactory = (palette, random) => {
  let trail: Cell[] = [
    { x: 6, y: 10 },
    { x: 5, y: 10 },
    { x: 4, y: 10 },
  ];
  let heading: Direction = "right";
  const queue: Direction[] = [];
  let timer = 0;
  let started = false;
  let over = false;
  let score = 0;
  let olive: Cell & { golden: boolean } = { x: 12, y: 10, golden: false };

  const place = () => {
    for (let attempt = 0; attempt < 500; attempt += 1) {
      const candidate = { x: Math.floor(random() * COLS), y: Math.floor(random() * ROWS) };
      if (!trail.some((part) => part.x === candidate.x && part.y === candidate.y)) {
        olive = { ...candidate, golden: random() < 0.15 };
        return;
      }
    }
  };

  const turn = (direction: Direction) => {
    started = true;
    const last = queue[queue.length - 1] ?? heading;
    if (direction !== last && direction !== opposite[last] && queue.length < 3) {
      queue.push(direction);
    }
  };

  return {
    direction: (direction) => {
      if (!over) {
        turn(direction);
      }
    },
    tap: () => {
      started = true;
    },
    step: (dt) => {
      if (!started || over) {
        return;
      }
      timer += dt;
      // Faster as the branch grows.
      const interval = Math.max(0.07, 0.16 - score * 0.003);
      while (timer >= interval && !over) {
        timer -= interval;
        heading = queue.shift() ?? heading;
        const head = { x: trail[0].x + vectors[heading].x, y: trail[0].y + vectors[heading].y };
        const eats = head.x === olive.x && head.y === olive.y;
        const body = eats ? trail : trail.slice(0, -1);
        if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS || body.some((part) => part.x === head.x && part.y === head.y)) {
          over = true;
          return;
        }
        trail = [head, ...body];
        if (eats) {
          score += olive.golden ? 3 : 1;
          if (olive.golden) {
            trail.push({ ...trail[trail.length - 1] }, { ...trail[trail.length - 1] });
          }
          place();
        }
      }
    },
    draw: (ctx) => {
      ctx.fillStyle = palette.surface;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      // A woven mat as the board.
      ctx.fillStyle = palette.sand;
      roundRect(ctx, 0, TOP, WIDTH, ROWS * CELL, 12);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.05)";
      for (let row = 1; row < ROWS; row += 1) {
        ctx.beginPath();
        ctx.moveTo(0, TOP + row * CELL);
        ctx.lineTo(WIDTH, TOP + row * CELL);
        ctx.stroke();
      }

      const cx = (cell: Cell) => cell.x * CELL + CELL / 2;
      const cy = (cell: Cell) => TOP + cell.y * CELL + CELL / 2;

      // The olive to pick.
      circle(ctx, cx(olive), cy(olive), 8, olive.golden ? palette.accent : "#3d2b4f");
      circle(ctx, cx(olive) - 2.5, cy(olive) - 2.5, 2.5, "rgba(255,255,255,0.55)");

      // The branch: a stem through every cell, with leaves.
      ctx.strokeStyle = "#7a5230";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      trail.forEach((part, index) => (index ? ctx.lineTo(cx(part), cy(part)) : ctx.moveTo(cx(part), cy(part))));
      ctx.stroke();
      trail.forEach((part, index) => {
        if (index === 0) {
          return;
        }
        ctx.fillStyle = palette.primary;
        ctx.beginPath();
        ctx.ellipse(cx(part) + (index % 2 ? 5 : -5), cy(part) + (index % 2 ? -4 : 4), 7, 3.5, index % 2 ? 0.7 : -0.7, 0, Math.PI * 2);
        ctx.fill();
      });
      const head = trail[0];
      circle(ctx, cx(head), cy(head), 9, palette.primary);
      circle(ctx, cx(head) + vectors[heading].x * 3 - 2, cy(head) + vectors[heading].y * 3 - 2, 2.5, "rgba(255,255,255,0.7)");

      drawScore(ctx, palette, score);
    },
    score: () => score,
    over: () => over,
  };
};
