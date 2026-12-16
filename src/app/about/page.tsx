import SiteNav from "@/components/ui/SiteNav";
import SiteFooter from "@/components/ui/SiteFooter";
import AboutTV, { type Channel } from "@/components/tv/AboutTV";
import WireGlobe from "@/components/ui/WireGlobe";

// About + contact in one, all on night: the TV (a recording of Vanessa) and
// her links as the TV's channels. Handles are "for now" — edit them here.
const CHANNELS: Channel[] = [
  { label: "Instagram", value: "@cest.la.vii", href: "https://www.instagram.com/cest.la.vii/" },
  { label: "YouTube", value: "@cestlavii_", href: "https://www.youtube.com/@cestlavii_" },
  { label: "Email", value: "viichap@gmail.com", href: "mailto:viichap@gmail.com" },
];

export default function AboutPage() {
  return (
    // One screen, no scrolling: the screen takes whatever height the remote
    // and footer leave (min height so very short windows can still scroll).
    <div className="ground-night flex h-dvh min-h-[560px] flex-col overflow-clip bg-night text-glow">
      <main className="relative flex min-h-0 flex-1 flex-col">
        <SiteNav tone="dark" />
        <section className="mx-auto flex min-h-0 w-full max-w-[1080px] flex-1 flex-col px-6 pb-5 pt-20 sm:px-10 sm:pt-24">
          {/* No visible title: the screen is the page. Kept for screen readers. */}
          <h1 className="sr-only">About Vii</h1>
          <AboutTV channels={CHANNELS} />
        </section>
      </main>
      <SiteFooter tone="dark" compact>
        <p className="type-meta flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span>
            Video creative{" "}
            {/* Roboto Mono's * sits high; nudge it to the middle of the caps */}
            <span aria-hidden className="relative top-[0.14em]">*</span>
            <span className="sr-only">and</span> curator
          </span>
          <span aria-hidden className="hidden sm:inline">·</span>
          <span className="flex items-center gap-2">
            <WireGlobe className="h-[18px] w-[18px]" />
            Los Angeles
          </span>
        </p>
      </SiteFooter>
    </div>
  );
}
