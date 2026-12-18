"use client";

import { useCallback, useEffect, useState } from "react";

// Safari (desktop and iPadOS) still ships the Fullscreen API behind its
// old webkit-prefixed names rather than the standard document.fullscreen*
// ones — this narrow type just describes the handful of prefixed members
// this hook actually touches, on top of the standard lib.dom types.
type WebkitDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
  webkitFullscreenEnabled?: boolean;
};
type WebkitElement = HTMLElement & {
  webkitRequestFullscreen?: () => void;
};

function getFullscreenElement(): Element | null {
  const doc = document as WebkitDocument;
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

/**
 * True fullscreen (hiding the browser chrome entirely, not just the
 * letterboxing/toolbar work done elsewhere) via the browser's own
 * Fullscreen API. Requested on the whole page (document.documentElement)
 * rather than any one component's element, since the toggle should take
 * over the entire experience regardless of which piece of UI it lives in.
 *
 * iPhone Safari is the one mainstream browser with no support for this API
 * at all on arbitrary elements (only iPadOS and desktop Safari implement
 * even the webkit-prefixed version) — isSupported reflects that so the
 * button can hide itself there rather than sit around doing nothing. The
 * one real chrome-less mode iOS Safari does offer instead is launching
 * from a Home Screen icon (see the appleWebApp metadata in layout.tsx) —
 * a page already running that way reports navigator.standalone === true
 * and has nothing left for this toggle to do, so isSupported is false
 * there too.
 *
 * showAddToHomeScreenHint distinguishes *why* isSupported is false: only
 * true for the iPhone Safari case specifically (not yet standalone, and
 * not just some other browser that happens to lack the API) — the one
 * case where there's a real, different "chrome-less" option to point the
 * visitor at instead of a plain fullscreen toggle. A caller with no use
 * for that distinction can ignore it and just check isSupported, same as
 * before.
 */
export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [showAddToHomeScreenHint, setShowAddToHomeScreenHint] = useState(false);

  useEffect(() => {
    const doc = document as WebkitDocument;
    const nav = navigator as Navigator & { standalone?: boolean };
    const alreadyStandalone =
      nav.standalone === true ||
      window.matchMedia?.("(display-mode: standalone)").matches === true;
    const fullscreenApiAvailable = Boolean(
      document.fullscreenEnabled ?? doc.webkitFullscreenEnabled
    );
    setIsSupported(!alreadyStandalone && fullscreenApiAvailable);
    // In practice, the only mainstream case that reaches here (no
    // Fullscreen API at all, not already standalone) is iPhone Safari --
    // iPadOS supports the webkit-prefixed API, so a real iPad already
    // got a real toggle above via fullscreenApiAvailable. Still checked
    // explicitly rather than assumed, so some other unsupported browser
    // doesn't get pointed at iOS-specific instructions.
    const isIPhone = /iPhone/.test(navigator.userAgent);
    setShowAddToHomeScreenHint(!alreadyStandalone && !fullscreenApiAvailable && isIPhone);

    const onChange = () => setIsFullscreen(getFullscreenElement() !== null);
    onChange();
    document.addEventListener("fullscreenchange", onChange);
    document.addEventListener("webkitfullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.removeEventListener("webkitfullscreenchange", onChange);
    };
  }, []);

  const toggle = useCallback(() => {
    const doc = document as WebkitDocument;
    if (getFullscreenElement()) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else doc.webkitExitFullscreen?.();
      return;
    }
    const el = document.documentElement as WebkitElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    else el.webkitRequestFullscreen?.();
  }, []);

  return { isFullscreen, isSupported, showAddToHomeScreenHint, toggle };
}
