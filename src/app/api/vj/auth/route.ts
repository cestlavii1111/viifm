import { NextResponse } from "next/server";
import { checkPassphrase, signSession, VJ_COOKIE_NAME } from "@/lib/vj-auth";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const passphrase = typeof body?.passphrase === "string" ? body.passphrase : "";

  if (!checkPassphrase(passphrase)) {
    return NextResponse.json({ ok: false, error: "wrong passphrase" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(VJ_COOKIE_NAME, signSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    // Not scoped to /vj: the API routes under /api/vj also need to read
    // this cookie, and a cookie's Path only matches request paths that
    // start with it, not sibling paths.
    path: "/",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  });
  return res;
}
