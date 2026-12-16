"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import SiteFooter from "@/components/ui/SiteFooter";
import { getAudioContext, primeAudioPlayback } from "@/lib/audio-engine";
import { useExperience } from "@/lib/store";
import { TRACKS } from "@/lib/tracks";

// Where [Enter] on the landing page leads: the site's menu, on paper. Just
// the three names, centred on the page, in the display face; [brackets]
// appear around the one you point at (as in the corner menu). Everything
// else on the site is reached from here.
const ITEMS = [
  { href: "/listening-room", label: "Listening Room" },
  { href: "/photo-journal", label: "Photo Journal" },
  { href: "/about", label: "About" },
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
    <div className="flex min-h-dvh flex-col bg-paper text-ink">
      {/* pt-28 matches the footer's height, so the list sits in the true
          middle of the screen rather than the middle of the space above
          the footer. Labels shrink slightly (to 9vw) only on very narrow
          phones so "Listening Room" never runs off the screen. */}
      <main className="flex flex-1 items-center justify-center px-6 pt-28">
        <nav aria-label="Site">
          <ul className="flex flex-col items-center gap-6 sm:gap-8">
            {ITEMS.map((item, i) => (
              <motion.li
                key={item.href}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.1 + i * 0.08, ease: [0.2, 0.7, 0.2, 1] }}
              >
                <Link
                  href={item.href}
                  onClick={item.href === "/listening-room" ? startRoomAudio : undefined}
                  className="group block text-center"
                >
                  {/* Brackets sit outside the label's box so showing them on
                      hover never shifts the centred text. */}
                  <span className="type-display relative inline-block whitespace-nowrap text-[length:min(36px,9vw)] font-medium leading-tight sm:text-[56px]">
                    <span aria-hidden className="absolute right-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">[</span>
                    {item.label}
                    <span aria-hidden className="absolute left-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">]</span>
                  </span>
                </Link>
              </motion.li>
            ))}
          </ul>
        </nav>
      </main>
      <SiteFooter showName />
    </div>
  );
}
