"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import Spiral from "@/components/ui/Spiral";

// The site's one landing page: the spiral, [Enter], and a single line.
// [Enter] leads to /menu, where visitors pick the Listening Room, Gallery
// or Contact. No corner nav here: [Enter] already leads to the same options.
export default function LandingView() {
  return (
    <main className="ground-night relative flex min-h-dvh flex-col items-center justify-center bg-night px-6 py-[max(4rem,env(safe-area-inset-bottom))] text-glow">
      {/* Trimmed to the spiral's own bounds (fit="tight") so it centres on the
          page; 338px / 55vw is the same visible size as the earlier 400px /
          65vw full canvas. Spacing: a generous gap under the spiral, then
          [Enter] and the line sit closer together as one group. */}
      <Spiral
        mode="signal"
        fit="tight"
        replayOnView={false}
        className="h-auto w-[min(55vw,338px)]"
      />
      <motion.div
        className="mt-14 sm:mt-16"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        // The draw-in lasts ~2.005s (68 steps x 20.4ms + 0.612s). The main
        // coil is drawn by ~1.15s and the tail draws last (~1.33-2.0s), so
        // [Enter] fades in as the coil completes and is fully on (1.75s)
        // while the tail is still drawing; the line follows just behind.
        transition={{ duration: 0.6, delay: 1.15 }}
      >
        <Link
          href="/menu"
          className="type-label px-4 py-2 text-[24px] text-glow/80 transition-colors hover:text-glow"
        >
          [Enter]
        </Link>
      </motion.div>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 1.3 }}
        className="type-meta mt-6 max-w-[19rem] text-balance text-center text-paper-2/70 sm:max-w-[calc(100vw-3rem)]"
      >
        For the best experience, enable your curiosity
      </motion.p>
    </main>
  );
}
