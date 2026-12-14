"use client";

import { useEffect, useRef } from "react";
import { SPIRAL_CELLS } from "@/lib/spiral-cells";

const ORIGIN = 38.0;
const PITCH = 36.93;
const CELL = 34.7;
const RADIUS = 9.6;

/**
 * The Vii spiral mark (option C), drawn inline so it can restart on
 * scroll. Colour comes from `currentColor`: set text-glow on night
 * grounds, text-ink on paper. Never an accent colour, never rotated or
 * stretched, min 24px.
 *
 * mode:
 * - "loop"   draw, hold, erase, every 6s (hero)
 * - "signal" draws in once, finishes drawing, then a soft pulse
 *            runs from the centre down the tail, forever (landing page)
 * - "once"   draw in and stay drawn
 * - "static" no motion (favicon-ish uses, footer)
 * prefers-reduced-motion always shows it static (handled in CSS).
 */
export default function Spiral({
  mode = "loop",
  replayOnView = true,
  className = "",
  label = "Vii spiral",
  fit = "full",
}: {
  mode?: "loop" | "signal" | "once" | "static";
  replayOnView?: boolean;
  className?: string;
  label?: string;
  /** "full": the kit's 960x960 canvas, with its built-in empty margin.
   *  "tight": the canvas trimmed to the spiral's own bounds, so the visible
   *  mark is what gets centred and spaced (no stretching, same aspect). */
  fit?: "full" | "tight";
}) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg || mode === "static" || !replayOnView) return;
    // Restart the CSS animation whenever the mark scrolls back into view.
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          svg.querySelectorAll("rect").forEach((r) => {
            r.style.animation = "none";
            void r.getBoundingClientRect();
            r.style.animation = "";
          });
        }),
      { threshold: 0.4 },
    );
    io.observe(svg);
    return () => io.disconnect();
  }, [mode, replayOnView]);

  const modeClass =
    mode === "once"
      ? " vii-spiral--once"
      : mode === "signal"
        ? " vii-spiral--signal"
        : mode === "static"
          ? " vii-spiral--static"
          : "";

  return (
    <svg
      ref={ref}
      viewBox={fit === "tight" ? "38 185.7 810.3 662.6" : "0 0 960 960"}
      role="img"
      aria-label={label}
      className={`vii-spiral${modeClass} ${className}`}
    >
      <g fill="currentColor">
        {SPIRAL_CELLS.map(([col, row, order]) => (
          <rect
            key={`${col}-${row}`}
            x={(ORIGIN + col * PITCH).toFixed(1)}
            y={(ORIGIN + row * PITCH).toFixed(1)}
            width={CELL}
            height={CELL}
            rx={RADIUS}
            style={{ ["--o" as string]: order } as React.CSSProperties}
          />
        ))}
      </g>
    </svg>
  );
}
