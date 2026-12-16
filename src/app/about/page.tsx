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
    // Sticky-footer layout: at least one screen tall, footer at the bottom
    // of it; scrolls only when the content is longer than the screen.
    <div className="ground-night flex min-h-dvh flex-col overflow-x-clip bg-night text-glow">
      <main className="relative flex-1">
        <SiteNav tone="dark" />
        <section className="mx-auto w-full max-w-[1080px] px-6 pb-16 pt-20 sm:px-10 sm:pt-24">
          {/* No visible title: the TV is the page. Kept for screen readers. */}
          <h1 className="sr-only">About Vii</h1>
          <AboutTV channels={CHANNELS} />
          <p className="type-meta mt-10 text-center text-glow/45">
            Video creative{" "}
            {/* Roboto Mono's * sits high; nudge it to the middle of the caps, like the old + */}
            <span aria-hidden className="relative top-[0.14em]">*</span>
            <span className="sr-only">and</span> curator
          </p>
          <p className="type-meta mt-3 flex items-center justify-center gap-2 text-glow/45">
            <WireGlobe className="h-[18px] w-[18px]" />
            Los Angeles
          </p>
        </section>
      </main>
      <SiteFooter tone="dark" />
    </div>
  );
}
