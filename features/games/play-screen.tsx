"use client";

import { use, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronLeft, Gamepad2, Play, RotateCcw, Stamp, Trophy } from "lucide-react";
import { useLocale } from "@/components/locale-provider";
import { Button, Card, cn } from "@/components/ui";
import { api } from "@/lib/api-client";
import { games } from "@/lib/games-catalog";
import { fill } from "@/lib/i18n";
import type { GameId, PublicEntity, StampStatus } from "@/lib/types";
import { guestName } from "@/features/guest/device";
import { Field, SubmitRow, VenueShell, fieldClass } from "@/features/venue/venue-shell";
import { HEIGHT, WIDTH, type Direction, type Game, type GameFactory, type Palette } from "./engine";
import { createFalafelHop } from "./falafel-hop";
import { createKaakStack } from "./kaak-stack";
import { createOliveTrail } from "./olive-trail";
import { createSoukDash } from "./souk-dash";

const factories: Record<GameId, { create: GameFactory; arrows: boolean }> = {
  "falafel-hop": { create: createFalafelHop, arrows: false },
  "olive-trail": { create: createOliveTrail, arrows: true },
  "souk-dash": { create: createSoukDash, arrows: true },
  "kaak-stack": { create: createKaakStack, arrows: false },
};

const bestKey = (id: GameId) => `tawla-game-best:${id}`;
const bestChanged = "tawla-game-best";

function subscribeBest(onChange: () => void): () => void {
  window.addEventListener(bestChanged, onChange);
  return () => window.removeEventListener(bestChanged, onChange);
}

function useBest(id: GameId): number {
  const raw = useSyncExternalStore(subscribeBest, () => window.localStorage.getItem(bestKey(id)), () => null);
  return Number(raw) || 0;
}

function saveBest(id: GameId, score: number): void {
  if (score > (Number(window.localStorage.getItem(bestKey(id))) || 0)) {
    window.localStorage.setItem(bestKey(id), String(score));
    window.dispatchEvent(new Event(bestChanged));
  }
}

