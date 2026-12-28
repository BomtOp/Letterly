import type { Copies, DocumentData, TemplateField, Values } from "./types";

export const MOST_COPIES = 100;

/** Rows of cells from whatever was pasted: Excel and Sheets put tabs between cells, a CSV file commas, a plain list one name to a line. */
export function readTable(src: string): string[][] {
  const text = src.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const by = text.includes("\t") ? "\t" : ",";
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  const next = () => { rows.at(-1)!.push(cell.replace(/\s+/g, " ").trim()); cell = ""; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === by) next();
    else if (c === "\n") { next(); rows.push([]); }
    else cell += c;
  }
  next();
  const full = rows.filter((r) => r.some(Boolean));
  const wide = Math.max(0, ...full.map((r) => r.findLastIndex(Boolean) + 1));
  return full.map((r) => Array.from({ length: wide }, (_, i) => r[i] ?? ""));
}

/** The table a paste holds, or null when it is ordinary text. Commas alone don't make a table: sentences have those too. */
export const pastedTable = (src: string): string[][] | null => {
  if (!src.includes("\t")) return null;
  const rows = readTable(src);
  return rows.length && rows[0].length > 1 ? rows : null;
};
/** Headings are words. A first row with a number in it is already somebody's details. */
export const hasHeadings = (rows: string[][]) => rows.length > 1 && rows[0].every((c) => c && !/\d/.test(c)) && rows.slice(1).some((r) => r.some((c) => /\d/.test(c)));

const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g)?.join(" ") ?? "";
const SMALL = new Set(["s", "the", "of", "on", "and", "a", "no", "number"]);
const alike = (heading: string, f: TemplateField) => {
  const h = words(heading), l = words(f.label);
  if (!h) return 0;
  if (h === l || h === words(f.key)) return 3;
  const a = h.split(" ").filter((w) => !SMALL.has(w)), b = new Set(l.split(" "));
  return a.length && a.every((w) => b.has(w)) ? 2 : a.some((w) => w.length > 3 && b.has(w)) ? 1 : 0;
};
/** Blanks that can differ from copy to copy. A long answer doesn't fit in a cell. */
export const copyFields = (fields: TemplateField[]) => fields.filter((f) => f.type !== "textarea");

/** Which column fills which blank, by its heading. A list without headings starts with the names. */
export function matchColumns(rows: string[][], fields: TemplateField[]): { headings: boolean; columns: Record<string, number> } {
  const list = copyFields(fields), first = rows[0] ?? [];
  const pairs = first.flatMap((h, i) => list.map((f) => ({ i, key: f.key, score: alike(h, f) }))).filter((p) => p.score).sort((a, b) => b.score - a.score);
  const columns: Record<string, number> = {};
  for (const p of pairs) if (!(p.key in columns) && !Object.values(columns).includes(p.i)) columns[p.key] = p.i;
  if (pairs.length) return { headings: true, columns };
  const name = list.find((f) => /\bname\b/i.test(f.label) && !/event/i.test(f.label)) ?? list[0];
  return { headings: hasHeadings(rows), columns: name && first.length ? { [name.key]: 0 } : {} };
}

/** 5/8/2026 is the fifth of August here. Anything else that isn't a date is left as it was typed. */
function answer(f: TemplateField | undefined, v: string): string {
  const m = f?.type === "date" ? /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(v) : null;
  return m && +m[2] <= 12 && +m[1] <= 31 ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : v;
}
export function makeCopies(rows: string[][], columns: Record<string, number>, fields: TemplateField[]): Copies {
  const keys = copyFields(fields).map((f) => f.key).filter((k) => columns[k] !== undefined);
  return { keys, rows: rows.map((r) => keys.map((k) => answer(fields.find((f) => f.key === k), r[columns[k]] ?? ""))) };
}
/** The first gap that would leave a copy unfinished, in words. */
export function copiesGap(c: Copies, fields: TemplateField[], firstRow = 1): string | null {
  for (const [n, r] of c.rows.entries()) for (const [i, k] of c.keys.entries()) {
    const f = fields.find((x) => x.key === k);
    if (f?.required && !r[i]) return `Row ${n + firstRow} has nothing for "${f.label}".`;
  }
  return null;
}

/** What the database holds, checked, because a draft's owner can write to it directly. */
export function readCopies(x: unknown): Copies | null {
  const c = x as Copies | null;
  if (!c || !Array.isArray(c.keys) || !Array.isArray(c.rows)) return null;
  const keys = c.keys.filter((k) => typeof k === "string").slice(0, 30);
  const rows = c.rows.filter(Array.isArray).slice(0, MOST_COPIES).map((r) => keys.map((_, i) => (typeof r[i] === "string" ? r[i].slice(0, 500) : "")));
  return keys.length && rows.length ? { keys, rows } : null;
}
export const copyValues = (c: Copies, n: number): Values => Object.fromEntries(c.keys.map((k, i) => [k, c.rows[n][i]]));
/** The finished documents: one, or one for each row of the list. */
export const eachCopy = (d: DocumentData): DocumentData[] =>
  d.copies ? d.copies.rows.map((_, n) => ({ ...d, copies: null, values: { ...d.values, ...copyValues(d.copies!, n) } })) : [d];
