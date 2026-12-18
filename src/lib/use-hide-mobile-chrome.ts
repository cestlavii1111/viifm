"use client";

import { useEffect } from "react";

/**
 * Mobile Safari's own address bar/toolbar only shrinks in response to an
 * actual scroll gesture on the page — there's no meta tag or CSS that can
 * ask it to collapse. A page that exactly fills the viewport (100dvh) has
 * nothing to scroll into, so on a plain visit Safari just leaves its full
 * chrome sitting there permanently, above and below the room, which reads
 * as letterboxing even though the canvas underneath is already rendering
 * edge-to-edge. globals.css makes the document one pixel taller than the
 * viewport so there's *something* to scroll into; this hook does the
 * actual (invisible, 1px) scroll for the visitor, which is what triggers
 * Safari to collapse its bars. Re-run on load, on the next tick (some
 * versions of Safari ignore a nudge that happens before layout settles),
 * on orientation change, and on pageshow (returning via the
 * back/forward cache skips a fresh mount) — a resize or rotation resets
 * Safari's chrome back to fully expanded, so the nudge has to repeat
 * rather than only ever firing once.
 */
export function useHideMobileChrome() {
  useEffect(() => {
    const nudge = () => window.scrollTo(0, 1);

    nudge();
    const raf = requestAnimationFrame(nudge);
    const timer = window.setTimeout(nudge, 300);

    window.addEventListener("orientationchange", nudge);
    window.addEventListener("resize", nudge);
    window.addEventListener("pageshow", nudge);

    // The nudge above is a best-effort attempt to get Safari to actually
    // collapse its chrome -- it doesn't always take (seen in the wild:
    // the toolbar stays put and a dark gap shows above it, between the
    // room and the toolbar, where 100dvh's reported height didn't match
    // the real, currently-visible viewport). Rather than depend on the
    // nudge succeeding, this independently measures the *actual* visible
    // height via the VisualViewport API -- which reflects the real
    // on-screen space whether or not the toolbar is currently showing --
    // and exposes it as a CSS variable that globals.css and the room's
    // own <main> use instead of a bare `100dvh`/`h-dvh`. So regardless of
    // whether the toolbar collapses, the room always exactly fills
    // whatever space actually is visible, with nothing left to show a
    // gap in.
    const vv = window.visualViewport;
    const setMeasuredHeight = () => {
      const h = vv?.height ?? window.innerHeight;
      document.documentElement.style.setProperty("--room-vh", `${h}px`);
    };
    setMeasuredHeight();
    vv?.addEventListener("resize", setMeasuredHeight);
    vv?.addEventListener("scroll", setMeasuredHeight);
    window.addEventListener("orientationchange", setMeasuredHeight);
    window.addEventListener("pageshow", setMeasuredHeight);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener("orientationchange", nudge);
      window.removeEventListener("resize", nudge);
      window.removeEventListener("pageshow", nudge);
      vv?.removeEventListener("resize", setMeasuredHeight);
      vv?.removeEventListener("scroll", setMeasuredHeight);
      window.removeEventListener("orientationchange", setMeasuredHeight);
      window.removeEventListener("pageshow", setMeasuredHeight);
      document.documentElement.style.removeProperty("--room-vh");
    };
  }, []);
}
