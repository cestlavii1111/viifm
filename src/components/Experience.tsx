"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { useExperience } from "@/lib/store";
import { ROOMS } from "@/lib/rooms";
import { TRACKS } from "@/lib/tracks";
import {
  getAudioContext,
  primeAudioPlayback,
  useAudioEngine,
  useMediaSessionControls,
} from "@/lib/audio-engine";
import { useIdleTracker, IDLE_FADE_OUT_MS } from "@/lib/use-idle-tracker";
import { useHideMobileChrome } from "@/lib/use-hide-mobile-chrome";
import RoomHUD from "@/components/ui/RoomHUD";
import RoomCanvas from "@/components/RoomCanvas";
import { DEFAULT_VJ_PARAMS, type VJParams } from "@/lib/vj-params";

export default function Experience({
  initialParams = DEFAULT_VJ_PARAMS,
}: {
  /** The room's saved VJ look (see getSavedVJParams in vj-persistence.ts).
   *  Passed down from app/listening-room/page.tsx so the public site shows
   *  whatever was last saved from /vj, without needing the VJ panel's own
   *  live-editing store. */
  initialParams?: VJParams;
}) {
  const hasEntered = useExperience((s) => s.hasEntered);
  const roomIndex = useExperience((s) => s.roomIndex);
  const trackIndex = useExperience((s) => s.trackIndex);
  const isPlaying = useExperience((s) => s.isPlaying);
  const setIsPlaying = useExperience((s) => s.setIsPlaying);
  const volume = useExperience((s) => s.volume);
  const isIdle = useExperience((s) => s.isIdle);
  const nextTrack = useExperience((s) => s.nextTrack);
  const prevTrack = useExperience((s) => s.prevTrack);
  // The OS cursor can't fade — it's only ever fully shown or fully hidden —
  // so to make it disappear at the same moment the nav finishes fading
  // out (rather than vanishing instantly while the nav is still visibly
  // fading), hiding it is delayed by the nav's own fade-out duration.
  // Coming back is instant in both cases, so no delay is needed there.
  const [cursorHidden, setCursorHidden] = useState(false);

  const room = ROOMS[roomIndex];
  const track = TRACKS[trackIndex];
  // isPlaying stays false until the visitor's first gesture in the room
  // (see the unlock effect below).
  const { analyser } = useAudioEngine(
    track?.src,
    hasEntered && isPlaying,
    volume,
    nextTrack,
    track?.stream ?? false
  );
  // Lock-screen/control-center "now playing" info + hardware media-key
  // support — see the hook's own comment for why this also helps recover
  // playback the OS suspended while the screen was locked.
  useMediaSessionControls(
    track ? { title: track.title, artist: track.artist } : undefined,
    hasEntered && isPlaying,
    {
      onPlay: () => setIsPlaying(true),
      onPause: () => setIsPlaying(false),
      onNext: nextTrack,
      onPrev: prevTrack,
    }
  );
  // hasEntered is always true now that there's no entry gate.
  useIdleTracker(hasEntered);
  // Mobile Safari's address bar/toolbar otherwise sits there permanently
  // (see the hook) — run this from the very start (from first paint)
  // so it's already collapsed by the time the visitor enters the room.
  useHideMobileChrome();

  // Scoped scroll/zoom lock — see globals.css's `html.room-mode` rules.
  // Toggled on <html> only while this component is mounted (i.e. only on
  // the /listening-room route), so the rest of the site keeps normal
  // scrolling and pinch-zoom.
  useEffect(() => {
    document.documentElement.classList.add("room-mode");
    return () => {
      document.documentElement.classList.remove("room-mode");
    };
  }, []);

  // No entry gate: the room opens straight into the installation. Visitors
  // coming from the menu page's Listening Room link already have audio unlocked and
  // isPlaying set (see app/menu/page.tsx). For a direct visit, browsers only
  // allow sound after a user gesture, so:
  // - any first pointer/touch/key gesture unlocks the AudioContext (from
  //   inside that gesture's handler, which Safari requires), and
  // - the first click or key starts playback, unless that click landed on
  //   the play/pause button itself, whose own onClick will start it (doing
  //   both would cancel out). Deciding on `click` rather than pointerup
  //   matters: when the HUD is faded, a press can begin on the background
  //   and end on the button, and then no click reaches the button at all.
  useEffect(() => {
    const unlockAudio = () => {
      getAudioContext();
      const t = TRACKS[useExperience.getState().trackIndex];
      if (t?.src) primeAudioPlayback(t);
    };
    const unlockEvents = ["pointerup", "touchend", "keydown"] as const;
    const onFirstGesture = () => {
      unlockAudio();
      unlockEvents.forEach((ev) => window.removeEventListener(ev, onFirstGesture, true));
    };
    const onFirstClick = (e: Event) => {
      unlockAudio();
      const target = e.target as Element | null;
      const isTransportToggle = !!target?.closest?.(
        'button[aria-label="Play"], button[aria-label="Pause"]'
      );
      const state = useExperience.getState();
      if (!isTransportToggle && !state.isPlaying) state.setIsPlaying(true);
      window.removeEventListener("click", onFirstClick, true);
      window.removeEventListener("keydown", onFirstClick, true);
    };
    if (useExperience.getState().isPlaying) return; // arrived via [Enter]
    unlockEvents.forEach((ev) => window.addEventListener(ev, onFirstGesture, true));
    window.addEventListener("click", onFirstClick, true);
    window.addEventListener("keydown", onFirstClick, true);
    return () => {
      unlockEvents.forEach((ev) => window.removeEventListener(ev, onFirstGesture, true));
      window.removeEventListener("click", onFirstClick, true);
      window.removeEventListener("keydown", onFirstClick, true);
    };
  }, []);

  useEffect(() => {
    if (isIdle) {
      const timer = window.setTimeout(() => setCursorHidden(true), IDLE_FADE_OUT_MS);
      return () => window.clearTimeout(timer);
    }
    setCursorHidden(false);
  }, [isIdle]);

  return (
    <main
      className={`relative h-dvh w-full overflow-hidden bg-night text-glow ${
        hasEntered && cursorHidden ? "cursor-none" : ""
      }`}
      // Overrides the h-dvh class above with the real, JS-measured
      // viewport height (see use-hide-mobile-chrome.ts) once it's
      // available -- this is what keeps the room itself filling the
      // screen with no dark gap above Safari's toolbar, rather than
      // relying on a bare 100dvh read that doesn't always match the
      // actual visible area. Falls back to the same 100dvh the class
      // already provides before that first measurement lands.
      style={{ height: "var(--room-vh, 100dvh)" }}
    >

      <AnimatePresence mode="wait">
        {hasEntered && (
          <motion.div
            key={room.id}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.1, ease: "easeInOut" }}
          >
            <RoomCanvas room={room} analyser={analyser} vjParams={initialParams} />
            <RoomHUD room={room} />
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
