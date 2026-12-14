"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import SiteNav from "@/components/ui/SiteNav";
import Spiral from "@/components/ui/Spiral";
import { getAudioContext, primeAudioPlayback } from "@/lib/audio-engine";
import { useExperience } from "@/lib/store";
import { TRACKS } from "@/lib/tracks";

// The site's one landing page: the spiral, [Enter], and a single line.
// [Enter] goes straight into the Listening Room. Because it's a real click,
// it also unlocks audio (browsers only allow sound after a user gesture),
// so the Room starts playing the moment it opens. Visitors who land on
// /listening-room directly get the same unlock on their first gesture
// there (see Experience.tsx).
export default function LandingPage() {
  const router = useRouter();

  const handleEnter = () => {
    // Must run inside the click handler: Safari only honours an
    // AudioContext resume from within the gesture's own call stack.
    getAudioContext();
    const state = useExperience.getState();
    const track = TRACKS[state.trackIndex];
    if (track?.src) primeAudioPlayback(track.src);
    state.setIsPlaying(true);
    router.push("/listening-room");
  };

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center gap-10 bg-night px-6 text-glow">
      <SiteNav tone="dark" />
      <Spiral mode="once" replayOnView={false} className="h-auto w-[min(50vw,200px)]" />
      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.9 }}
        onClick={handleEnter}
        className="type-label px-4 py-2 text-[24px] text-glow/80 transition-colors hover:text-glow"
      >
        [Enter]
      </motion.button>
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
