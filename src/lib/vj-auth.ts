import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

export const VJ_COOKIE_NAME = "vj_auth";
const SESSION_TAG = "vj-unlocked";

function secret(): string {
  // Falls back to the passphrase itself when no separate secret is set.
  // Forging a valid cookie without the passphrase would still mean
  // guessing this HMAC output, which is no easier than guessing the
  // passphrase — fine for a low-stakes internal tool, not a bank.
  return process.env.VJ_COOKIE_SECRET || process.env.VJ_PASSPHRASE || "vii.fm-vj";
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

export function signSession(): string {
  return createHmac("sha256", secret()).update(SESSION_TAG).digest("hex");
}

export function isValidSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  return safeEqualHex(token, signSession());
}

export function checkPassphrase(input: string): boolean {
  const expected = process.env.VJ_PASSPHRASE;
  if (!expected || typeof input !== "string") return false;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
