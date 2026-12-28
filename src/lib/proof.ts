import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

const sign = (id: string, ref: string) => createHmac("sha256", env.secret).update(`verify:${id}:${ref}`).digest().subarray(0, 16);

/** The code in a QR seal: which letter it is, and proof that letterly made it. 43 characters, because a longer address needs a QR code too fine to scan at this size. */
export function sealOf(id: string, ref: string): string {
  return Buffer.concat([Buffer.from(id.replace(/-/g, ""), "hex"), sign(id, ref)]).toString("base64url");
}
/** The letter a seal names. Nothing about it may be shown until `sealed` agrees. */
export function sealId(code: string): string | null {
  const b = Buffer.from(code, "base64url");
  if (b.length !== 32 || b.toString("base64url") !== code) return null;
  return b.toString("hex", 0, 16).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}
export const sealed = (code: string, id: string, ref: string) => timingSafeEqual(Buffer.from(code, "base64url").subarray(16), sign(id, ref));