/** "While you wait": the business's mini games, from the menu and the order pages. */
export function PlayScreen({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = use(params);
  const { order, game, back } = use(searchParams);
  const { t } = useLocale();
  return (
    <VenueShell slug={slug} title={t("miniGames")}>
      {(entity) =>
        entity.options.games?.enabled ? (
          <Arcade
            entity={entity}
            orderId={typeof order === "string" ? order : undefined}
            initialGame={typeof game === "string" ? (game as GameId) : undefined}
            backHref={typeof back === "string" && back.startsWith(`/r/${slug}/`) ? back : undefined}
          />
        ) : (
          <p className="px-8 py-20 text-center text-muted">{t("serviceNotOffered")}</p>
        )
      }
    </VenueShell>
  );
}

function Arcade({ entity, orderId, initialGame, backHref }: { entity: PublicEntity; orderId?: string; initialGame?: GameId; backHref?: string }) {
  const { t } = useLocale();
  const [selected, setSelected] = useState<GameId | null>(initialGame && initialGame in factories ? initialGame : null);
  const prizeScore =
    entity.options.games?.stampScore && entity.options.stampCard.enabled && entity.access.features.includes("rewards") ? entity.options.games.stampScore : undefined;
  const back = backHref ?? (orderId ? `/r/${entity.slug}/pickup?order=${orderId}` : `/${entity.slug}`);

  if (selected) {
    return <GameView id={selected} entity={entity} orderId={orderId} prizeScore={prizeScore} onBack={() => setSelected(null)} />;
  }
  return (
    <>
      <p className="text-sm text-muted">{t("gamesIntro")}</p>
      {prizeScore ? (
        <p className="flex items-center gap-2 rounded-2xl bg-gold/15 p-3 text-sm font-semibold">
          <Stamp className="size-5 text-cedar" />
          {orderId ? fill(t("gamesPrize"), { score: prizeScore }) : fill(t("gamesPrizeOrderFirst"), { score: prizeScore })}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        {games.map((game) => (
          <GameTile key={game.id} id={game.id} onPlay={() => setSelected(game.id)} />
        ))}
      </div>
      <a href={back} className="mx-auto flex items-center gap-1 text-sm font-semibold text-cedar">
        <ChevronLeft className="size-4 rtl:rotate-180" />
        {orderId ? t("backToMyOrder") : t("backToMenuLink")}
      </a>
    </>
  );
}

function GameTile({ id, onPlay }: { id: GameId; onPlay: () => void }) {
  const { t, pick } = useLocale();
  const game = games.find((entry) => entry.id === id)!;
  const best = useBest(id);
  return (
    <button type="button" onClick={onPlay} className="flex flex-col items-start gap-1 rounded-3xl border border-sand bg-white p-4 text-start shadow-sm">
      <span className="text-4xl" aria-hidden>
        {game.emoji}
      </span>
      <span className="font-display text-lg font-bold">{pick(game.name)}</span>
      <span className="text-xs text-muted">{pick(game.how)}</span>
      <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-cedar">
        <Trophy className="size-3.5" />
        {t("bestScore")}: {best}
      </span>
    </button>
  );
}

type Status = "ready" | "playing" | "over";

function readPalette(element: HTMLElement): Palette {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    primary: read("--color-cedar", "#1f6f4a"),
    accent: read("--color-gold", "#d9a441"),
    surface: read("--color-cream", "#faf6ef"),
    ink: read("--color-ink", "#1d2320"),
    sand: read("--color-sand", "#efe6d6"),
    danger: read("--color-terracotta", "#c8553d"),
  };
}

function GameView({ id, entity, orderId, prizeScore, onBack }: { id: GameId; entity: PublicEntity; orderId?: string; prizeScore?: number; onBack: () => void }) {
  const { t, pick } = useLocale();
  const info = games.find((entry) => entry.id === id)!;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [status, setStatus] = useState<Status>("ready");
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const best = useBest(id);
  const { arrows } = factories[id];

  // A fresh game each round; the loop runs while the round is being played.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = WIDTH * ratio;
    canvas.height = HEIGHT * ratio;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const game = factories[id].create(readPalette(canvas), Math.random);
    gameRef.current = game;
    game.draw(ctx);
    if (status !== "playing") {
      return;
    }
    let frame = 0;
    let last = performance.now();
    let shown = -1;
    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      game.step(dt);
      game.draw(ctx);
      if (game.score() !== shown) {
        shown = game.score();
        setScore(shown);
      }
      if (game.over()) {
        // A last few frames so falling pieces finish.
        saveBest(id, game.score());
        window.setTimeout(() => setStatus("over"), 350);
        return;
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
    // `round` restarts the game; status changes start and stop the loop.
  }, [id, round, status]);

  const tap = useCallback(() => gameRef.current?.tap?.(), []);
  const steer = useCallback((direction: Direction) => gameRef.current?.direction?.(direction), []);

  useEffect(() => {
    if (status !== "playing") {
      return;
    }
    const keys: Record<string, Direction> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };
    const onKey = (event: KeyboardEvent) => {
      if (keys[event.key]) {
        event.preventDefault();
        steer(keys[event.key]);
      } else if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, steer, tap]);

  // Swipes steer the direction games; any touch is a tap for the others.
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    if (status !== "playing") {
      return;
    }
    swipeStart.current = { x: event.clientX, y: event.clientY };
    tap();
  };
  const onPointerUp = (event: React.PointerEvent) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || !arrows) {
      return;
    }
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
      steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    }
  };

  const start = () => {
    setScore(0);
    setRound((value) => value + 1);
    setStatus("playing");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <button type="button" onClick={onBack} className="flex items-center gap-1 text-sm font-semibold text-cedar">
          <ChevronLeft className="size-4 rtl:rotate-180" />
          {t("allGames")}
        </button>
        <span className="flex items-center gap-1 text-sm font-semibold">
          <Trophy className="size-4 text-gold" />
          {t("bestScore")}: {best}
        </span>
      </div>
      <div className="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-3xl border border-sand shadow-sm" dir="ltr">
        <canvas
          ref={canvasRef}
          className="block aspect-[3/4] w-full touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          aria-label={pick(info.name)}
          data-testid="game-canvas"
          data-score={score}
          data-status={status}
        />
        {status !== "playing" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/45 p-6 text-center text-white" dir="auto">
            <Gamepad2 className="size-10" />
            <p className="font-display text-2xl font-bold">{pick(info.name)}</p>
            {status === "over" ? (
              <p className="text-lg font-semibold" role="status">
                {fill(t("gameScore"), { score })}
              </p>
            ) : (
              <p className="text-sm text-white/90">{pick(info.how)}</p>
            )}
            <Button variant="light" className="px-6" onClick={start}>
              {status === "over" ? <RotateCcw className="size-4" /> : <Play className="size-4" />}
              {status === "over" ? t("playAgain") : t("play")}
            </Button>
          </div>
        ) : null}
      </div>
      {arrows ? <ArrowPad onDirection={steer} disabled={status !== "playing"} /> : null}
      {status === "over" && prizeScore && orderId && score >= prizeScore ? <ClaimStamp entity={entity} game={id} score={score} orderId={orderId} /> : null}
    </div>
  );
}

