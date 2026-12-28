import type { Database } from "./database.types";
import { ROLES } from "./words";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Me = Pick<Profile, "full_name" | "role" | "roll_no" | "designation" | "year_section" | "phone" | "email">;
export type Place = { department?: string; club?: string };

/** Who someone is and how to reach them. The AI never gets these: it writes the blank, and letterly puts the words in. */
const SECRET = [["full_name", "sender.name"], ["roll_no", "sender.roll_no"], ["phone", "sender.phone"], ["email", "sender.email"]] as const;
const LABEL: Record<string, string> = { "sender.name": "full name", "sender.roll_no": "roll number", "sender.phone": "phone number", "sender.email": "email address" };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Swaps the writer's own name, roll number, phone and email for blanks, before anything is sent. */
export function hide(text: string, me: Me): string {
  let out = text;
  for (const [k, blank] of SECRET) {
    const v = me[k].trim();
    if (v.length < 4) continue;
    // A phone number may be typed with spaces or dashes in other places than it was saved.
    const like = k === "phone" ? [...v.replace(/[^\d+]/g, "")].map(escape).join("[\\s-]*") : v.split(/\s+/).map(escape).join("\\s+");
    if (like) out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${like}(?![\\p{L}\\p{N}])`, "giu"), () => `{{${blank}}}`);
  }
  return out;
}
/** The other way round, for words that don't go on the page as blanks. */
export function tell(text: string, me: Me, at: Place): string {
  const all: Record<string, string> = { "sender.name": me.full_name, "sender.roll_no": me.roll_no, "sender.phone": me.phone, "sender.email": me.email, "sender.designation": me.designation, "sender.year_section": me.year_section, "sender.department": at.department ?? "" };
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (whole, k: string) => all[k] ?? whole);
}
const TITLED = /\b(?:(?:Dr|Prof|Mr|Mrs|Ms|Sri|Smt|Shri)\b\.?\s*)+(?:\p{Lu}\.|\p{Lu}[\p{L}'’]*)(?:\s*(?:\p{Lu}\.|\p{Lu}[\p{L}'’]*))*/gu;
const RUN = /(?:\p{Lu}\.|\p{Lu}[\p{L}'’]*)(?:\s+(?:\p{Lu}\.|\p{Lu}[\p{L}'’]*))+/gu;
const PLACE = /\b(?:Hall|Lab|Laboratory|Block|Room|Auditorium|Club|Department|College|University|Campus|Branch|Engineering|Science|Seminar|Computer|Student|Faculty|Principal|Director|Head)\b/;
const LONE = /(?<=[\p{L}\p{N},]\s)\p{Lu}\p{Ll}[\p{L}'’]*/gu;
/** "Priya leads the poster team": a name at the start, and what they do. */
const OPENS = /^(?!(?:The|This|That|It|He|She|Our|My|Everyone|Attendance)\b)\p{Lu}\p{Ll}+(?=\s+(?:and|is|was|leads|guides|handles|helps|coordinates|runs|heads|mentors|teaches|signs|manages|supports|advises|reviews|approves|looks)\b)/u;
const DAY = /^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$|^(?:January|February|March|April|May|June|July|August|September|October|November|December|English|Telugu|Hindi|India|Google|I)$/;
/** People somebody named: anyone with a title, and with `strict` any capitalised word that isn't a place, a day or a month. */
export const people = (text: string, strict = false): string[] => [...(text.match(TITLED) ?? []), ...(strict ? (text.match(RUN) ?? []).filter((r) => !PLACE.test(r)) : []), ...(strict ? (OPENS.exec(text) ?? []).filter((r) => !PLACE.test(r)) : []), ...(strict ? (text.replace(RUN, " ").match(LONE) ?? []).filter((r) => !PLACE.test(r) && !DAY.test(r)) : [])].map((n) => n.replace(/[.\s]+$/, "")).filter((n) => n.length > 2);

/** Other people's names, each behind a numbered blank for as long as one request lasts. */
export function vault(names: string[]) {
  const all = [...new Set(names.map((n) => n.trim()).filter((n) => n.length > 2))].sort((a, b) => b.length - a.length);
  return {
    hide: (text: string) => all.reduce((t, n, i) => t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${n.split(/\s+/).map(escape).join("\\s+")}(?![\\p{L}\\p{N}])`, "giu"), () => `{{private.${i + 1}}}`), text),
    tell: (text: string) => text.replace(/\{\{\s*private\.(\d+)\s*\}\}/g, (_, i: string) => all[Number(i) - 1] ?? ""),
  };
}
/** What the AI is told about whoever is writing. */
export function introduce(me: Me, at: Place, facts: string[]): string {
  const open = [["Role at the college", me.role === "super_admin" || me.role === "member" ? "" : ROLES[me.role]], ["Designation", me.designation], ["Year and section", me.year_section], ["Department", at.department], ["Club", at.club]].filter(([, v]) => v?.trim()).map(([l, v]) => `- ${l}: ${v}`);
  const shut = SECRET.filter(([k]) => me[k].trim()).map(([, b]) => `- ${LABEL[b]}: {{${b}}}`);
  return [...open, ...shut, ...(facts.length ? ["Remembered from before, the newest last. Where two disagree, the later one is right:", ...facts.map((f) => `- ${f}`)] : [])].join("\n").replace(/<\/?(writer|about)>/gi, "");
}
/** What would save this person typing if it were in their details. */
export function lacking(me: Me): string[] {
  const student = me.role === "student" || me.role === "club_head", staff = ["hod", "faculty", "management"].includes(me.role);
  if (student) return [!me.roll_no && "roll number", !me.year_section && "year and section"].filter((x) => x !== false);
  return !me.designation && (staff || !me.roll_no) ? [staff ? "designation" : "designation or roll number"] : [];
}

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
const COMMON = words("from with that this have will letter report request permission event college department students student club need please write about hall seminar held next last week they their there which would being");
/** The letters most like what is being asked for, and the latest few. */
export function related<T extends { text: string }>(said: string, letters: T[], most = 4, latest = 3): T[] {
  const want = [...words(said)].filter((w) => !COMMON.has(w));
  const scored = letters.map((l, i) => { const has = words(l.text); return { l, i, n: want.filter((w) => has.has(w)).length }; });
  const near = scored.filter((x) => x.n).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, most);
  return [...new Set([...near, ...scored.slice(0, latest)].map((x) => x.l))];
}

const even = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** Whether the writer really typed this. */
export const typed = (value: string, said: string) => !!even(value) && ` ${even(said)} `.includes(` ${even(value)} `);
/** A fact worth keeping rests on the writer's own words: every name and number in it was typed by them. */
export function grounded(fact: string, said: string): boolean {
  const f = fact.trim();
  if (f.length < 8 || f.length > 300 || /\d{6,}/.test(f.replace(/[\s-]/g, "")) || /\{\{/.test(f)) return false;
  const names = f.split(/\s+/).slice(1).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(/['’]s$/, "")).filter((w) => /^\p{Lu}|\d/u.test(w));
  return names.every((w) => typed(w, said));
}
/** One line saying who a letter will be from. */
export const signature = (me: Me, at: Place) => [me.full_name, me.designation, me.year_section, at.department, at.club].filter((x) => x?.trim()).join(", ");
