import Experience from "@/components/Experience";
import { getSavedVJParams } from "@/lib/vj-persistence";

// Re-checks the saved VJ look at most this often rather than only at build
// time — without this Next.js would statically prerender the page once
// and a /vj save would never actually reach visitors until the next
// deploy, defeating the whole point of a "save without redeploying" tool.
export const revalidate = 5;

// Server component: reads whatever look was last saved from /vj (falling
// back to the room's original hardcoded defaults if nothing ever was) and
// hands it down as a plain prop — the public room has no dependency on the
// VJ panel's own live-editing store.
export default async function Home() {
  const vjParams = await getSavedVJParams();
  return <Experience initialParams={vjParams} />;
}
