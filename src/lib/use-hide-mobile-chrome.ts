"use client";

import { useEffect } from "react";

/**
 * Mobile Safari's own address bar/toolbar only shrinks in response to an
 * actual scroll gesture on the page — there's no meta tag or CSS that can
 * ask it to collapse. A page that exactly fills the viewport (100lvh,
 * what the room is sized to — see globals.css and Experience.tsx) has
 * nothing to scroll into, so on a plain visit Safari just leaves its full
 * chrome sitting there permanently, with the toolbar covering the bottom
 * of the room, which is the "distracting" part the visualizer should be
 * free of. globals.css makes the document one pixel taller than that so
 * there's *something* to scroll into; this hook does the actual
 * (invisible, 1px) scroll for the visitor, which is what triggers Safari
 * to collapse its bars — the same thing that happens automatically when
 * scrolling an ordinary page, reproduced here since the room itself has
 * nothing to scroll (it uses touch/pointer drags for looking around
 * instead).
 *
 * Re-run on load, on the next tick (some versions of Safari ignore a
 * nudge that happens before layout settles), on orientation change, and
 * on pageshow (returning via the back/forward cache skips a fresh mount)
 * — a resize or rotation resets Safari's chrome back to fully expanded,
 * so the nudge has to repeat rather than only ever firing once. Also
 * exposes `nudge` itself so a real pointer/touch gesture elsewhere (see
 * RoomCanvas.tsx) can call it from inside that gesture's own handler —
 * newer Safari versions are considerably more consistent about actually
 * collapsing the toolbar for a scroll that happens synchronously inside
 * a real user gesture than for one a timer/rAF fires on its own.
 */
// Standalone (not just inside the hook below) so a real pointer/touch
// gesture elsewhere -- see RoomCanvas.tsx's pointerdown handler -- can
// call the exact same nudge from inside that gesture's own handler.
// Newer Safari versions are considerably more consistent about actually
// collapsing the toolbar for a scroll that happens synchronously inside
// a real user gesture than for one a timer/rAF fires on its own, so the
// room's first look-around touch doubles as another attempt at this,
// on top of the mount/resize/orientation attempts below.
export function nudgeToCollapseMobileChrome() {
  window.scrollTo(0, 1);
}

export function useHideMobileChrome() {
  useEffect(() => {
    const nudge = nudgeToCollapseMobileChrome;

    nudge();
    const raf = requestAnimationFrame(nudge);
    const timer = window.setTimeout(nudge, 300);

    window.addEventListener("orientationchange", nudge);
    window.addEventListener("resize", nudge);
    window.addEventListener("pageshow", nudge);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("orientationchange", nudge);
      window.removeEventListener("resize", nudge);
      window.removeEventListener("pageshow", nudge);
    };
  }, []);
}
