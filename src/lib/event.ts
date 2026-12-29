import { clock, longDate } from "@/engine/fields";
import { hasHeadings, readTable } from "@/engine/copies";
import type { Values } from "@/engine/types";

export type Cost = { item: string; qty: number; each: number };
export type Student = { name: string; roll: string; section: string };
/** What is true of an event. Everything its papers have in common is written from this. */
export type Facts = {
  name: string; starts_on: string | null; ends_on: string | null; start_time: string; end_time: string; venue: string; people: number | null;
  participants: string; speaker: string; speaker_post: string; purpose: string; about: string; needs: string; budget: Cost[]; students: Student[]; club_id: string | null;
  /** What it came to, once it is over. */
  attended: number | null; spent: number | null;
};
export const PAPERS = ["letter", "duty", "budget", "report"] as const;
export type EventPaper = (typeof PAPERS)[number];
export const PAPER_NAMES: Record<EventPaper, string> = { letter: "Permission letter", duty: "On-duty attendance list", budget: "Budget", report: "Report" };
export const LIMITS = { costs: 60, students: 300 } as const;

/** Rs. 1,21,600, or with paise when there are any. */
export const money = (n: number) => `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const amount = (c: Cost) => Math.round(c.qty * c.each * 100) / 100;
export const total = (list: Cost[]) => Math.round(list.reduce((n, c) => n + amount(c), 0) * 100) / 100;
export const when = (f: Pick<Facts, "starts_on" | "ends_on">) => (!f.starts_on ? "" : !f.ends_on || f.ends_on === f.starts_on ? longDate(f.starts_on) : `${longDate(f.starts_on)} to ${longDate(f.ends_on)}`);
export const hours = (f: Pick<Facts, "start_time" | "end_time">) => [f.start_time, f.end_time].filter(Boolean).map(clock).join(" to ");
export const lastDay = (f: Pick<Facts, "starts_on" | "ends_on">) => f.ends_on ?? f.starts_on;

const cell = (s: string) => s.replace(/[|\n{}]+/g, " ").replace(/\s+/g, " ").trim();
/** A table in the plain markup long answers are written in. Columns nobody filled in are left out. */
const table = (head: string[], rows: string[][]) => {
  const keep = head.map((_, i) => i === 0 || rows.some((r) => r[i]));
  return [head, ...rows].map((r) => `| ${r.filter((_, i) => keep[i]).map((c) => cell(c) || " ").join(" | ")} |`).join("\n");
};
export const costTable = (list: Cost[]) => (list.length ? table(["Item", "Quantity", "Cost of each", "Amount"], [...list.map((c) => [c.item, c.qty.toLocaleString("en-IN"), money(c.each), money(amount(c))]), ["**Total**", "", "", `**${money(total(list))}**`]]) : "");
export const studentTable = (list: Student[]) => (list.length ? table(["S. No.", "Name", "Roll number", "Year and section"], list.map((s, i) => [String(i + 1), s.name, s.roll, s.section])) : "");

/** The answers an event gives to the blanks of one of its papers. */
export function answers(paper: EventPaper, f: Facts): Values {
  const shared = { event: f.name.trim(), dates: when(f), times: hours(f), venue: f.venue.trim() }, people = f.people ? String(f.people) : "", sum = f.budget.length ? money(total(f.budget)) : "";
  if (paper === "letter") return { ...shared, people, about: f.about.trim(), needs: f.needs.trim(), total: sum };
  if (paper === "duty") return { ...shared, students: studentTable(f.students) };
  if (paper === "budget") return { event: shared.event, dates: shared.dates, venue: shared.venue, people, items: costTable(f.budget), total: sum };
  return { ...shared, purpose: f.purpose.trim(), speaker: f.speaker.trim(), post: f.speaker_post.trim(), participants: f.participants.trim() };
}
/** Brings a draft in step with its event. An answer the writer has changed on the paper itself stays theirs, and is named in `kept` when the event has moved on from it. */
export function follow(paper: EventPaper, was: Facts, now: Facts, held: Values): { values: Values; changed: string[]; kept: string[] } {
  const before = answers(paper, was), after = answers(paper, now), values = { ...held }, changed: string[] = [], kept: string[] = [];
  for (const [k, v] of Object.entries(after)) {
    const has = (held[k] ?? "").trim();
    if (has === v) continue;
    if (!has || has === before[k]) { values[k] = v; changed.push(k); } else if (before[k] !== v) kept.push(k);
  }
  return { values, changed, kept };
}
/** Whether two versions of an event would write a paper differently. */
export const differs = (paper: EventPaper, a: Facts, b: Facts) => { const x = answers(paper, a), y = answers(paper, b); return Object.keys(y).some((k) => x[k] !== y[k]); };

const ROLL = /^(?=.*\d)[A-Za-z0-9/-]{5,}$/;
/** Students from a pasted list: a table from Excel, or one to a line as name, roll number, year and section, in any order. */
export function readStudents(src: string, most: number = LIMITS.students): Student[] {
  const rows = readTable(src), head = rows.length > 1 && (hasHeadings(rows) || rows[0].some((c) => /^(student )?name\b/i.test(c))) ? rows[0].map((h) => h.toLowerCase()) : null;
  const at = (like: RegExp) => head?.findIndex((h) => like.test(h)) ?? -1, name = at(/name/), roll = at(/roll|reg|hall|id\b/), section = at(/section|year|branch|class|dep/);
  return (head ? rows.slice(1) : rows).map((r) => {
    if (head && name >= 0) return { name: r[name] ?? "", roll: roll >= 0 ? r[roll] ?? "" : "", section: section >= 0 ? r[section] ?? "" : "" };
    // A serial number in front says nothing about anyone.
    const cells = (r.length > 1 && /^\d{1,3}[.)]?$/.test(r[0]) ? r.slice(1) : r).map((c) => c.replace(/^(?:[-•*]|\d{1,3}[.)])\s+/, "").trim()).filter(Boolean);
    const id = cells.findIndex((c, i) => i > 0 && ROLL.test(c)), rest = cells.filter((_, i) => i !== id);
    return { name: rest[0] ?? "", roll: id > 0 ? cells[id] : "", section: rest.slice(1).join(", ") };
  }).filter((s) => s.name).map((s) => ({ name: s.name.slice(0, 120), roll: s.roll.slice(0, 40), section: s.section.slice(0, 60) })).slice(0, most);
}
export const writeStudents = (list: Student[]) => list.map((s) => [s.name, s.roll, s.section].join(", ").replace(/(, )+$/, "")).join("\n");

/** How long after its last day an event is asked about, and how long letterly goes on asking. */
export const REPORT_AFTER = 2, REPORT_UNTIL = 60;
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
export function reportDue(f: Pick<Facts, "starts_on" | "ends_on"> & { no_report: boolean }, today: string): number | null {
  const last = lastDay(f), n = last && !f.no_report ? days(last, today) : -1;
  return n >= REPORT_AFTER && n <= REPORT_UNTIL ? n : null;
}
