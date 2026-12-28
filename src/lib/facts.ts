import { isBuiltIn, longDate } from "@/engine/fields";
import { people } from "./personal";

/** What code can be surer of than any AI: that a page is well formed, that sums add up, and that its facts came from the writer. */

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH = "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const WEEKDAY = "(?:Sun|Mon|Tues?|Wed(?:nes)?|Thur?s?|Fri|Sat(?:ur)?)(?:day)?";
const NTH = "(?:st|nd|rd|th)?";
const JOIN = "(?:\\s*(?:,|and|&|to|till|until|-|–)\\s*)";
type Day = { iso: string; /** The writer left the year out, so it was worked out. */ guessed: boolean; weekday?: string; at: number; end: number };

const real = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ""; };
const apart = (a: string, b: string) => (Date.parse(a) - Date.parse(b)) / 864e5;
const dayOf = (iso: string) => DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()];

/** Every date in a text, however it is written. 05/02/2027 is 5 February, as in India. */
export function dates(text: string, today: string): Day[] {
  const out: Day[] = [];
  const near = (m: number, d: number) => { const y = +today.slice(0, 4), was = real(y, m, d); return was && apart(was, today) < -150 ? real(y + 1, m, d) : was || real(y + 1, m, d); };
  const add = (r: RegExpMatchArray, y: string | undefined, m: number, days: number[]) => {
    const at = r.index!, end = at + r[0].length, year = y ? (y.length === 2 ? 2000 + +y : +y) : 0;
    const before = new RegExp(`\\b(${WEEKDAY})[,\\s]+(?:the\\s+)?$`, "i").exec(text.slice(Math.max(0, at - 18), at)), after = new RegExp(`^\\s*[,(]\\s*(${WEEKDAY})\\b`, "i").exec(text.slice(end, end + 16));
    const said = days.length === 1 ? (before ?? after)?.[1].slice(0, 3).toLowerCase() : undefined;
    for (const d of days) { const iso = year ? real(year, m, d) : near(m, d); if (iso) out.push({ iso, guessed: !year, at, end, ...(said ? { weekday: DAYS.find((x) => x.toLowerCase().startsWith(said)) } : {}) }); }
  };
  const list = (s: string, last: number) => {
    const days = [...s.matchAll(/\d{1,2}/g)].map((x) => +x[0]);
    // "21 to 24 August" means the days between as well.
    if (days.length === 1 && /to|till|until|-|–/i.test(s) && days[0] < last) return Array.from({ length: last - days[0] + 1 }, (_, i) => days[0] + i);
    return [...days, last];
  };
  const month = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  for (const r of text.matchAll(/(?<![\w-])(\d{4})-(\d{2})-(\d{2})(?![\w-])/g)) add(r, r[1], +r[2], [+r[3]]);
  for (const r of text.matchAll(/(?<![\w/.-])(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})(?![\w/-]|\.\d)/g)) add(r, r[4], +r[3], [+r[1]]);
  for (const r of text.matchAll(new RegExp(`(?<![\\w:.])((?:\\d{1,2}${NTH}${JOIN}){0,8})(\\d{1,2})${NTH}\\s*(?:of\\s+)?[-\\s]?(${MONTH})\\b\\.?(?:[,\\s-]*((?:19|20)\\d{2})\\b)?`, "gi"))) add(r, r[4], month(r[3]), list(r[1], +r[2]));
  for (const r of text.matchAll(new RegExp(`\\b(${MONTH})\\b\\.?\\s+((?:\\d{1,2}${NTH}${JOIN}){0,8})(\\d{1,2})${NTH}(?![\\w:]|\\s*[ap]\\.?m\\b)(?:,?\\s*((?:19|20)\\d{2})\\b)?`, "gi"))) if (!out.some((x) => x.at < r.index! + r[0].length && r.index! < x.end)) add(r, r[4], month(r[1]), list(r[2], +r[3]));
  return out.sort((a, b) => a.at - b.at);
}

