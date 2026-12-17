import { create } from "zustand";

export type BandKey = "bass" | "mid" | "treble" | "overall";
export type WallId = "back" | "left" | "right" | "ceiling" | "floor";

export interface WallParams {
  /** Base hue in degrees (0-360). */
  hue: number;
  /** Which frequency band nudges this wall beyond the shared pulse. */
  band: BandKey;
  /** 0..1 — how much this wall leans on its own band vs. the shared pulse. */
  variance: number;
}

export interface VJParams {
  walls: Record<WallId, WallParams>;
  /** Degrees/sec — very slow overall hue drift across the whole room. */
  hueDriftSpeed: number;
  cues: {
    bassThreshold: number;
    midThreshold: number;
    trebleThreshold: number;
  };
  ripple: {
    idleSpeed: number;
    /** Multiplies the cue pulse (0..~1.3) into extra travel speed. */
    hitSpeedGain: number;
    idleStrength: number;
    maxStrength: number;
    strengthGain: number;
    ringWidthBase: number;
    ringWidthGain: number;
    /** 0..1 — how often a bass cue picks the full concentric ring vs. a
     *  narrower wall subset. Higher = more often the whole room lights up. */
    fullRingOdds: number;
  };
  camera: {
    /** World units of forward travel at the drift's peak. */
    driftSpan: number;
    /** Seconds for one full forward-and-back drift cycle. */
    driftPeriod: number;
    /** Per-frame ease rate toward the cursor-steered look target. */
    lookSensitivity: number;
    yawRange: number;
    pitchRange: number;
    /** When true, the cursor/touch-steered look is disabled everywhere
     *  this room renders — the live Listening Room included, for every
     *  visitor, not just in /vj's own preview. The camera still does its
     *  slow automatic forward drift; only the "look around by moving your
     *  cursor" part is held dead-center. */
    locked: boolean;
  };
  global: {
    exposure: number;
    /** 0.5 = the room's original, unmodified look — the midpoint, not an
     *  endpoint, so there's room to go clearer than the original design,
     *  not just hazier than it. Toward 1: increasingly frosted glass —
     *  seams fade, color desaturates toward milky white, the vanishing
     *  point loses contrast, and the ripple cascade spreads into a wider,
     *  softer glow. Toward 0: increasingly clear/vivid *beyond* the
     *  original design — crisper seams, deeper color, more contrast, a
     *  tighter ripple. This is the room surface's own built-in clarity,
     *  independent of `haze` below. */
    frostedness: number;
    /** 0..1 — a separate, independent atmospheric glow/bloom in the air,
     *  on top of whatever frostedness the glass itself has. Unlike
     *  frostedness this doesn't change the walls' own look, just how much
     *  soft light haze washes over the brightest parts of the scene. */
    haze: number;
    vignetteDarkness: number;
    /** Seconds-ish rate for how fast a wall's hue actually catches up to
     *  where a cue/drift has pushed it, instead of snapping there the
     *  instant the cue fires. Low = a slow, lingering gradient wash
     *  between colors; high = a quicker (but still gradual, never a hard
     *  cut) wash. The room automatically washes faster right after a big
     *  hit (bass) and more slowly after a small one (treble) on top of
     *  whatever this is set to — this just scales that overall feel. */
    colorWashSpeed: number;
    /** How many square picture-frame panels tile the tunnel's length.
     *  Higher = more panels, packed closer together (tighter, busier
     *  seams); lower = fewer panels, spaced further apart (sparser,
     *  calmer). Purely a spacing/density control — doesn't change the
     *  tunnel's actual size. */
    panelCount: number;
    /** How aggressively the camera zooms in on narrow (portrait) screens
     *  so the tunnel actually fills the frame instead of reading as a
     *  small square marooned in a sea of background. Three.js's camera
     *  FOV is always the *vertical* field of view — on a tall phone
     *  screen the same FOV that looks right on a landscape monitor
     *  leaves a lot of empty headroom above/below the room. 0 = no
     *  adjustment (the old, un-zoomed behavior); higher = more
     *  aggressive zoom on narrow screens. Landscape/square screens
     *  (aspect >= 1, e.g. any normal desktop window) are never
     *  affected — this only ever kicks in below that. */
    narrowScreenZoom: number;
  };
}

// Hue degrees for ROOMS[0].palette's primary/secondary/accent hex colors
// (#7fb8c9 / #c9a8d6 / #f2e9dc), computed once ahead of time rather than
// imported from rooms.ts at module load — rooms.ts -> CubeRoom.tsx ->
// this file would otherwise be a real circular import (rooms.ts also
// needs VJParams's *type*, which is type-only and erased, but the value
// import the other direction is not, and broke the production build with
// a "Cannot access before initialization" error). These are purely the
// fallback starting point shown in /vj when nothing's ever been saved —
// they don't need to react to a future palette change.
const PRIMARY_HUE = 193.78;
const SECONDARY_HUE = 283.04;
const ACCENT_HUE = 35.46;

/** The values CubeRoom.tsx / RoomCanvas.tsx had hardcoded before the VJ
 *  override layer existed — this is the room's look if nothing is ever
 *  saved from /vj, and the baseline every slider in /vj starts from. */
