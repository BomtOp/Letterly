import { longDate } from "@/engine/fields";
import { mergeLayout } from "@/engine/layout";
import type { Context, DocumentData, Layout, Node } from "@/engine/types";
import { lastDay, money, when } from "./event";

export type Done = { id: string; mine: boolean; written_by: string; name: string; starts_on: string; ends_on: string | null; venue: string; speaker: string; people: number | null; attended: number | null; planned: number | null; spent: number | null; certificates: number };
export type Span = { key: string; label: string; from: string; to: string };
const pair = (y: number) => `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
/** An academic year runs from June to May. It is written "2026-27", and a calendar year "2026". */
export function readSpan(key: string | null | undefined, today: string): Span {
  const y = Number(today.slice(0, 4)), now = Number(today.slice(5, 7)) >= 6 ? y : y - 1;
  const [, a, b] = /^(20\d\d)(-\d\d)?$/.exec(key ?? "") ?? [], first = a ? Number(a) : now;
  if (a && !b) return { key: a, label: `January to December ${a}`, from: `${a}-01-01`, to: `${a}-12-31` };
  return { key: pair(first), label: `Academic year ${pair(first)}`, from: `${first}-06-01`, to: `${first + 1}-05-31` };
}
export const spans = (today: string): Span[] => {
  const now = Number(readSpan(null, today).key.slice(0, 4)), y = Number(today.slice(0, 4));
  return [...[0, 1, 2, 3].map((n) => pair(now - n)), String(y), String(y - 1)].map((k) => readSpan(k, today));
};

const sum = (l: (number | null)[]) => Math.round(l.reduce<number>((n, x) => n + (x ?? 0), 0) * 100) / 100;
/** What a year came to. Only figures somebody entered after an event are added up: a plan is not a result. */
export function tally(all: Done[], today: string) {
  const over = all.filter((e) => (lastDay(e) ?? "") <= today);
  return { over, coming: all.length - over.length, attended: sum(over.map((e) => e.attended)), spent: sum(over.map((e) => e.spent)), certificates: sum(over.map((e) => e.certificates)), noCount: over.filter((e) => e.attended === null), noCost: over.filter((e) => e.spent === null) };
}
const count = (n: number) => n.toLocaleString("en-IN");
const some = (n: number, one: string, more: string) => `${count(n)} ${n === 1 ? one : more}`;

export const RECORD_LAYOUT: Layout = mergeLayout({ orientation: "landscape", size: 11, margins: { top: 44, right: 20, bottom: 20, left: 20 }, header: { left: 57.3 }, footer: { pageNumbers: true }, marksBox: { top: 13, height: 24 }, watermark: false, signatures: [{ role: "faculty", label: "Faculty Coordinator" }, { role: "hod", label: "Head of the Department" }, { role: "management", label: "Principal" }] });

/** The year's record as a document. It is built from nodes, not markup, so nothing in an event's name can be read as formatting. */
export function recordData({ club, span, events, context, today }: { club: string; span: Span; events: Done[]; context: Context; today: string }): DocumentData {
  const t = tally(events, today), text = (s: string, bold = false): Node[] => (s ? [{ type: "text", text: s, ...(bold ? { marks: [{ type: "bold" as const }] } : {}) }] : []);
  const para = (s: string, align?: string, bold = false): Node => ({ type: "paragraph", ...(align ? { attrs: { textAlign: align } } : {}), content: text(s, bold) });
  const table = (widths: number[], rows: string[][], last = false): Node => ({ type: "table", content: rows.map((r, i) => ({ type: "tableRow", content: r.map((c, n) => ({ type: i ? "tableCell" : "tableHeader", attrs: { colwidth: [widths[n]] }, content: [para(c, undefined, last && i === rows.length - 1)] })) })) });
  const heading = (s: string, level: number, align?: string): Node => ({ type: "heading", attrs: { level, ...(align ? { textAlign: align } : {}) }, content: text(s) });
  const people = (e: Done) => (e.attended !== null ? count(e.attended) : e.people ? `${count(e.people)} expected` : "Not noted"), rupees = (n: number) => money(n).replace(/^Rs\. ?/, ""), planned = (e: Done) => (e.planned ? rupees(e.planned) : ""), missing = (l: Done[], what: string) => (l.length ? `${some(l.length, "event has", "events have")} no ${what} noted, so ${l.length === 1 ? "it isn't" : "they aren't"} in this total.` : "");
  return {
    title: `${club} record of events, ${span.key}`, fields: [], values: {}, layout: RECORD_LAYOUT, context, date: today, ref: null, files: {},
    content: { type: "doc", content: [
      heading(`${club}: record of events`, 1, "center"), para(`${span.label} (${longDate(span.from)} to ${longDate(span.to)})`, "center"),
      heading("The year in figures", 2),
      table([250, 180, 540], [["What", "Total", "Note"], ["Events held", count(t.over.length), ""], ["People who attended", count(t.attended), missing(t.noCount, "headcount")], ["Amount spent", money(t.spent), missing(t.noCost, "spending")], ...(t.certificates ? [["Certificates given", count(t.certificates), ""]] : [])]),
      heading("Events", 2),
      table([42, 215, 150, 140, 143, 84, 98, 98], [["No.", "Event", "Date", "Venue", "Speaker or guest", "Attended", "Planned (Rs.)", "Spent (Rs.)"], ...t.over.map((e, i) => [String(i + 1), e.name, when(e), e.venue, e.speaker, people(e), planned(e), e.spent !== null ? rupees(e.spent) : "Not noted"]), ["", "Total", "", "", "", count(t.attended), t.over.some((e) => e.planned) ? rupees(sum(t.over.map((e) => e.planned))) : "", rupees(t.spent)]], true),
      para(`Prepared on ${longDate(today)}.`), { type: "signatures", attrs: { align: "spread" } },
    ] },
  };
}