const at = (h: number, m = 0) => (h % 12) * 60 + m;
const TIME = /(?<![\d:.])(\d{1,2})(?:[:.](\d{2}))?\s*[ap]\.?\s?m\b\.?|(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/gi;
/** Times on a twelve-hour dial, since "9.30 to 4" says no more than that. */
const times = (text: string) => [...text.matchAll(TIME)].map((r) => ({ word: r[0].trim(), v: at(+(r[1] ?? r[3]), +(r[2] ?? r[4] ?? 0)) }));
const loose = (text: string) => new Set([...times(text).map((t) => t.v), ...[...text.matchAll(/(?<![\d,/])(\d{1,2})(?:[:.](\d{2}))?(?!\d|[,/.]\d)/g)].filter((r) => +r[1] < 24 && +(r[2] ?? 0) < 60).map((r) => at(+r[1], +(r[2] ?? 0))), ...(/\bnoon\b/i.test(text) ? [0] : [])]);

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, dozen: 12, half: 50 };
const TIMES: Record<string, number> = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7 };
const near = (a: number, b: number, by = 0.011) => Math.abs(a - b) <= by;
const value = (s: string) => Number(s.replace(/,/g, ""));
function numbers(text: string): { word: string; v: number }[] {
  const plain = text.replace(/\{\{[^{}]*\}\}|\[[a-z]+:[^\]]*\]/g, " ");
  return [...plain.matchAll(/(?<![\p{L}\p{N}_])(\d[\d,]*(?:\.\d+)?)(?:\s*(k|thousand|lakhs?|lacs?|crores?)\b)?(?=st\b|nd\b|rd\b|th\b|[^\p{L}\p{N}]|$)/giu)].map((r) => ({ word: r[0].trim(), v: value(r[1].replace(/,$/, "")) * (TIMES[r[2]?.toLowerCase()] ?? 1) }));
}

const isRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const cells = (l: string) => l.trim().slice(1, -1).split("|").map((c) => c.trim());
const row = (c: string[]) => `| ${c.join(" | ")} |`;
/** Runs of rows, as [first line, rows]. */
function tables(lines: string[]): { from: number; rows: string[][] }[] {
  const out: { from: number; rows: string[][] }[] = [];
  lines.forEach((l, i) => { if (!isRow(l)) return; const t = out.at(-1); if (t && t.from + t.rows.length === i) t.rows.push(cells(l)); else out.push({ from: i, rows: [cells(l)] }); });
  return out;
}
const CELL = /^(\**\s*(?:Rs\.?|INR|₹)?\s*)(\d[\d,]*(?:\.\d+)?)(\s*(?:\/-)?\s*\**)$/i;
const cellNumber = (c: string | undefined) => { const m = CELL.exec(c ?? ""); return m ? value(m[2]) : null; };
const written = (was: string, v: number) => was.replace(CELL, (_, a: string, n: string, z: string) => { const cents = /\.\d/.test(n) || !Number.isInteger(Math.round(v * 100) / 100); return `${a}${/,/.test(n) || v >= 1000 && /,/.test(was) ? v.toLocaleString("en-IN", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 }) : v.toFixed(cents ? 2 : 0)}${z}`; });

