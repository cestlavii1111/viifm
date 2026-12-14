"use client";

import { motion } from "framer-motion";
import SiteNav from "@/components/ui/SiteNav";
import SiteFooter from "@/components/ui/SiteFooter";

// Static contact info only — no form, no backend. The entries below are
// placeholders until the real email/socials are swapped in; "..." is used
// instead of a href so nothing is accidentally clickable or indexed.
const CONTACTS = [
  { label: "Email", value: "..." },
  { label: "Instagram", value: "..." },
];

export default function ContactPage() {
  return (
    <>
      <main className="relative flex min-h-[80dvh] flex-col bg-paper text-ink">
        <SiteNav tone="light" />
        <section className="mx-auto w-full max-w-[1080px] px-6 pb-20 pt-28 sm:px-10 sm:pt-36">
          <h1 className="type-display mb-14 text-[48px] font-bold sm:text-[72px]">Contact</h1>
          <motion.dl
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.15, ease: [0.2, 0.7, 0.2, 1] }}
            className="max-w-xl border-t border-ink"
          >
            {CONTACTS.map((c) => (
              <div
                key={c.label}
                className="grid grid-cols-[8rem_1fr] items-baseline gap-6 border-b border-paper-2 py-6"
              >
                <dt className="type-meta text-graphite">{c.label}</dt>
                <dd className="text-[16px]">{c.value}</dd>
              </div>
            ))}
          </motion.dl>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
