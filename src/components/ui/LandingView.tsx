"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import SiteNav from "@/components/ui/SiteNav";
import Spiral from "@/components/ui/Spiral";

// The site's one landing page: the spiral, [Enter], and a single line.
// [Enter] leads to /menu, where visitors pick the Listening Room, Gallery
// or Contact.
export default function LandingView() {
  return (
    <main className="ground-night relative flex min-h-dvh flex-col items-center justify-center gap-10 bg-night px-6 py-[max(4rem,env(safe-area-inset-bottom))] text-glow">
      <SiteNav tone="dark" />
      {/* 400px on desktop (2x the original), a little bigger than before on
          phones (65% of the screen width). */}
      <Spiral mode="slow" replayOnView={false} className="h-auto w-[min(65vw,400px)]" />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.9 }}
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
        transition={{ duration: 1, delay: 1.1 }}
        className="type-meta max-w-sm text-balance text-center text-paper-2/70"
      >
        For the best experience, enable your curiosity
      </motion.p>
    </main>
  );
}
