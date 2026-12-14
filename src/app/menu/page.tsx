"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import SiteFooter from "@/components/ui/SiteFooter";
import { getAudioContext, primeAudioPlayback } from "@/lib/audio-engine";
import { useExperience } from "@/lib/store";
import { TRACKS } from "@/lib/tracks";

// Where [Enter] on the landing page leads: the site's menu, on paper, in
// the same language as the corner menu panel (Vii Dot, [brackets] for the
// one you're on/pointing at). Everything else on the site is reached from
// here.
const ITEMS = [
  { href: "/listening-room", label: "Listening Room", meta: "Audio-visual installation" },
  { href: "/gallery", label: "Gallery", meta: "Stills + fragments" },
  { href: "/about", label: "About", meta: "Switch on the TV + where to find me" },
];

export default function MenuPage() {
  // Going into the Room from here is a real click, so unlock audio inside
  // it (Safari only honours a resume from within the gesture) and mark it
  // playing; the Room then opens with sound already running.
  const startRoomAudio = () => {
    getAudioContext();
    const state = useExperience.getState();
    const track = TRACKS[state.trackIndex];
    if (track?.src) primeAudioPlayback(track.src);
    state.setIsPlaying(true);
  };

  return (
    <>
      <main className="flex min-h-[85dvh] flex-col bg-paper text-ink">
        <nav
          aria-label="Site"
          className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col justify-center px-6 py-24 sm:px-10"
        >
          <ul className="border-t border-ink">
            {ITEMS.map((item, i) => (
              <motion.li
                key={item.href}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.1 + i * 0.08, ease: [0.2, 0.7, 0.2, 1] }}
                className="border-b border-paper-2"
              >
                <Link
                  href={item.href}
                  onClick={item.href === "/listening-room" ? startRoomAudio : undefined}
                  className="group flex flex-col gap-1 py-7 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
                >
                  {/* Brackets sit outside the label's box so showing them on
                      hover never shifts the text. */}
                  <span className="type-display relative w-fit text-[36px] font-medium leading-tight sm:text-[56px]">
                    <span aria-hidden className="absolute right-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">[</span>
                    {item.label}
                    <span aria-hidden className="absolute left-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">]</span>
                  </span>
                  <span className="type-meta text-graphite">{item.meta}</span>
                </Link>
              </motion.li>
            ))}
          </ul>
        </nav>
      </main>
      <SiteFooter />
    </>
  );
}