function ArrowPad({ onDirection, disabled }: { onDirection: (direction: Direction) => void; disabled: boolean }) {
  const { t } = useLocale();
  const button = (direction: Direction, Icon: typeof ArrowUp, label: string, area: string) => (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(event) => {
        event.preventDefault();
        onDirection(direction);
      }}
      className={cn("grid size-14 place-items-center rounded-2xl bg-cedar text-white shadow active:scale-95 disabled:opacity-40", area)}
    >
      <Icon className="size-6" />
    </button>
  );
  return (
    <div className="mx-auto grid w-max grid-cols-3 grid-rows-2 gap-2" dir="ltr">
      {button("up", ArrowUp, t("up"), "col-start-2")}
      {button("left", ArrowLeft, t("left"), "col-start-1 row-start-2")}
      {button("down", ArrowDown, t("down"), "col-start-2 row-start-2")}
      {button("right", ArrowRight, t("right"), "col-start-3 row-start-2")}
    </div>
  );
}

/** The score won a stamp on the stamp card (once per order). */
function ClaimStamp({ entity, game, score, orderId }: { entity: PublicEntity; game: GameId; score: number; orderId: string }) {
  const { t, locale } = useLocale();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState(() => guestName.get());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StampStatus | null>(null);

  const claim = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await api<StampStatus>(`/api/restaurants/${entity.slug}/games/stamp`, { method: "POST", body: { orderId, game, score, phone, name, locale } }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t("somethingWrong"));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <Card className="space-y-1 text-center">
        <Stamp className="mx-auto size-8 text-cedar" />
        <p className="font-bold">{t("gameStampWon")}</p>
        <p className="text-sm text-muted">{fill(t("stampProgress"), { stamps: result.stamps, needed: result.stampsNeeded })}</p>
        {result.rewardCode ? (
          <p className="font-mono text-lg font-bold" dir="ltr">
            {result.rewardCode}
          </p>
        ) : null}
      </Card>
    );
  }
  return (
    <Card className="space-y-3">
      <p className="flex items-center gap-2 font-bold">
        <Stamp className="size-5 text-cedar" />
        {t("gameWonStamp")}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Field label={t("yourName")}>
          <input value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} />
        </Field>
        <Field label={t("phone")}>
          <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" placeholder="03 123 456" dir="ltr" className={fieldClass} />
        </Field>
      </div>
      <SubmitRow busy={busy} disabled={phone.trim().length < 6} label={t("collectStamp")} error={error} onClick={() => void claim()} />
    </Card>
  );
}
