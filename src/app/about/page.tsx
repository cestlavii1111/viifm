import SiteNav from "@/components/ui/SiteNav";
import SiteFooter from "@/components/ui/SiteFooter";
import AboutTV, { type Channel } from "@/components/tv/AboutTV";

// About + contact in one, all on night: the TV (a recording of Vanessa) and
// her links as the TV's channels. Handles are "for now" — edit them here.
const CHANNELS: Channel[] = [
  { label: "Instagram", value: "@cest.la.vii", href: "https://www.instagram.com/cest.la.vii/" },
  { label: "YouTube", value: "@cestlavii_", href: "https://www.youtube.com/@cestlavii_" },
  { label: "Email", value: "viichap@gmail.com", href: "mailto:viichap@gmail.com" },
];

export default function AboutPage() {
  return (
    <div className="ground-night min-h-dvh bg-night text-glow">
      <main className="relative">
        <SiteNav tone="dark" />
        <section className="mx-auto w-full max-w-[1080px] px-6 pb-16 pt-20 sm:px-10 sm:pt-24">
          {/* No visible title: the TV is the page. Kept for screen readers. */}
          <h1 className="sr-only">About Vii</h1>
          <AboutTV channels={CHANNELS} />
          <p className="type-meta mt-10 text-center text-glow/40">Video editor + filmmaker · Los Angeles</p>
        </section>
      </main>
      <SiteFooter tone="dark" />
    </div>
  );
}
