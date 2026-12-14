"use client";

import type { BandKey } from "@/lib/vj-params";

const BANDS: BandKey[] = ["bass", "mid", "treble", "overall"];

/** A small "?" that reveals a plain-language explanation on click/tap —
 *  pure HTML <details>, no JS state needed, works the same on touch and
 *  desktop. Internal tool only, not part of the public design system. */
export function InfoTip({ children }: { children: React.ReactNode }) {
  return (
    <details className="vj-infotip">
      <summary aria-label="What does this do?">?</summary>
      <div className="vj-infotip-body type-meta normal-case text-paper-2/90">{children}</div>
    </details>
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
