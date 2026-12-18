"use client";

import { Canvas } from "@react-three/fiber";
import { EffectComposer, Bloom, Vignette } from "@react-three/postprocessing";
import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import type { Room } from "@/types/room";
import { SCENES } from "@/lib/rooms";
import { AnalyserProvider } from "@/lib/audio-context";
import { useExperience } from "@/lib/store";
import { CAMERA_BASE_Z, BASE_FOV } from "@/components/scenes/CubeRoom";
import { DEFAULT_VJ_PARAMS, type VJParams } from "@/lib/vj-params";
import { nudgeToCollapseMobileChrome } from "@/lib/use-hide-mobile-chrome";

// Recenter gesture thresholds — a manual double-click/double-tap detector
// rather than the native `dblclick` event. `dblclick` doesn't reliably
// synthesize from touch here because this wrapper sets touch-action: none
// (see below) to stop iOS's own scroll/bounce gesture, and some mobile
// browsers skip synthesizing dblclick once a listener has claimed touch
// handling that way. Tracking pointerdown timing + distance ourselves
// works identically for mouse and touch.
const DOUBLE_TAP_MAX_MS = 350;
const DOUBLE_TAP_MAX_PX = 24;

export default function RoomCanvas({
  room,
  analyser,
  vjParams = DEFAULT_VJ_PARAMS,
}: {
  room: Room;
  analyser: AnalyserNode | null;
  /** Live-tunable look overrides from /vj — see CubeRoom's own params prop. */
  vjParams?: VJParams;
}) {
  const setPointer = useExperience((s) => s.setPointer);
  const SceneComponent = SCENES[room.scene];
  // Reads straight from the (possibly unsaved, in /vj) params rather than
  // a separate prop — this is what lets a visitor on the live Listening
  // Room get the same lock once it's saved from /vj, with no extra
  // wiring needed in Experience.tsx.
  const cameraLocked = vjParams.camera.locked;

  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  // A lower devicePixelRatio ceiling on narrow/portrait screens (phones
  // held upright -- the ones hitting real-device GPU crashes) than on
  // landscape/desktop windows. Every pixel of buffer feeds both the main
  // render AND the Bloom pass's own chain of mip-level render targets
  // (see the EffectComposer below), so dropping from a 2x to a 1.5x cap
  // on a typical ~390pt-wide phone is a real reduction in the GPU memory
  // this scene holds at once, not just a cosmetic tweak -- worth trying
  // first since it is the single biggest lever available without
  // touching the room's actual look. Computed once per mount (not on
  // live resize/rotation) -- this is specifically about the steady-state
  // footprint, not a reason to re-trigger GL context work mid-session.
  const dprCap = useMemo<[number, number]>(() => {
    if (typeof window === "undefined") return [1, 2];
    return window.innerWidth < window.innerHeight ? [1, 1.5] : [1, 2];
  }, []);

  // Snap back to dead-center the moment the lock engages, then hold it
  // there by ignoring pointer input below — CubeRoom's own per-frame
  // easing (toward the store's `pointer` value) carries it there and
  // keeps it put with no further changes needed.
  useEffect(() => {
    if (cameraLocked) setPointer(0.5, 0.5);
  }, [cameraLocked, setPointer]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (cameraLocked) return;
      const x = e.clientX / window.innerWidth;
      const y = e.clientY / window.innerHeight;
      setPointer(x, y);
    },
    [setPointer, cameraLocked]
  );

  // Double-click (desktop) / double-tap (mobile) recenters the camera
  // straight down the tunnel. CubeRoom already eases camera.rotation
  // toward a target derived from the store's `pointer` value every frame
  // (see its useFrame), so recentering is just resetting pointer back to
  // its dead-center default (0.5, 0.5) — the existing per-frame easing
  // smoothly carries the camera back on its own, no new animation needed.
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Piggybacks the Safari-chrome-collapse nudge onto the room's own
      // first real touch -- see nudgeToCollapseMobileChrome's doc
      // comment for why that's more reliable than the mount/resize-timed
      // attempts alone. Unconditional (ahead of the cameraLocked check
      // below) since it has nothing to do with the look-around gesture
      // itself.
      nudgeToCollapseMobileChrome();
      if (cameraLocked) return;
      const now = performance.now();
      const last = lastTapRef.current;
      if (
        last &&
        now - last.time <= DOUBLE_TAP_MAX_MS &&
        Math.hypot(e.clientX - last.x, e.clientY - last.y) <= DOUBLE_TAP_MAX_PX
      ) {
        setPointer(0.5, 0.5);
        lastTapRef.current = null;
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    },
    [setPointer, cameraLocked]
  );

  return (
    // touch-action: none keeps a finger-drag over the empty tunnel from
    // triggering iOS's own scroll/bounce gesture — html/body already stop
    // the page itself from rubber-banding (see globals.css), but a touch
    // that starts directly on the canvas can otherwise still kick off a
    // native scroll before that ever kicks in. Scoped to this wrapper
    // only (not the whole page) so the volume slider in RoomHUD, which
    // sits in its own layer above this, keeps its normal touch dragging.
    <div
      className="absolute inset-0 touch-none"
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
    >
      <AnalyserProvider value={analyser}>
        <Canvas
          // Starts just inside the tunnel's front opening — CubeRoom then
          // takes over camera.position every frame (see its slow forward
          // drift) so this is just the pre-mount starting point.
          camera={{ position: [0, 0, CAMERA_BASE_Z], fov: BASE_FOV }}
          gl={{ antialias: true }}
          // Capped rather than left at the device's raw devicePixelRatio —
          // phones/tablets commonly report 3, and rendering this much
          // shader + Bloom/mipmapBlur post-processing at a full 3x buffer
          // is what actually turns "optimize for mobile" into dropped
          // frames rather than a sharper picture nobody can tell apart
          // from 2x on a phone screen.
          dpr={dprCap}
          onCreated={({ gl }) => {
            gl.setClearColor(room.palette.bg, 1);
          }}
        >
          <color attach="background" args={[room.palette.bg]} />
          <Suspense fallback={null}>
            <SceneComponent room={room} params={vjParams} />
          </Suspense>
          <EffectComposer>
            {/* The room's own "frosted glass" look (seam softness, color
                desaturation, depth contrast) is now built directly into
                CubeRoom's shader via params.global.frostedness — see
                frosted-glass-room.ts. This Bloom pass is purely the
                separate "haze": an atmospheric glow in the air, layered on
                top, independent of how frosted the glass itself is. One
                knob (haze) drives both intensity and threshold together so
                it reads as a single, intuitive "more/less atmosphere" dial
                rather than two technical sliders that have to be tuned
                against each other. mipmapBlur (a wide, multi-mip-level
                blur meant for soft cinematic glow) is dropped in favor of
                the plain default kernel, which spreads far less, so what
                bloom there is stays a tight highlight rather than a haze
                across the whole surface on its own. */}
            <Bloom
              intensity={vjParams.global.haze * 0.8}
              luminanceThreshold={0.95 - vjParams.global.haze * 0.55}
              luminanceSmoothing={0.2}
            />
            <Vignette eskil={false} offset={0.4} darkness={vjParams.global.vignetteDarkness} />
          </EffectComposer>
        </Canvas>
      </AnalyserProvider>
    </div>
  );
}
