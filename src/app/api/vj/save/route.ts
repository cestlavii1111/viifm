import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isValidSessionToken, VJ_COOKIE_NAME } from "@/lib/vj-auth";
import { saveVJParams } from "@/lib/vj-persistence";
import { mergeVJParams } from "@/lib/vj-params";

export async function POST(req: Request) {
  const jar = await cookies();
  if (!isValidSessionToken(jar.get(VJ_COOKIE_NAME)?.value)) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "bad request" }, { status: 400 });
  }

  const params = mergeVJParams(body);
  try {
    await saveVJParams(params);
  } catch (err) {
    console.error("[api/vj/save]", err);
    // This page is password-gated and only Vanessa uses it, so it's safe
    // (and much more useful) to surface the real error here instead of a
    // generic message she'd have to come find in the Vercel dashboard logs.
    const detail = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: "save failed", detail }, { status: 500 });
  }
  return NextResponse.json({ ok: true, params });
}
