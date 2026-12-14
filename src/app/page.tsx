import type { Viewport } from "next";
import LandingView from "@/components/ui/LandingView";

// The landing page sits on a night ground, so phones that tint their
// browser bars to the page get the dark colour here (the rest of the site
// is on paper; see the root layout).
export const viewport: Viewport = {
  themeColor: "#0E0C10",
};

export default function LandingPage() {
  return <LandingView />;
}
