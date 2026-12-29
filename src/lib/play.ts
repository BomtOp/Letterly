import { useMemo, useSyncExternalStore } from "react";
import { PLAY_KEY } from "./theme";
import { THROWS } from "./flight";
import { STICKERS, type Sticker } from "./stickers";

/** The sticker book and the day's throws. They live in this browser only: nobody else ever sees them. */
type Kept = { found: Sticker[]; day: string; tries: number; hits: number; row: number; best: number };
const NONE: Kept = { found: [], day: "", tries: 0, hits: 0, row: 0, best: 0 };

export function readKept(raw: string | null): Kept {
  try {
    const v = JSON.parse(raw ?? "") as Partial<Kept> | null, n = (x: unknown, top: number) => (typeof x === "number" && x >= 0 ? Math.min(top, Math.floor(x)) : 0);
    if (!v || typeof v !== "object") return NONE;
    return { found: Array.isArray(v.found) ? (Object.keys(STICKERS) as Sticker[]).filter((k) => v.found!.includes(k)) : [], day: typeof v.day === "string" ? v.day : "", tries: n(v.tries, THROWS), hits: n(v.hits, THROWS), row: n(v.row, 999), best: n(v.best, THROWS) };
  } catch { return NONE; }
}
/** For a browser that won't keep anything: it lasts as long as the page. */
let spare: string | null = null;
const raw = () => { try { return localStorage.getItem(PLAY_KEY) ?? spare; } catch { return spare; } };
const keep = (k: Kept) => { spare = JSON.stringify(k); try { localStorage.setItem(PLAY_KEY, spare); } catch { /* For this visit only. */ } dispatchEvent(new Event(PLAY_KEY)); };
const watch = (again: () => void) => { addEventListener(PLAY_KEY, again); addEventListener("storage", again); return () => { removeEventListener(PLAY_KEY, again); removeEventListener("storage", again); }; };
export function useKept() { const r = useSyncExternalStore(watch, raw, () => null); return useMemo(() => readKept(r), [r]); }

/** Puts a sticker in the book. True only the first time. */
export function found(s: Sticker): boolean {
  const k = readKept(raw());
  if (k.found.includes(s)) return false;
  keep({ ...k, found: [...k.found, s] });
  return true;
}
/** Notes one throw. Only the first five of a day count towards it. */
export function threw(day: string, hit: boolean): Sticker[] {
  const was = readKept(raw()), k = was.day === day ? was : { ...was, day, tries: 0, hits: 0 }, counts = k.tries < THROWS;
  const hits = k.hits + (counts && hit ? 1 : 0), row = hit ? k.row + 1 : 0;
  keep({ ...k, tries: k.tries + (counts ? 1 : 0), hits, row, best: Math.max(k.best, hits) });
  return [...(hit ? ["plane" as const] : []), ...(row >= 3 ? ["trick" as const] : [])].filter(found);
}
