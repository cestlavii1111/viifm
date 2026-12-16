"use client";

import { motion } from "framer-motion";
import SiteNav from "@/components/ui/SiteNav";
import SiteFooter from "@/components/ui/SiteFooter";

// Placeholder grid only — real stills/videos from the rooms and other
// mixed-media work land here later, each slot swapped for an actual
// <img>/<video>. Square corners, no shadows; imagery can be warm and soft.
// 6 fills both the 2-column (phone) and 3-column (desktop) grid evenly.
const PLACEHOLDER_COUNT = 6;

export default function PhotoJournalPage() {
  return (
    // Sticky-footer layout: at least one screen tall, footer at the bottom
    // of it; scrolls only when the content is longer than the screen.
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      <main className="relative flex-1">
        <SiteNav tone="light" />
        <section className="mx-auto max-w-[1080px] px-6 pb-20 pt-28 sm:px-10 sm:pt-36">
          <h1 className="type-display mb-4 text-[48px] font-bold sm:text-[72px]">Photo Journal</h1>
          {/* This section's one accent: screen-blue (movies / moving image). */}
          <p className="mb-14 inline-block bg-screen-blue px-3 py-1 type-label text-[24px] text-glow">
            Stills + fragments
          </p>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="grid grid-cols-2 gap-3 sm:grid-cols-3"
          >
            {Array.from({ length: PLACEHOLDER_COUNT }).map((_, i) => (
              <figure key={i} className="flex flex-col gap-2">
                <div className="flex aspect-square items-center justify-center bg-paper-2">
                  <span className="type-meta text-graphite">[Coming soon]</span>
                </div>
                <figcaption className="type-meta text-graphite">
                  {String(i + 1).padStart(3, "0")}
                </figcaption>
              </figure>
            ))}
          </motion.div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
