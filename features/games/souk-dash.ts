import { HEIGHT, WIDTH, circle, drawScore, roundRect, type Direction, type GameFactory } from "./engine";

/*
 * Souk Dash: a maze chase. A coffee pot runs through the alleys of a souk (a new maze each round),
 * picking up pistachios, while the souk's cats chase it. Clear the alleys for a bonus and a new,
 * faster round; a cat catching the pot ends the game.
 */

const COLS = 15;
const ROWS = 17;
const CELL = 24;
const LEFT = (WIDTH - COLS * CELL) / 2;
const TOP = HEIGHT - ROWS * CELL - 8;

type Cell = { x: number; y: number };
type Mover = { x: number; y: number; from: Cell; to: Cell; heading: Direction | null };

const vectors: Record<Direction, Cell> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
const all: Direction[] = ["up", "down", "left", "right"];
const opposite: Record<Direction, Direction> = { up: "down", down: "up", left: "right", right: "left" };

/** A maze with some loops (so there is always a way around a cat): `true` = wall. */
function buildMaze(random: () => number): boolean[][] {
  const walls = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => true));
  const stack: Cell[] = [{ x: 1, y: 1 }];
  walls[1][1] = false;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = all
      .map((direction) => ({ x: current.x + vectors[direction].x * 2, y: current.y + vectors[direction].y * 2, direction }))
      .filter((next) => next.x > 0 && next.y > 0 && next.x < COLS - 1 && next.y < ROWS - 1 && walls[next.y][next.x]);
    if (!options.length) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(random() * options.length)];
    walls[current.y + vectors[next.direction].y][current.x + vectors[next.direction].x] = false;
    walls[next.y][next.x] = false;
    stack.push(next);
  }
  // Open extra passages to make loops.
  for (let y = 1; y < ROWS - 1; y += 1) {
    for (let x = 1; x < COLS - 1; x += 1) {
      if (!walls[y][x]) {
        continue;
      }
      const across = !walls[y][x - 1] && !walls[y][x + 1] && walls[y - 1][x] && walls[y + 1][x];
      const down = !walls[y - 1][x] && !walls[y + 1][x] && walls[y][x - 1] && walls[y][x + 1];
      if ((across || down) && random() < 0.28) {
        walls[y][x] = false;
      }
    }
  }
  return walls;
}

