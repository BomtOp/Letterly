import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/** The code on the screen lasts this long, and is taken for two more turns so that a slow phone still gets in. */
export const TURN = 10_000, GRACE = 2, PASS_FOR = 5 * 60_000, OPEN_FOR = 4 * 60 * 60_000;
const sign = (secret: string, what: string, n: number) => createHmac("sha256", secret).update(what).digest("base64url").slice(0, n);
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export const codeNow = (secret: string, now = Date.now()) => sign(secret, `code:${Math.floor(now / TURN)}`, 10);
export const codeGood = (secret: string, said: string, now = Date.now()) => Array.from({ length: GRACE + 1 }, (_, i) => codeNow(secret, now - i * TURN)).some((c) => same(c, said));
/** Given to a phone that scanned a good code. It buys five minutes to type a name, and works once. */
export function newPass(secret: string, now = Date.now()): string {
  const what = `${now.toString(36)}.${randomBytes(9).toString("base64url")}`;
  return `${what}.${sign(secret, `pass:${what}`, 22)}`;
}
export function passGood(secret: string, pass: string, now = Date.now()): boolean {
  const m = /^([0-9a-z]{6,12})\.([\w-]{12})\.([\w-]{22})$/.exec(pass);
  if (!m || !same(sign(secret, `pass:${m[1]}.${m[2]}`, 22), m[3])) return false;
  const age = now - parseInt(m[1], 36);
  return age >= 0 && age <= PASS_FOR;
}
/** Remembered on the phone, so that it signs in one person a day. */
export const phoneMark = (secret: string, day: string, name: string) => { const what = Buffer.from(JSON.stringify([day, name])).toString("base64url"); return `${what}.${sign(secret, `phone:${what}`, 22)}`; };
export function readMark(secret: string, mark: string | undefined, day: string): string | null {
  const [what, seal] = mark?.split(".") ?? [];
  if (!what || !seal || !same(sign(secret, `phone:${what}`, 22), seal)) return null;
  const [on, name] = JSON.parse(Buffer.from(what, "base64url").toString()) as [string, string];
  return on === day ? name : null;
}
export const markName = (code: string) => `here-${code}`;
export const isOpen = (d: { open_until: string } | null | undefined, now = Date.now()) => !!d && Date.parse(d.open_until) > now;
