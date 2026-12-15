"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";

const PAGES = [
  // "Home" is the /menu page (the hub for the rest of the site); the
  // spiral landing page at / is only the way in.
  { href: "/menu", label: "Home" },
  { href: "/listening-room", label: "Listening Room" },
  { href: "/photo-journal", label: "Photo Journal" },
  { href: "/about", label: "About" },
];

/**
 * The site's one shared navigation affordance: a small square button that
 * opens a short list of pages (Vii Dot Regular at 24px, per the type rules).
 *
 * - `tone`: "dark" for night grounds (glow on night), "light" for paper
 *   (ink on paper).
 * - `inline` (used by RoomHUD): no positioning of its own — sits in the
 *   Room's top-right button row next to the fullscreen toggle and fades
 *   with that row's idleFadeClass.
 * - standalone (default): absolutely positioned top-right of the page.
 *   Absolute, not fixed, so it never floats a glow button over a paper
 *   section (or ink over night) as the page scrolls.
 */
export default function SiteNav({
  fadeClassName,
  inline = false,
  tone = "light",
}: {
  fadeClassName?: string;
  inline?: boolean;
  tone?: "light" | "dark";
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const dark = tone === "dark";

  const button = dark
    ? "border-glow/25 text-glow/70 hover:border-glow hover:text-glow"
    : "border-ink/25 text-ink/70 hover:border-ink hover:text-ink";
  const panel = dark ? "border-glow/20 bg-night text-glow" : "border-ink bg-paper text-ink";

  return (
    <div
      className={
        inline
          ? `relative ${fadeClassName ?? ""}`
          : "pointer-events-auto absolute right-6 top-6 z-30 sm:right-10 sm:top-10"
      }
    >
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        className={`flex h-8 w-8 items-center justify-center border transition-[opacity,color,border-color] ${button}`}
      >
        {/* Three square-capped bars that fold into an X when open. */}
        <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5">
          <line
            x1="4" y1={open ? 12 : 7} x2="20" y2={open ? 12 : 7}
            stroke="currentColor" strokeWidth="2" strokeLinecap="square"
            style={{
              transformOrigin: "center",
              transform: open ? "rotate(45deg)" : "none",
              transition: "transform 0.2s ease, y 0.2s ease",
            }}
          />
          <line
            x1="4" y1="12" x2="20" y2="12"
            stroke="currentColor" strokeWidth="2" strokeLinecap="square"
            style={{ opacity: open ? 0 : 1, transition: "opacity 0.15s ease" }}
          />
          <line
            x1="4" y1={open ? 12 : 17} x2="20" y2={open ? 12 : 17}
            stroke="currentColor" strokeWidth="2" strokeLinecap="square"
            style={{
              transformOrigin: "center",
              transform: open ? "rotate(-45deg)" : "none",
              transition: "transform 0.2s ease, y 0.2s ease",
            }}
          />
        </svg>
      </button>

      <AnimatePresence>
        {open && (
          <motion.nav
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            // Absolutely positioned so opening it never resizes the row it
            // sits in (crucial for `inline` mode in the Room's HUD). Width is
            // set by the longest item ("[Listening Room]"), which is the same
            // on every page because every item reserves its bracket space, so
            // the panel looks identical wherever it's opened; capped to the
            // screen on very narrow phones.
            className={`absolute right-0 top-full mt-2 flex w-max max-w-[calc(100vw-3rem)] flex-col border p-2 ${panel}`}
          >
            {PAGES.map((page) => {
              const active = pathname === page.href;
              return (
                <Link
                  key={page.href}
                  href={page.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`type-label whitespace-nowrap px-3 py-2 text-[24px] leading-tight transition ${
                    active
                      ? ""
                      : dark
                        ? "opacity-60 hover:opacity-100"
                        : "opacity-50 hover:opacity-100"
                  }`}
                >
                  {/* Brackets are always laid out (invisible unless this is
                      the current page) so no page's menu is wider than another
                      and the labels never shift or wrap. */}
                  <span aria-hidden className={active ? "" : "invisible"}>[</span>
                  {page.label}
                  <span aria-hidden className={active ? "" : "invisible"}>]</span>
                </Link>
              );
            })}
          </motion.nav>
        )}
      </AnimatePresence>
    </div>
  );
}
