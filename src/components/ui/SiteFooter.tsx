import type { ReactNode } from "react";
import Link from "next/link";
import Spiral from "@/components/ui/Spiral";

/**
 * Footer: the static spiral (links home) + "vii.fm". Paper by default;
 * `tone="dark"` for all-night pages (glow spiral on night).
 *
 * Pages put it at the end of a `min-h-dvh flex flex-col` wrapper whose
 * <main> is `flex-1`, so on short pages it sits at the bottom of the
 * screen and the page only scrolls when there is more content to see.
 */
export default function SiteFooter({
  tone = "light",
  compact = false,
  children,
}: {
  tone?: "light" | "dark";
  /** Less padding, for pages that must fit on one screen (About). */
  compact?: boolean;
  /** Extra line(s) between the spiral and vii.fm (About: what Vii does + where). */
  children?: ReactNode;
}) {
  const dark = tone === "dark";
  return (
    <footer className={dark ? "border-t border-glow/10 bg-night text-glow" : "border-t border-paper-2 bg-paper text-ink"}>
      <div
        className={`mx-auto flex max-w-[1080px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-6 sm:px-10 ${
          compact ? "py-5" : "py-10"
        }`}
      >
        <Link href="/" aria-label="Vii home" className="block">
          <Spiral mode="static" className="h-8 w-8" />
        </Link>
        {children && (
          // Phones: its own centred row under the spiral and vii.fm.
          <div className={`order-last w-full sm:order-none sm:w-auto ${dark ? "text-glow/50" : "text-graphite"}`}>
            {children}
          </div>
        )}
        {/* normal-case: the name is never written VII. */}
        <span className={`type-meta normal-case ${dark ? "text-glow/50" : "text-graphite"}`}>vii.fm</span>
      </div>
    </footer>
  );
}