const label = (r: string[], till: number) => r.slice(0, till).join(" ").replace(/\*/g, "").trim();
/** Works every bill in a page out again. A wrong answer of the AI's is put right. One the writer gave is left, and said. */
export function sums(markup: string, source: string): { markup: string; notes: string[] } {
  const lines = markup.split("\n"), notes: string[] = [], swaps: [string, string][] = [], given = new Set(numbers(source).map((n) => n.v));
  for (const t of tables(lines)) {
    const head = t.rows[0].map((h) => h.replace(/\*/g, "").toLowerCase()), wide = head.length;
    const amount = head.findLastIndex((h) => /amount|total|cost|price|expen|\brs\b|rupees|₹/.test(h) && !/unit|rate|each|per\b/.test(h));
    if (amount < 1 || t.rows.length < 3) continue;
    const many = head.findIndex((h, i) => i < amount && /qty|quantit|\bnos?\b\.?$|number|units|count|persons|people/.test(h) && !/^s\.?\s*(?:l\.?\s*)?no/.test(h));
    const each = head.findIndex((h, i) => i < amount && i !== many && /rate|price|each|per\b|cost/.test(h));
    const plainBill = !head.some((h) => /tax|gst|discount|off\b/.test(h));
    const put = (r: number, v: number, what: string) => {
      const was = t.rows[r][amount], old = cellNumber(was)!, right = Math.round(v * 100) / 100;
      if (near(old, right, 1)) return old;
      if (given.has(old)) { notes.push(`${what} says ${was.replace(/\*/g, "")}, but it works out to ${right.toLocaleString("en-IN")}.`); return old; }
      const now = written(was, right);
      t.rows[r][amount] = now;
      if (old >= 100) swaps.push([CELL.exec(was)![2], CELL.exec(now)![2]]);
      return right;
    };
    let items = 0, count = 0, extra = 0, known = true;
    for (let r = 1; r < t.rows.length; r++) {
      const c = t.rows[r], name = label(c, amount), v = cellNumber(c[amount]);
      if (c.length !== wide) { known = false; continue; }
      const sum = /^(?:sub|grand|net|overall)?[\s-]*total\b|^total\b|\btotal\s*(?:\(.*\))?$/i.test(name.replace(/^\d+\s+/, "")), tax = /\b(?:gst|tax|vat|service charge)\b/i.test(name), less = /discount|less|advance|round|deduct|paid|balance/i.test(name);
      if (v === null) { if (c[amount].replace(/[*\s—-]/g, "")) known = false; continue; }
      if (less) { known = false; continue; }
      if (sum) { if (known && count > 1) put(r, /sub/i.test(name) ? items : items + extra, name || "The total"); continue; }
      if (tax) { const p = /(\d+(?:\.\d+)?)\s*%/.exec(label(c, wide)); extra += p && known && count ? put(r, items * +p[1] / 100, name) : v; continue; }
      const q = many < 0 ? null : cellNumber(c[many]), u = each < 0 ? null : cellNumber(c[each]);
      items += q !== null && u !== null && plainBill ? put(r, q * u, name) : v;
      count++;
    }
    t.rows.forEach((c, i) => { if (isRow(lines[t.from + i])) lines[t.from + i] = row(c); });
  }
  // The same sum may have been said in a sentence too.
  for (const [a, b] of swaps) for (let i = 0; i < lines.length; i++) if (!isRow(lines[i])) lines[i] = lines[i].replace(new RegExp(`(?<![\\d,.])(?:${a.replace(/[.]/g, "\\.")}|${value(a).toLocaleString("en-IN").replace(/[.]/g, "\\.")})(?![\\d]|,\\d|\\.\\d)`, "g"), b);
  return { markup: lines.join("\n"), notes };
}

