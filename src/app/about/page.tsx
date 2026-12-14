"use client";

import { motion } from "framer-motion";
import SiteNav from "@/components/ui/SiteNav";
import SiteFooter from "@/components/ui/SiteFooter";
import AboutTV from "@/components/tv/AboutTV";

// About + contact in one: the TV (a recording of Vanessa) on night, then
// where to find her on paper. Handles are "for now" — edit them here.
const LINKS = [
  { label: "Instagram", value: "@cest.la.vii", href: "https://www.instagram.com/cest.la.vii/" },
  { label: "YouTube", value: "@cestlavii_", href: "https://www.youtube.com/@cestlavii_" },
  { label: "Email", value: "viichap@gmail.com", href: "mailto:viichap@gmail.com" },
];

export default function AboutPage() {
  return (
    <>
      <main className="relative bg-night text-glow">
        <SiteNav tone="dark" />
        <section className="mx-auto w-full max-w-[1080px] px-6 pb-14 pt-20 sm:px-10 sm:pt-24">
          {/* No visible title: the TV is the page. Kept for screen readers. */}
          <h1 className="sr-only">About Vii</h1>
          <AboutTV />
        </section>
      </main>
      <section className="bg-paper text-ink">
        <div className="mx-auto w-full max-w-[1080px] px-6 py-20 sm:px-10">
          <h2 className="type-display mb-3 text-[32px] font-medium sm:text-[40px]">Find me</h2>
          <p className="type-meta mb-10 text-graphite">Video editor + filmmaker · Los Angeles</p>
          <motion.dl
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease: [0.2, 0.7, 0.2, 1] }}
            className="max-w-xl border-t border-ink"
          >
            {LINKS.map((l) => (
              <div
                key={l.label}
                className="grid grid-cols-[7rem_1fr] items-baseline gap-6 border-b border-paper-2 py-6 sm:grid-cols-[8rem_1fr]"
              >
                <dt className="type-meta text-graphite">{l.label}</dt>
                <dd className="text-[16px]">
                  <a
                    href={l.href}
                    target={l.href.startsWith("http") ? "_blank" : undefined}
                    rel={l.href.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="underline decoration-paper-2 underline-offset-4 transition-colors hover:decoration-ink"
                  >
                    {l.value}
                  </a>
                </dd>
              </div>
            ))}
          </motion.dl>
        </div>
      </section>
      <SiteFooter />
    </>
  );
}
