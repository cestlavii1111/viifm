import Link from "next/link";
import Spiral from "@/components/ui/Spiral";

/** Paper footer: the static ink spiral (links home) + a mono meta line. */
export default function SiteFooter() {
  return (
    <footer className="border-t border-paper-2 bg-paper text-ink">
      <div className="mx-auto flex max-w-[1080px] items-center justify-between gap-6 px-6 py-10 sm:px-10">
        <Link href="/" aria-label="Vii home" className="block">
          <Spiral mode="static" className="h-8 w-8" />
        </Link>
        {/* normal-case: the name is never written VII. */}
        <span className="type-meta normal-case text-graphite">vii.fm · LA</span>
      </div>
    </footer>
  );
}
