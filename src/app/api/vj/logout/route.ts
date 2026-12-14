import { NextResponse } from "next/server";
import { VJ_COOKIE_NAME } from "@/lib/vj-auth";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(VJ_COOKIE_NAME, "", { path: "/", maxAge: 0 });
  return res;
}
