"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import SiteNav from "@/components/ui/SiteNav";
import SiteFooter from "@/components/ui/SiteFooter";
import Spiral from "@/components/ui/Spiral";

// The site's three destinations, in the order they're presented.
const DESTINATIONS = [
  {
    href: "/listening-room",
    index: "01",
    label: "Listening Room",
    description: "An audio-visual installation. An evolving soundscape you steer by looking around.",
  },
  {
    href: "/gallery",
    index: "02",
    label: "Gallery",
    description: "Stills and fragments from the rooms, and from everything mixed-media in between.",
  },
  {
    href: "/contact",
    index: "03",
    label: "Contact",
    description: "Where to find me.",
  },
];

export default function LandingPage() {
  return (
    <>
      {/* Reference layout from the kit: night hero with the glow spiral,
          a small name under it, then paper below. The spiral is this
          view's one Vii* moment, so the name stays small. */}
      <header className="relative flex min-h-[85dvh] flex-col items-center justify-center gap-10 bg-night px-6 py-24 text-glow">
        <SiteNav tone="dark" />
        <Spiral mode="loop" className="h-auto w-[min(60vw,320px)]" />
        <div className="flex flex-col items-center gap-3">
          <h1 className="type-label text-[40px] sm:text-[56px]">Vii*</h1>
          <p className="type-meta text-paper-2">a digital garden · vii.fm</p>
        </div>
      </header>

      <main className="bg-paper text-ink">
        <section className="mx-auto max-w-[1080px] px-6 py-20 sm:px-10 sm:py-28">
          <h2 className="type-display mb-12 text-[32px] font-medium sm:text-[48px]">Rooms</h2>
          <ul className="border-t border-ink">
            {DESTINATIONS.map((d, i) => (
              <motion.li
                key={d.href}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.2 + i * 0.08, ease: [0.2, 0.7, 0.2, 1] }}
                className="border-b border-paper-2"
              >
                <Link
                  href={d.href}
                  className="group grid grid-cols-[3rem_1fr] items-baseline gap-x-6 gap-y-2 py-8 transition-colors hover:bg-ink hover:text-glow sm:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1.2fr)] sm:px-4"
                >
                  <span className="type-meta text-graphite group-hover:text-paper-2">{d.index}</span>
                  <span className="type-display text-[28px] font-medium sm:text-[32px]">{d.label}</span>
                  <span className="col-start-2 text-[15px] leading-[1.6] text-graphite group-hover:text-paper-2 sm:col-start-auto">
                    {d.description}
                  </span>
                </Link>
              </motion.li>
            ))}
          </ul>
          <p className="type-meta mt-10 text-graphite">Best experienced with sound on</p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