export const createSoukDash: GameFactory = (palette, random) => {
  let walls = buildMaze(random);
  let nuts = new Set<string>();
  let score = 0;
  let round = 1;
  let started = false;
  let over = false;
  let wanted: Direction | null = null;
  let player: Mover;
  let cats: Mover[] = [];
  let time = 0;

  const open = (cell: Cell) => cell.x >= 0 && cell.y >= 0 && cell.x < COLS && cell.y < ROWS && !walls[cell.y][cell.x];
  const mover = (cell: Cell): Mover => ({ x: cell.x, y: cell.y, from: cell, to: cell, heading: null });

  const startRound = () => {
    walls = buildMaze(random);
    player = mover({ x: 1, y: 1 });
    cats = [mover({ x: COLS - 2, y: ROWS - 2 }), mover({ x: COLS - 2, y: 1 }), ...(round >= 3 ? [mover({ x: 1, y: ROWS - 2 })] : [])];
    nuts = new Set();
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!walls[y][x] && !(x === 1 && y === 1)) {
          nuts.add(`${x},${y}`);
        }
      }
    }
  };
  startRound();

  /** Moves toward the next cell; at a cell centre, `choose` picks where to go next. */
  const move = (entity: Mover, speed: number, dt: number, choose: (at: Cell) => Direction | null) => {
    let budget = speed * dt;
    while (budget > 0) {
      const dx = entity.to.x - entity.x;
      const dy = entity.to.y - entity.y;
      const distance = Math.abs(dx) + Math.abs(dy);
      if (distance <= budget) {
        entity.x = entity.to.x;
        entity.y = entity.to.y;
        budget -= distance;
        entity.from = entity.to;
        const next = choose(entity.to);
        entity.heading = next;
        if (!next) {
          return;
        }
        entity.to = { x: entity.to.x + vectors[next].x, y: entity.to.y + vectors[next].y };
      } else {
        entity.x += Math.sign(dx) * budget;
        entity.y += Math.sign(dy) * budget;
        budget = 0;
      }
    }
  };

  const playerChoice = (at: Cell): Direction | null => {
    if (wanted && open({ x: at.x + vectors[wanted].x, y: at.y + vectors[wanted].y })) {
      return wanted;
    }
    const keep = player.heading;
    return keep && open({ x: at.x + vectors[keep].x, y: at.y + vectors[keep].y }) ? keep : null;
  };

  const catChoice = (cat: Mover) => (at: Cell): Direction | null => {
    const options = all.filter((direction) => open({ x: at.x + vectors[direction].x, y: at.y + vectors[direction].y }));
    const forward = options.filter((direction) => direction !== (cat.heading ? opposite[cat.heading] : null));
    const choices = forward.length ? forward : options;
    if (!choices.length) {
      return null;
    }
    if (random() < 0.7) {
      // Head for the pot.
      return choices.reduce((best, direction) => {
        const distance = (d: Direction) => Math.hypot(at.x + vectors[d].x - player.x, at.y + vectors[d].y - player.y);
        return distance(direction) < distance(best) ? direction : best;
      });
    }
    return choices[Math.floor(random() * choices.length)];
  };

  return {
    direction: (direction) => {
      if (over) {
        return;
      }
      started = true;
      wanted = direction;
      // Turning back is allowed at any time.
      if (player.heading && direction === opposite[player.heading]) {
        const from = player.from;
        player.from = player.to;
        player.to = from;
        player.heading = direction;
      }
    },
    tap: () => {
      started = true;
    },
    step: (dt) => {
      time += dt;
      if (!started || over) {
        return;
      }
      move(player, 5.2, dt, playerChoice);
      const key = `${Math.round(player.x)},${Math.round(player.y)}`;
      if (nuts.delete(key)) {
        score += 1;
      }
      for (const cat of cats) {
        move(cat, Math.min(3.4 + round * 0.35, 5), dt, catChoice(cat));
        if (Math.hypot(cat.x - player.x, cat.y - player.y) < 0.6) {
          over = true;
        }
      }
      if (!over && nuts.size === 0) {
        score += 10;
        round += 1;
        startRound();
      }
    },
    draw: (ctx) => {
      ctx.fillStyle = palette.surface;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      const px = (x: number) => LEFT + x * CELL + CELL / 2;
      const py = (y: number) => TOP + y * CELL + CELL / 2;

      // Stone walls of the souk with arches of awnings.
      for (let y = 0; y < ROWS; y += 1) {
        for (let x = 0; x < COLS; x += 1) {
          if (walls[y][x]) {
            ctx.fillStyle = "#c9b48f";
            roundRect(ctx, LEFT + x * CELL + 1, TOP + y * CELL + 1, CELL - 2, CELL - 2, 5);
            ctx.fill();
            if ((x + y) % 4 === 0) {
              ctx.fillStyle = palette.danger;
              ctx.fillRect(LEFT + x * CELL + 4, TOP + y * CELL + 4, CELL - 8, 4);
            }
          }
        }
      }
      // Pistachios: small green ovals in their shells.
      for (const key of nuts) {
        const [x, y] = key.split(",").map(Number);
        ctx.fillStyle = "#d8c7a0";
        ctx.beginPath();
        ctx.ellipse(px(x), py(y), 4.5, 3.2, 0.5, 0, Math.PI * 2);
        ctx.fill();
        circle(ctx, px(x) + 0.5, py(y) - 0.5, 2, "#7fae3a");
      }
      // Cats: round heads with ears and whiskers.
      cats.forEach((cat, index) => {
        const x = px(cat.x);
        const y = py(cat.y);
        const fur = ["#6b6f76", "#d07a2d", "#3b3b3b"][index % 3];
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.moveTo(x - 9, y - 2);
        ctx.lineTo(x - 7, y - 12);
        ctx.lineTo(x - 2, y - 7);
        ctx.lineTo(x + 2, y - 7);
        ctx.lineTo(x + 7, y - 12);
        ctx.lineTo(x + 9, y - 2);
        ctx.fill();
        circle(ctx, x, y, 9, fur);
        circle(ctx, x - 3.5, y - 1, 1.8, palette.accent);
        circle(ctx, x + 3.5, y - 1, 1.8, palette.accent);
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x - 4, y + 3);
        ctx.lineTo(x - 12, y + 2);
        ctx.moveTo(x + 4, y + 3);
        ctx.lineTo(x + 12, y + 2);
        ctx.stroke();
      });
      // The coffee pot (dallah): body, spout and lid.
      const x = px(player.x);
      const y = py(player.y) + (started ? 0 : Math.sin(time * 5) * 1.5);
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.moveTo(x - 7, y + 9);
      ctx.lineTo(x + 7, y + 9);
      ctx.lineTo(x + 5, y - 4);
      ctx.lineTo(x - 5, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + 5, y - 2);
      ctx.lineTo(x + 12, y - 9);
      ctx.lineTo(x + 12, y - 6);
      ctx.lineTo(x + 6, y + 2);
      ctx.fill();
      circle(ctx, x, y - 7, 4, palette.primary);
      circle(ctx, x, y - 11, 1.8, palette.primary);

      drawScore(ctx, palette, score);
      ctx.fillStyle = palette.ink;
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.textAlign = "start";
      ctx.fillText(`★ ${round}`, 14, 31);
    },
    score: () => score,
    over: () => over,
  };
};
