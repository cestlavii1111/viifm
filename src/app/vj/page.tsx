import { cookies } from "next/headers";
import { isValidSessionToken, VJ_COOKIE_NAME } from "@/lib/vj-auth";
import { getSavedVJParams } from "@/lib/vj-persistence";
import VjGate from "./VjGate";
import VjPanel from "./VjPanel";

// Server component: the passphrase gate is enforced here (not just hidden
// in client JS) by checking the signed session cookie before ever reading
// or rendering the saved look.
export default async function VjPage() {
  const jar = await cookies();
  const authed = isValidSessionToken(jar.get(VJ_COOKIE_NAME)?.value);

  if (!authed) return <VjGate />;

  const savedParams = await getSavedVJParams();
  return <VjPanel savedParams={savedParams} />;
}
