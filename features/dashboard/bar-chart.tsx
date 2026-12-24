"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { cn } from "@/components/ui";
import { useLocale } from "@/components/locale-provider";

export type Bar = {
  key: string;
  value: number;
  /** Under the bar; leave most of them out so they don't collide. */
  tick?: string;
  /** What the bar stands for ("Fri 18 Dec"), and its numbers, shown when it is touched. */
  name: string;
  detail: string;
  /** Not finished (today so far): drawn lighter. */
  partial?: boolean;
};

/**
 * One series of bars, with a number on the highest. `highlight`: the bar the chart is about; the others are lighter.
 * The line above the plot says `summary`, or the bar under the finger, mouse or arrow keys.
 * Time runs in the reading direction, so right to left in Arabic. Screen readers get a table instead.
 */
export function BarChart({ bars, highlight, summary, label, columns }: { bars: Bar[]; highlight?: number | null; summary: string; label: string; columns: [string, string] }) {
  const { locale } = useLocale();
  const [picked, setPicked] = useState<number | null>(null);
  const active = picked !== null && picked < bars.length ? picked : null;
  const top = Math.max(...bars.map((bar) => bar.value), 1);
  const highest = bars.findIndex((bar) => bar.value === top);
  const rtl = locale === "ar";

  const pickAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    const index = Math.floor((rtl ? 1 - share : share) * bars.length);
    setPicked(Math.max(0, Math.min(bars.length - 1, index)));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[event.key];
    if (step) {
      event.preventDefault();
      setPicked(Math.max(0, Math.min(bars.length - 1, active === null ? (step > 0 ? 0 : bars.length - 1) : active + step)));
    } else if (event.key === "Escape") {
      setPicked(null);
    }
  };

  return (
    <div className="relative">
      <p className="min-h-10 text-sm" aria-live="polite">
        {active === null ? (
          <span className="text-muted">{summary}</span>
        ) : (
          <>
            <span className="font-semibold">{bars[active].name}</span>
            <span className="block text-muted">{bars[active].detail}</span>
          </>
        )}
      </p>
      <div
        role="group"
        aria-label={label}
        tabIndex={0}
        onPointerDown={pickAt}
        onPointerMove={pickAt}
        onPointerLeave={(event) => event.pointerType === "mouse" && setPicked(null)}
        onBlur={() => setPicked(null)}
        onKeyDown={onKeyDown}
        className="mt-2 flex h-36 cursor-pointer touch-pan-y items-end border-b border-sand pt-5 outline-offset-4"
      >
        {bars.map((bar, index) => (
          <span key={bar.key} aria-hidden className="relative flex h-full min-w-0 flex-1 items-end justify-center px-px">
            <span
              className={cn(
                "relative block w-full max-w-6 rounded-t transition-colors",
                index === active ? "bg-ink" : bar.partial || (typeof highlight === "number" && index !== highlight) ? "bg-cedar/45" : "bg-cedar",
              )}
              style={{ height: bar.value ? `max(3px, ${(bar.value / top) * 100}%)` : 0 }}
            >
              {index === highest ? (
                <span className="absolute inset-x-0 bottom-full mb-0.5 flex justify-center text-[11px] font-semibold tabular-nums">{bar.value}</span>
              ) : null}
            </span>
          </span>
        ))}
      </div>
      <div aria-hidden className="mt-1 flex h-4 text-[11px] text-muted">
        {bars.map((bar) => (
          <span key={bar.key} className="flex min-w-0 flex-1 justify-center overflow-visible whitespace-nowrap tabular-nums">
            {bar.tick}
          </span>
        ))}
      </div>
      {/* The wrapper is what is hidden: a table grows past the 1px it is given, and widens the page in Arabic. */}
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{columns[0]}</th>
              <th scope="col">{columns[1]}</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((bar) => (
              <tr key={bar.key}>
                <th scope="row">{bar.name}</th>
                <td>{bar.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
