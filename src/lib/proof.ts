import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET = () => process.env.SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "letterly-proof-dev";

/** Signs a 7-day read-only proof link token for a document ID without requiring a DB migration. */
export function signProofToken(id: string, ttlDays = 7): string {
  const exp = Math.floor(Date.now() / 1000) + ttlDays * 86400;
  const payload = Buffer.from(JSON.stringify({ id, exp })).toString("base64url");
  const sig = createHmac("sha256", SECRET()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyProofToken(token: string): { id: string; exp: number } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac("sha256", SECRET()).update(payload).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { id?: unknown; exp?: unknown };
    if (typeof parsed.id !== "string" || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: parsed.id, exp: parsed.exp };
  } catch {
    return null;
  }
}
