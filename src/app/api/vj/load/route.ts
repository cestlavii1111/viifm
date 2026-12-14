import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isValidSessionToken, VJ_COOKIE_NAME } from "@/lib/vj-auth";
import { getSavedVJParams } from "@/lib/vj-persistence";

export async function GET() {
  const jar = await cookies();
  if (!isValidSessionToken(jar.get(VJ_COOKIE_NAME)?.value)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  const params = await getSavedVJParams();
  return NextResponse.json({ ok: true, params });
}
