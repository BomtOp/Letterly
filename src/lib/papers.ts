import { clock, longDate } from "@/engine/fields";
import { parseMarkup, toMarkup } from "@/engine/markup";
import type { DocContent, Node, TemplateField } from "@/engine/types";

/** What was read out of one file: its words, with tables as "| a | b |" rows. Pictures of pages travel beside it. */
export type Paper = { name: string; text: string };
export const PAPERS = { files: 6, pictures: 6, words: 60_000 };

const tidy = (s: string) => s.replace(/[|\r\n]+/g, " ").replace(/\{\{|\}\}/g, "").replace(/\s+/g, " ").trim();
/** Rows as a table in our plain markup. Empty rows and empty columns at the end are dropped. */
export function rowsText(rows: string[][]): string {
  const clean = rows.map((r) => r.map(tidy)).filter((r) => r.some(Boolean));
  const wide = Math.max(0, ...clean.map((r) => r.findLastIndex(Boolean) + 1));
  return clean.map((r) => `| ${Array.from({ length: wide }, (_, i) => r[i] ?? "").join(" | ")} |`).join("\n");
}
/** Comma or tab separated text, with quotes. */
export function csvRows(src: string): string[][] {
  const text = src.replace(/^\ufeff/, ""), top = text.split("\n", 1)[0], by = [",", "\t", ";"].map((c) => [c, top.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === by || c === "\n") { rows.at(-1)!.push(cell); cell = ""; if (c === "\n") rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

const isRow = (l: string) => /^\|.*\|$/.test(l.trim());
const cells = (l: string) => l.trim().slice(1, -1).split("|").map((c) => c.trim());
const runs = (text: string): { table: boolean; lines: string[] }[] => {
  const out: { table: boolean; lines: string[] }[] = [];
  for (const l of text.split("\n")) { const table = isRow(l); if (out.at(-1)?.table === table) out.at(-1)!.lines.push(l); else out.push({ table, lines: [l] }); }
  return out;
};
const SHOWN = 40;
/** Numbers the tables in what was read, so a long one can go on the page whole without the AI copying it out. */
export function numbered(papers: Paper[]): { text: string; tables: string[][][] } {
  const tables: string[][][] = [];
  const text = papers.map((p) => `File: ${p.name}\n${runs(p.text).map(({ table, lines }) => {
    if (!table || lines.length < 2) return lines.join("\n");
    tables.push(lines.map(cells));
    return `Table ${tables.length}, ${lines.length} rows with its heading:\n${lines.slice(0, SHOWN).join("\n")}${lines.length > SHOWN ? `\n(and ${lines.length - SHOWN} more rows like these)` : ""}`;
  }).join("\n")}`).join("\n\n");
  return { text, tables };
}
/** Puts the asked-for tables where the AI pointed at them: [table:2], or [table:2:1,3] for some of its columns. */
export const withTables = (markup: string, tables: string[][][]) => markup.replace(/^[ \t]*\[table:(\d+)(?::([\d, ]+))?\][ \t]*$/gm, (_, n: string, cols?: string) => {
  const t = tables[Number(n) - 1];
  if (!t) return "";
  const pick = cols?.split(",").map((c) => Number(c) - 1).filter((c) => c >= 0 && c < t[0].length);
  return `\n${rowsText(pick?.length ? t.map((r) => pick.map((c) => r[c] ?? "")) : t)}\n`;
});

const CLOCK = /(?<![\d:.])(?:[01]\d|2[0-3]):[0-5]\d(?![\d:]|\s*[ap]\.?m\b)/gi;
/** Dates and times the AI left the way blanks hold them, written as a letter does. Times change only when one is past noon by the 24-hour clock, since 02:30 alone may already mean the afternoon. */
export function plainDates(markup: string): string {
  const s = markup.replace(/(?<![\w-])\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?![\w-])/g, longDate);
  return (s.match(CLOCK) ?? []).some((t) => +t.slice(0, 2) > 12) ? s.replace(new RegExp(`${CLOCK.source}(?:\\s*(?:hrs?|hours)\\b\\.?)?`, "gi"), clock) : s;
}

const WHO = /\b(?:names?|students?|participants?|members?|coordinators?|co-ordinators?|conven[eo]rs?|faculty|speakers?|guests?|judges?|mentors?|volunteers?|winners?|roll|h\.?t\.?|hall ?ticket|reg(?:istration|d)?|phone|mobile|contact|e-?mail)\b/i;
const NOT_WHO = /\b(?:event|club|college|department|dept|branch|company|institut\w+|venue|activity|topic|item|team|project|course|subject|number of|no\.? of|total|count|date|time)\b/i;
/** Words that head a column beside the names, and are nobody's. */
const HEADING = /^(?:cost|costs|price|amount|total|marks?|score|rank|place|position|prize|year|section|branch|class|status|remarks?|signature|sign|role|designation|topic|address|age|gender|attendance|present|absent|details|quantity|qty|fee|paid|size)s?$/i;
const CODE = /(?<![\p{L}\p{N}])(?=[A-Z0-9]*[A-Z])(?=(?:[A-Z]*\d){4})[A-Z0-9]{8,14}(?![\p{L}\p{N}])/giu;
const PHONE = /(?<![\d.])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const NAME = /(?:\p{Lu}\.|\p{Lu}[\p{L}'’]+)(?:\s+(?:\p{Lu}\.?(?!\p{L})|\p{Lu}[\p{L}'’]+))+/gu;
const PLACE = /\b(?:Hall|Lab|Laboratory|Block|Room|Auditorium|Club|Department|College|University|Campus|Branch|Engineering|Science|Seminar|Computer|Year|Section|Roll|Name|Phone|Mobile|Email)\b/i;
/** People and numbers that lists and reports carry: name and contact columns, roll numbers, phones, emails, and names on the same line as one. */
export function listed(text: string): string[] {
  const out = [...(text.match(CODE) ?? []), ...(text.match(PHONE) ?? []), ...(text.match(EMAIL) ?? [])];
  const keep = (c: string) => { const v = c.replace(/\*\*/g, "").trim(); if (v.length > 2 && v.length < 80 && !/\{\{/.test(v) && !HEADING.test(v) && (/[\p{L}\p{M}]{3}|\p{L}[. ]\p{L}/u.test(v) || v.replace(/\D/g, "").length > 5)) out.push(v); };
  for (const { table, lines } of runs(text)) {
    if (table) {
      const rows = lines.map(cells), who = rows[0].map((h) => WHO.test(h) && !NOT_WHO.test(h));
      for (const r of rows.slice(1)) r.forEach((c, i) => { if (who[i]) keep(c); });
      if (rows[0].length === 2) for (const [a, b] of rows) if (WHO.test(a) && !NOT_WHO.test(a)) b.split(/,|;| and /).forEach(keep);
      continue;
    }
    for (const l of lines) {
      const told = /^\s*(?:[-•]\s*)?([\p{L}. -]{3,40}?)\s*[:–]\s*(.+)$/u.exec(l), about = told && WHO.test(told[1]) && !NOT_WHO.test(told[1]);
      const near = l.search(CODE) >= 0 || l.search(PHONE) >= 0 || l.search(EMAIL) >= 0;
      if (about || near) for (const n of (near ? l : told![2]).match(NAME) ?? []) if (!PLACE.test(n)) keep(n);
    }
  }
  return [...new Set(out.map((x) => x.trim()))];
}

/** The page as the AI sees it. Photographs are numbered and empty lines are kept, so both can go back where they were. */
export function shown(doc: DocContent): string {
  let photos = 0;
  return doc.content.map((n) => (n.type === "photo" ? `[photo:${++photos}]` : n.type === "paragraph" && !n.content?.length ? "[space]" : toMarkup({ type: "doc", content: [n] }))).filter(Boolean).join("\n\n");
}
/** The AI's page, with every part it left alone put back exactly as it was: photographs, column widths, underlining and all. */
export function woven(markup: string, was: DocContent, fields: TemplateField[]): DocContent {
  const photos = was.content.filter((n) => n.type === "photo"), used = new Set<Node>();
  const same = new Map<string, Node[]>();
  for (const n of was.content) { const k = toMarkup({ type: "doc", content: [n] }); if (k) same.set(k, [...(same.get(k) ?? []), n]); }
  const content = parseMarkup(markup, fields, true).content.flatMap((n): Node[] => {
    const words = n.type === "paragraph" && n.content?.length === 1 ? n.content[0].text : undefined, at = /^\[photo:(\d+)\]$/.exec(words?.trim() ?? "");
    if (at) { const p = photos[Number(at[1]) - 1]; if (!p || used.has(p)) return []; used.add(p); return [p]; }
    return [same.get(toMarkup({ type: "doc", content: [n] }))?.shift() ?? n];
  });
  return { type: "doc", content: [...content, ...photos.filter((p) => !used.has(p))] };
}
