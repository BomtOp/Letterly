import type { FontKey } from "@/engine/types";
import { when } from "./event";

export const KINDS = ["participation", "achievement", "appreciation"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_NAMES: Record<Kind, string> = { participation: "Taking part", achievement: "Winning or placing", appreciation: "Helping or speaking" };
export const TITLES: Record<Kind, string> = { participation: "Certificate of Participation", achievement: "Certificate of Achievement", appreciation: "Certificate of Appreciation" };
export type Signer = { post: string; name: string };
/** What one certificate says. All of it but the signers was settled on the day it was given. */
export type Certificate = { code: string; name: string; roll: string; kind: Kind; award: string; event_name: string; starts_on: string; ends_on: string | null; venue: string; club_name: string };
export const MOST = 500;
/** How many go in one PDF. */
export const IN_ONE = 250;

/** What the person did, to follow their name: "for taking part in Web Workshop, organised by Byte Club on 12 January 2027 at Seminar Hall 2." */
export function because(c: Pick<Certificate, "kind" | "award" | "event_name" | "starts_on" | "ends_on" | "venue" | "club_name">): { before: string; event: string; after: string } {
  const award = c.award.trim(), days = when(c);
  const before = c.kind === "participation" ? "for taking part in" : c.kind === "achievement" ? `for achieving ${award || "a place"} in` : award ? `for ${award} at` : "in appreciation of their help with";
  const held = days && (c.ends_on && c.ends_on !== c.starts_on ? `from ${days}` : `on ${days}`);
  return { before, event: c.event_name.trim(), after: `${c.club_name ? `, organised by ${c.club_name}` : ", held"}${held ? ` ${held}` : ""}${c.venue.trim() ? ` at ${c.venue.trim()}` : ""}.` };
}
/** A code as people read it out: AB12-CD34-EF56. */
export const spaced = (code: string) => code.match(/.{1,4}/g)?.join("-") ?? "";
/** A code however somebody typed it. There is no letter O in one, so an O is a zero, and an I or an L is a one. */
export function readCode(s: string): string | null {
  const c = s.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return /^[0-9A-F]{12}$/.test(c) ? c : null;
}

/** What can be put on a design of one's own. `code` is the QR code with its number under it. */
export const PARTS = ["name", "roll", "award", "event", "dates", "venue", "club", "code"] as const;
export type Part = (typeof PARTS)[number];
export const PART_NAMES: Record<Part, string> = { name: "Name", roll: "Roll number", award: "Place or part played", event: "Event", dates: "Date", venue: "Venue", club: "Club", code: "Code to check" };
/** Millimetres from the top left of the page. The words sit on one line inside `w`, and shrink before they would leave it. */
export type Item = { part: Part; x: number; y: number; w: number; size: number; align: "left" | "center" | "right"; font: FontKey; bold: boolean; italic: boolean; color: string };
export type Design = { id: string; name: string; path: string; width: number; height: number; items: Item[] };
export const SIZES = { least: 7, most: 96 } as const;
export const CODE = { least: 16, most: 60 } as const;
const between = (x: unknown, least: number, most: number, otherwise: number) => (typeof x === "number" && Number.isFinite(x) ? Math.round(Math.min(most, Math.max(least, x)) * 100) / 100 : otherwise);
/** Items as they were stored, made safe to print. One of each at most. */
export function readItems(x: unknown, page: { width: number; height: number }): Item[] {
  const seen = new Set<string>();
  return (Array.isArray(x) ? x : []).flatMap((i): Item[] => {
    if (!i || !PARTS.includes(i.part) || seen.has(i.part)) return [];
    seen.add(i.part);
    const code = i.part === "code", w = between(i.w, code ? CODE.least : 10, code ? Math.min(CODE.most, page.width, page.height) : page.width, code ? 24 : 80);
    return [{
      part: i.part, w, x: between(i.x, 0, Math.max(0, page.width - w), 0), y: between(i.y, 0, page.height - 3, 0), size: between(i.size, SIZES.least, SIZES.most, 16),
      align: ["left", "right"].includes(i.align) ? i.align : "center", font: ["tinos", "arimo", "source", "figtree"].includes(i.font) ? i.font : "source", bold: i.bold === true, italic: i.italic === true, color: /^#[0-9a-f]{6}$/i.test(i.color) ? i.color : "#1b1830",
    }];
  });
}
/** Where a detail goes when it is first added: the name in the middle, the code in the corner. */
export function freshItem(part: Part, page: { width: number; height: number }): Item {
  const { width: w, height: h } = page, plain = { align: "center", font: "source", bold: false, italic: false, color: "#1b1830" } as const, wide = Math.round(w * 0.6), left = Math.round((w - wide) / 2);
  if (part === "code") return { part, x: Math.round(w * 0.05), y: Math.round(h - 24 * 1.2 - h * 0.05), w: 24, size: 8, ...plain };
  const at: Record<string, number> = { name: 0.46, roll: 0.56, award: 0.62, event: 0.66, dates: 0.72, venue: 0.77, club: 0.82 };
  return { part, x: left, y: Math.round(h * at[part]), w: wide, size: part === "name" ? 30 : 15, ...plain, bold: part === "name" };
}
export const said = (part: Part, c: Certificate): string => ({ name: c.name, roll: c.roll, award: c.award, event: c.event_name, dates: when(c), venue: c.venue, club: c.club_name, code: spaced(c.code) })[part];
/** A picture's size on paper. The longer side is as long as A4. */
export function onPaper(w: number, h: number): { width: number; height: number } {
  const k = 297 / Math.max(w, h), a = Math.round(w * k * 10) / 10, b = Math.round(h * k * 10) / 10;
  // One that is nearly A4 is meant to be A4.
  return Math.abs(Math.min(a, b) - 210) < 3 ? { width: a > b ? 297 : 210, height: a > b ? 210 : 297 } : { width: Math.max(50, a), height: Math.max(50, b) };
}
