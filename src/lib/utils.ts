import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...c: ClassValue[]) => twMerge(clsx(c));

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const TIME = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const day = (iso: string) => DAY.format(new Date(iso));
export const dayTime = (iso: string) => `${day(iso)}, ${TIME.format(new Date(iso))}`;

/** "3 hours ago", then a date once that stops being useful. */
export function ago(iso: string, now = Date.now()): string {
  const m = Math.round((now - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  return d < 7 ? `${d} day${d === 1 ? "" : "s"} ago` : day(iso);
}
export const initials = (name: string) =>
  name.replace(/^(dr|prof|mr|mrs|ms|sri|smt)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
export const safeFile = (s: string) => s.replace(/[^\p{L}\p{N} ._-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 100) || "document";
/** Only ever send people to a page of ours. */
export const localPath = (p: string | null | undefined, fallback = "/home") => (p && /^\/(?![/\\])[\w\-/?=&.%]*$/.test(p) ? p : fallback);
