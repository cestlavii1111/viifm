import type { Metadata, Viewport } from "next";
// Roboto Mono (400/500) is the reading face across the whole site. Self-
// hosted via @fontsource rather than next/font/google: next/font fetches
// from Google Fonts at build time, which fails in network environments
// that block fonts.googleapis.com (sandboxed build proxies included).
// Vii Dot Round, the display face, is self-hosted from /public/fonts and
// declared in globals.css.
import "@fontsource/roboto-mono/latin-400.css";
import "@fontsource/roboto-mono/latin-500.css";
import "./globals.css";

// Site-wide defaults — the Listening Room overrides these with its own
// metadata (see src/app/listening-room/layout.tsx).
export const metadata: Metadata = {
  title: "Vii* · vii.fm",
  description:
    "A digital garden: an evolving installation space of interactive rooms, each its own performance.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Paper, to match most pages; the landing page and the Listening Room
  // override this with night in their own route files.
  themeColor: "#ECE9E2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="antialiased">
      <head>
        {/* Preload the two Vii Dot Round weights the first view uses so the
            dot-matrix titles don't flash in a fallback face. */}
        <link rel="preload" href="/fonts/ViiDotRound-Regular.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/ViiDotRound-Bold.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body className="min-h-screen bg-paper text-ink">{children}</body>
    </html>
  );
}
