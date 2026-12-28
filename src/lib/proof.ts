import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET = () => process.env.SUPABASE_SECRET_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "letterly-proof-dev";

function signPayload(obj: Record<string, unknown>, scope: string): string {
  const payload = Buffer.from(JSON.stringify(obj)).toString("base64url");
  const sig = createHmac("sha256", SECRET()).update(`${scope}:${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}

function verifyPayload<T>(token: string, scope: string): T | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = createHmac("sha256", SECRET()).update(`${scope}:${payload}`).digest("base64url");
  const a = Buffer.from(sig), b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** Signs a 7-day, revocable read-only proof link token for a document ID and proof version. */
export function signProofToken(id: string, v = 1, ttlDays = 7): string {
  const exp = Math.floor(Date.now() / 1000) + ttlDays * 86400;
  return signPayload({ id, v, exp }, "proof");
}

export function verifyProofToken(token: string): { id: string; v: number; exp: number } | null {
  const parsed = verifyPayload<{ id?: unknown; v?: unknown; exp?: unknown }>(token, "proof");
  if (!parsed || typeof parsed.id !== "string" || typeof parsed.v !== "number" || typeof parsed.exp !== "number") return null;
  if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
  return { id: parsed.id, v: parsed.v, exp: parsed.exp };
}

/** Signs a non-enumerable verification seal token for an issued document (prevents sequential ref_no guessing). */
export function signVerifyToken(id: string, refNo: string): string {
  return signPayload({ id, ref: refNo }, "verify");
}

export function verifySealToken(token: string): { id: string; ref: string } | null {
  const parsed = verifyPayload<{ id?: unknown; ref?: unknown }>(token, "verify");
  if (!parsed || typeof parsed.id !== "string" || typeof parsed.ref !== "string") return null;
  return { id: parsed.id, ref: parsed.ref };
}
