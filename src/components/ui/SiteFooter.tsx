import Link from "next/link";
import Spiral from "@/components/ui/Spiral";

/**
 * Footer: the static spiral (links home) + a mono meta line. Paper by
 * default; `tone="dark"` for all-night pages (glow spiral on night).
 */
export default function SiteFooter({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <footer className={dark ? "border-t border-glow/10 bg-night text-glow" : "border-t border-paper-2 bg-paper text-ink"}>
      <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-6 px-6 py-10 sm:px-10">
        <Link href="/" aria-label="Vii home" className="block">
          <Spiral mode="static" className="h-8 w-8" />
        </Link>
        {/* normal-case: the name is never written VII. */}
        <span className={`type-meta normal-case ${dark ? "text-glow/50" : "text-graphite"}`}>vii.fm · LA</span>
      </div>
    </footer>
  );
}
