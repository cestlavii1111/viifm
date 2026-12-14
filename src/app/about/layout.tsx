import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: "About · vii.fm",
  description: "Switch on the TV to meet Vii — plus where to find her.",
};

// The page opens on night, so the browser chrome matches it.
export const viewport: Viewport = { themeColor: "#0E0C10" };

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
