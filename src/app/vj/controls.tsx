"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BandKey } from "@/lib/vj-params";

const BANDS: BandKey[] = ["bass", "mid", "treble", "overall"];

/** A small "?" that reveals a plain-language explanation on click/tap.
 *
 *  This used to be a pure CSS <details> popover, but the panel it lives in
 *  scrolls (overflow-y-auto), which in most browsers forces overflow-x to
 *  clip too — so a tooltip opening near the panel's left edge got cut off
 *  by that scroll container instead of floating over the preview. Instead,
 *  this measures the "?" button's own position and renders the popover in
 *  a portal straight onto document.body, as position: fixed — so it's
 *  never clipped by any scrolling ancestor and always clamped to stay
 *  fully on-screen. Internal tool only, not part of the public design
 *  system. */
export function InfoTip({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function reposition() {
      const el = btnRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const width = Math.min(230, window.innerWidth * 0.8);
      const margin = 8;
      // Prefer opening leftward from the icon's right edge (where most of
      // these sit, well into a row); flip/clamp so it never runs off
      // either side of the viewport.
      let left = rect.right - width;
      if (left < margin) left = rect.left;
      left = Math.min(Math.max(left, margin), window.innerWidth - width - margin);
      let top = rect.bottom + 6;
      // Flip above the icon if there's not enough room below.
      const approxHeight = 140;
      if (top + approxHeight > window.innerHeight - margin) {
        top = Math.max(margin, rect.top - approxHeight - 6);
      }
      setPos({ top, left });
    }

    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (btnRef.current && !btnRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label="What does this do?"
        aria-expanded={open}
        className="vj-infotip-trigger"
        onClick={() => setOpen((o) => !o)}
      >
        ?
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            className="vj-infotip-body type-meta normal-case text-paper-2/90"
            style={{ position: "fixed", top: pos.top, left: pos.left }}
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
  info,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** Optional custom display for the current value (defaults to 2dp). */
  format?: (v: number) => string;
  /** Plain-language explanation shown behind the label's "?" button. */
  info?: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="type-meta mb-1 flex items-center justify-between text-paper-2/70">
        <span className="inline-flex items-center">
          {label}
          {info && <InfoTip>{info}</InfoTip>}
        </span>
        <span className="text-glow">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="vj-slider w-full"
      />
    </label>
  );
}

export function BandPicker({
  value,
  onChange,
}: {
  value: BandKey;
  onChange: (band: BandKey) => void;
}) {
  return (
    <div className="flex gap-1">
      {BANDS.map((band) => (
        <button
          key={band}
          type="button"
          onClick={() => onChange(band)}
          className={`type-meta flex-1 border px-1.5 py-1 normal-case transition-colors ${
            value === band
              ? "border-screen-blue bg-screen-blue text-glow"
              : "border-paper-2/30 text-paper-2/60 hover:border-paper-2/60"
          }`}
        >
          {band}
        </button>
      ))}
    </div>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-paper-2/15 px-5 py-5 last:border-b-0">
      <h2 className="type-label mb-4 text-sm text-screen-blue normal-case">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