export const DEFAULT_VJ_PARAMS: VJParams = {
  walls: {
    back: { hue: PRIMARY_HUE, band: "mid", variance: 0.35 },
    left: { hue: SECONDARY_HUE, band: "treble", variance: 0.45 },
    right: { hue: SECONDARY_HUE, band: "treble", variance: 0.45 },
    ceiling: { hue: ACCENT_HUE, band: "overall", variance: 0.2 },
    floor: { hue: ACCENT_HUE, band: "bass", variance: 0.4 },
  },
  hueDriftSpeed: 1.1,
  cues: {
    bassThreshold: 0.8,
    midThreshold: 0.82,
    trebleThreshold: 0.85,
  },
  ripple: {
    idleSpeed: 0.02,
    hitSpeedGain: 2.6,
    idleStrength: 0.015,
    maxStrength: 0.62,
    strengthGain: 0.58,
    ringWidthBase: 0.1,
    ringWidthGain: 0.34,
    fullRingOdds: 0.5,
  },
  camera: {
    driftSpan: 16,
    driftPeriod: 42,
    lookSensitivity: 0.04,
    yawRange: 0.5,
    pitchRange: 0.25,
    locked: false,
  },
  global: {
    exposure: 1.0,
    // Starts at the midpoint (0.5) so the room's default look is exactly
    // its original, unmodified design — dialing toward 1 frosts it,
    // dialing toward 0 pushes it clearer/more vivid than that original
    // design ever was.
    frostedness: 0.5,
    // Roughly matches the old fixed bloom look (intensity 0.22,
    // threshold 0.92) so the *overall* ambient glow doesn't jump when
    // this replaces the old 3-slider bloom setup — see haze's mapping in
    // RoomCanvas.tsx.
    haze: 0.3,
    vignetteDarkness: 0.4,
    // A gradual, visible wash rather than a snap — tuned so a quiet
    // passage's color change takes roughly a second or two, while a big
    // bass hit washes in noticeably faster on top of this (see
    // CubeRoom.tsx's cascadePulse-scaled rate).
    colorWashSpeed: 1.1,
    panelCount: 60,
    // Tuned by eye against an iPhone-width (~375px, aspect ~0.46)
    // viewport: fills noticeably more of the screen while still clearly
    // reading as a tunnel (not so zoomed-in it looks like a flat wall).
    narrowScreenZoom: 1.6,
  },
};

function deepMerge<T>(base: T, partial: unknown): T {
  if (
    typeof partial !== "object" ||
    partial === null ||
    typeof base !== "object" ||
    base === null
  ) {
    return (partial === undefined ? base : (partial as T));
  }
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const key of Object.keys(partial as Record<string, unknown>)) {
    const baseVal = (base as Record<string, unknown>)[key];
    const partialVal = (partial as Record<string, unknown>)[key];
    out[key] =
      typeof baseVal === "object" && baseVal !== null
        ? deepMerge(baseVal, partialVal)
        : partialVal ?? baseVal;
  }
  return out as T;
}

/** Fills in anything missing from a partial/saved params object with the
 *  current defaults, so adding a new knob later never breaks an older
 *  saved look. */
export function mergeVJParams(partial?: Partial<VJParams> | null): VJParams {
  if (!partial) return DEFAULT_VJ_PARAMS;
  return deepMerge(DEFAULT_VJ_PARAMS, partial);
}

interface VJStore {
  params: VJParams;
  /** True once the panel's local state has diverged from what's saved. */
  dirty: boolean;
  setWall: (id: WallId, patch: Partial<WallParams>) => void;
  setHueDriftSpeed: (v: number) => void;
  setCue: (key: keyof VJParams["cues"], v: number) => void;
  setRipple: (key: keyof VJParams["ripple"], v: number) => void;
  setCamera: (key: keyof Omit<VJParams["camera"], "locked">, v: number) => void;
  setCameraLocked: (v: boolean) => void;
  setGlobal: (key: keyof VJParams["global"], v: number) => void;
  load: (params: VJParams) => void;
  resetToDefaults: () => void;
  markSaved: () => void;
}

/** Live-editing store for the /vj panel only — the public Listening Room
 *  never imports this; it receives a plain VJParams object as a prop
 *  (see getSavedVJParams in vj-persistence.ts). */
export const useVJStore = create<VJStore>((set) => ({
  params: DEFAULT_VJ_PARAMS,
  dirty: false,
  setWall: (id, patch) =>
    set((s) => ({
      params: { ...s.params, walls: { ...s.params.walls, [id]: { ...s.params.walls[id], ...patch } } },
      dirty: true,
    })),
  setHueDriftSpeed: (v) => set((s) => ({ params: { ...s.params, hueDriftSpeed: v }, dirty: true })),
  setCue: (key, v) =>
    set((s) => ({ params: { ...s.params, cues: { ...s.params.cues, [key]: v } }, dirty: true })),
  setRipple: (key, v) =>
    set((s) => ({ params: { ...s.params, ripple: { ...s.params.ripple, [key]: v } }, dirty: true })),
  setCamera: (key, v) =>
    set((s) => ({ params: { ...s.params, camera: { ...s.params.camera, [key]: v } }, dirty: true })),
  setCameraLocked: (v) =>
    set((s) => ({ params: { ...s.params, camera: { ...s.params.camera, locked: v } }, dirty: true })),
  setGlobal: (key, v) =>
    set((s) => ({ params: { ...s.params, global: { ...s.params.global, [key]: v } }, dirty: true })),
  load: (params) => set({ params, dirty: false }),
  resetToDefaults: () => set({ params: DEFAULT_VJ_PARAMS, dirty: true }),
  markSaved: () => set({ dirty: false }),
}));
