"use client";

import { motion } from "framer-motion";
import { getAudioContext, primeAudioPlayback } from "@/lib/audio-engine";
import { useExperience } from "@/lib/store";
import { TRACKS } from "@/lib/tracks";
import Spiral from "@/components/ui/Spiral";

export default function Landing() {
  const enter = useExperience((s) => s.enter);
  const trackIndex = useExperience((s) => s.trackIndex);

  const handleEnter = () => {
    // Must happen inside the click handler so browsers allow audio.
    getAudioContext();
    // Resuming the AudioContext above unlocks the synth-pad path, but a
    // real track plays it through an <audio> element, which has its own,
    // separate autoplay gate. Safari revokes that gate the moment this
    // call stack ends, so priming it here — not from the effect that
    // normally starts playback a tick later — is what keeps the track
    // actually playing on Safari (see primeAudioPlayback).
    const track = TRACKS[trackIndex];
    if (track?.src) primeAudioPlayback(track.src);
    enter();
  };

  return (
    <motion.div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-10 bg-night px-6 text-glow"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.9 }}
    >
      <Spiral mode="once" replayOnView={false} className="h-auto w-[min(50vw,200px)]" />
      <motion.h1
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
        className="type-display max-w-xl text-balance text-center text-[32px] font-medium leading-[1.15] sm:text-[40px]"
      >
        Cinema for your ears
      </motion.h1>
      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8, delay: 0.9 }}
        onClick={handleEnter}
        className="type-label border border-glow/40 px-10 py-2 text-[24px] text-glow transition-colors hover:bg-glow hover:text-night"
      >
        [Enter]
      </motion.button>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1, delay: 1.1 }}
        className="type-meta text-paper-2/70"
      >
        Best experienced with sound on
      </motion.p>
    </motion.div>
  );
}