const ALIAS: [RegExp, string][] = [
  [/^(?:today|letter|current|issue)?[._]?date$/, "date"], [/(?:institution|college|recipient|university|campus|organi[sz]ation).*(?:city|pin|town)|^(?:city|pincode)$/, "institution.city"],
  [/(?:institution|college|recipient|university|campus|organi[sz]ation).*(?:address|place|location|street)|^address$/, "institution.address"], [/institution|college|university|campus|organi[sz]ation/, "institution.name"],
  [/^(?:recipient|to)[._](?:role|post|title|position|to)$|^recipient$|^to$/, "recipient.designation"], [/^(?:sender|my|writer)[._](?:role|post|title|position)$/, "sender.designation"], [/^(?:sender|my|writer)[._]club/, "club.name"], [/^(?:sender|my|writer)[._](?:dept|branch)/, "sender.department"],
  [/^(?:sender|my|writer)[._](?:year|section|class)/, "sender.year_section"], [/^(?:sender|my|writer)[._](?:roll|id|reg)/, "sender.roll_no"], [/^(?:sender|my|writer)[._](?:mobile|contact|number)/, "sender.phone"], [/^(?:my|writer)[._]name$|^sender$|^signature$/, "sender.name"], [/^club/, "club.name"], [/^dep(?:t|artment)/, "department.name"],
];
const ALONE = /^\[(?:signatures:\w+|page|space|photo:\d+|table:[\d:, ]+)\]$/;
const kind = (l: string) => (isRow(l) ? "row" : ALONE.test(l) || /^#{1,2} |^-{3,}$/.test(l) ? "alone" : /^- /.test(l) ? "bullet" : "text");
/** An AI's page, put in the shape our markup needs: parts kept apart, blanks by their right names, and nothing left over from Markdown. */
export function tidyPage(markup: string, keys: string[]): string {
  const src = (markup.includes("\n") ? markup : markup.replace(/\\n/g, "\n")).replace(/\r/g, "").replace(/^\s*```\w*\s*$/gm, "");
  const lines = src.split("\n").flatMap((raw) => {
    let l = raw.trim().replace(/^#{3,}\s+/, "## ").replace(/^[*•]\s+/, "- ").replace(/<br\s*\/?>/gi, " ").replace(/__([^_]+)__/g, "**$1**");
    if (/^\|/.test(l) && !/\|$/.test(l)) l += " |";
    if (/^\|[\s|:-]+\|$/.test(l) && /-/.test(l)) return [];
    // A directive on the end of a sentence would be printed as words.
    const inside = /^(.*\S)\s*(\[(?:signatures:\w+|page)\])$/.exec(l);
    return inside ? [inside[1], inside[2]] : [l];
  });
  const out: string[] = [];
  for (const l of lines) {
    let lost = false;
    const now = l.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, k: string) => {
      if (isBuiltIn(k) || keys.includes(k)) return `{{${k}}}`;
      const low = k.toLowerCase().replace(/\s+/g, "_"), own = keys.find((x) => x.toLowerCase() === low);
      const as = own ?? (isBuiltIn(low) ? low : ALIAS.find(([r]) => r.test(low))?.[1]);
      if (!as) lost = true;
      return as ? `{{${as}}}` : "________";
    });
    if (lost && !/[\p{L}\p{N}]/u.test(now.replace(/\{\{[^{}]*\}\}/g, ""))) { if (!/\{\{/.test(now)) continue; }
    const last = out.at(-1);
    if (now && last && (kind(now) !== kind(last) || kind(now) === "alone") && !(kind(now) === "text" && kind(last) === "text")) out.push("");
    out.push(now);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

const GAP = /\[(?!(?:signatures|photo|table):|page\]|space\])(?:insert |enter |your |the |name|date|time|venue|add )?[A-Za-z][A-Za-z /'’-]{2,48}\]|\b[Xx]{2,}\b|\bTB[DC]\b|\blorem ipsum\b/gi;
const RELATIVE = new RegExp(`\\b(?:today|tomorrow|yesterday|tonight|next|last|this|coming|week|weekend|month|fortnight|repu|ninna|ellundi|kal|parso|${WEEKDAY})\\b`, "i");
const SPAN = /\b(?:days?|weeks?|roju\w*|din|after|onwards?|following|to|till|until|through)\b/i;
const some = (l: string[], n = 6) => { const u = [...new Set(l)]; return u.slice(0, n).join(", ") + (u.length > n ? ` and ${u.length - n} more` : ""); };

export type Checked = { markup: string; /** For the writer to look at. */ notes: string[]; /** For the AI, when it should try once more. */ faults: string[]; /** How much is wrong, to tell two tries apart. */ wrong: number };
/** Goes over an AI's page against everything it was given. Certain mistakes are put right; anything that can't be traced is said. */
export function checkPage(page: string, o: { source: string; /** The part of it that is this request: old letters may hold any date. */ said?: string; today: string; keys: string[]; had?: string; /** Facts may be in a picture, which code can't read. */ pictures?: boolean }): Checked {
  const { source, today } = o, said = o.said ?? source, had = o.had ?? "", faults: string[] = [];
  let text = tidyPage(page, o.keys);
  const given = dates(source, today), relative = RELATIVE.test(said), span = SPAN.test(said);
  const sourced = (d: Day) => given.some((g) => g.iso === d.iso || (g.guessed || d.guessed) && g.iso.slice(5) === d.iso.slice(5)) || d.iso === today || (span && given.some((g) => apart(d.iso, g.iso) > 0 && apart(d.iso, g.iso) <= 14)) || (relative && Math.abs(apart(d.iso, today)) <= 45);

  // The letter's own date is letterly's to fill in, unless the writer gave another.
  if (/\{\{date\}\}/.test(had) && !/\{\{date\}\}/.test(text)) text = text.replace(/^(\**\s*Date\s*:?\s*\**\s*:?\s*)(.+)$/im, (whole, a: string, v: string) => { const d = dates(v, today)[0]; return d && given.some((g) => g.iso === d.iso) && d.iso !== today ? whole : `${a.replace(/\s*$/, " ")}{{date}}`; });
  text = text.replace(GAP, () => { faults.push("It has a placeholder in it. Leave the sentence out, or ask for the fact under \"missing\"."); return "________"; });

  const done = sums(text, source), notes = [...done.notes];
  text = done.markup;

  // A weekday that doesn't belong to its date.
  for (const g of dates(said, today)) if (g.weekday && g.weekday !== dayOf(g.iso)) notes.push(`You wrote ${g.weekday} for ${longDate(g.iso)}, which is a ${dayOf(g.iso)}. Check which one is right.`);
  for (const d of dates(text, today).reverse()) if (d.weekday && d.weekday !== dayOf(d.iso)) {
    const from = Math.max(0, d.at - 14), zone = text.slice(from, d.end + 14);
    text = text.slice(0, from) + zone.replace(new RegExp(`\\b${d.weekday.slice(0, 3)}\\w*`, "i"), dayOf(d.iso)) + text.slice(d.end + 14);
  }

  const found = dates(text, today), body = text.replace(/\{\{[^{}]*\}\}/g, " ");
  const strayDays = found.filter((d) => !sourced(d)).map((d) => longDate(d.iso));
  const clocks = loose(source), strayTimes = times(body).filter((t) => !clocks.has(t.v)).map((t) => t.word);

  // Numbers, once dates, times and row numbers are out of the way.
  let rest = body;
  for (const d of dates(body, today).reverse()) rest = rest.slice(0, d.at) + " ".repeat(Math.max(0, d.end - d.at)) + rest.slice(d.end);
  rest = rest.replace(TIME, " ");
  const lines = rest.split("\n"), columns: number[][] = [];
  for (const t of tables(lines)) {
    const serial = /^(?:s|sl|sr)?\.?\s*(?:no|number|#)\.?$|^#$/i.test(t.rows[0][0].replace(/\*/g, "")) || (t.rows.length > 2 && t.rows.slice(1).every((r, i) => cellNumber(r[0]) === i + 1));
    t.rows.forEach((c, i) => { lines[t.from + i] = row(serial ? c.slice(1) : c); });
    t.rows[0].forEach((_, c) => columns.push(t.rows.slice(1).map((r) => cellNumber(r[c])).filter((v): v is number => v !== null)));
  }
  const base = [...new Set([...numbers(source).map((n) => n.v), ...Object.entries(WORDS).filter(([w]) => new RegExp(`\\b${w}\\b`, "i").test(source)).map(([, v]) => v), ...columns.map((c) => c.length)])].slice(0, 250);
  const added = new Set<number>();
  for (const c of columns) { let s = 0; for (const v of c) { s += v; added.add(Math.round(s * 100) / 100); for (const p of base) if (p > 0 && p < 100) { added.add(Math.round(s * p) / 100); added.add(Math.round(s * (100 + p)) / 100); } } }
  const pairs = base.length <= 120 ? base : [], year = +today.slice(0, 4);
  const holds = (n: number) => n <= 1 || Math.abs(n - year) <= 1 || base.some((b) => near(b, n)) || [...added].some((a) => near(a, n, 1))
    || pairs.some((a) => pairs.some((b) => near(a * b, n) || near(a + b, n) || near(a - b, n) || near(a * b / 100, n, 0.51) || (b > 0 && a <= b && near(a / b * 100, n, 0.51))));
  const strayNumbers = lines.flatMap((l) => numbers(l.replace(/^\s*\d+[.)]\s/, ""))).filter((n) => !holds(n.v)).map((n) => n.word);
  const flat = source.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
  const strayPeople = people(body).filter((p) => !p.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter((w) => w.length > 2).every((w) => flat.includes(w)));

  const stray = [...strayDays, ...strayTimes, ...strayNumbers, ...strayPeople];
  if (stray.length && o.pictures) notes.push(`Read from your picture, so compare with it: ${some(stray, 8)}.`);
  else if (stray.length) { notes.push(`Not in what you gave me, so check: ${some(stray)}.`); faults.push(`These are in the letter but nobody gave them: ${some(stray, 12)}. Take them out, or use the right ones.`); }

  const asks = /subject\s*:[^\n]*\b(?:request|permission|permit|sanction|approval|invit)/i.test(text.replace(/\*/g, ""));
  const ahead = found.filter((d) => d.iso !== today);
  if (asks && ahead.length && ahead.every((d) => d.iso < today)) notes.push(`${longDate(ahead[0].iso)} has already passed. Check the date.`);
  if (/________/.test(text) && !/________/.test(had)) notes.push("There's an empty line on the page for you to fill in.");
  if (/\{\{sender\.name\}\}/.test(had) && !/\{\{sender\.name\}\}/.test(text)) { notes.push("Your name is no longer at the end of the letter."); faults.push("The closing lost {{sender.name}}. Put it back."); }
  return { markup: text, notes: [...new Set(notes)], faults: [...new Set(faults)], wrong: faults.length + stray.length };
}

const OURS = /\b(?:recipient|institution|college|addressee)(?:'s|’s)?\b.*\b(?:name|designation|department|address|city|institution|college|details)\b|\b(?:date of the letter|letter(?:'s|’s)? date|your (?:own )?(?:name|department|designation|roll))\b/i;
/** Questions about blanks letterly fills in by itself aren't worth the writer's time. */
export const worthAsking = (list: string[]) => [...new Set(list.map((m) => m.trim()).filter((m) => m && !OURS.test(m)))].slice(0, 8);
