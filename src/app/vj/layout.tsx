import type { Metadata, Viewport } from "next";

// Hidden by convention (not linked from anywhere) and explicitly kept out
// of search indexes as a second layer, in case a crawler ever finds the
// URL some other way. This is not real access control on its own — the
// passphrase gate (see page.tsx) is what actually protects it.
export const metadata: Metadata = {
  title: "vj — vii.fm",
  robots: { index: false, follow: false, nocache: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0E0C10",
};

export default function VjLayout({ children }: { children: React.ReactNode }) {
  return children;
}
