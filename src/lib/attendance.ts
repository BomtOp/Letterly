import type { Student } from "./event";

export type Came = { id: string; day: string; name: string; roll: string; section: string; created_at: string };
/** Roll numbers are compared, and kept, in capitals and without spaces. */
export const tidyRoll = (s: string) => s.toUpperCase().replace(/\s+/g, "");
export const ROLL_LIKE = /^(?=.*\d)[A-Z0-9][A-Z0-9/.-]{2,39}$/;
export const tidyName = (s: string) => s.replace(/[\p{C}|{}<>]+/gu, " ").replace(/\s+/g, " ").trim();
/** Each person once, with how many of the days they came. */
export function whoCame(list: Came[]): { days: number; people: (Student & { days: number })[] } {
  const by = new Map<string, Student & { on: Set<string> }>();
  for (const c of [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const k = tidyRoll(c.roll), p = by.get(k);
    if (p) { p.on.add(c.day); p.section ||= c.section; } else by.set(k, { name: c.name, roll: c.roll, section: c.section, on: new Set([c.day]) });
  }
  return { days: new Set(list.map((c) => c.day)).size, people: [...by.values()].map(({ on, ...p }) => ({ ...p, days: on.size })) };
}
/** Adds people to the on-duty list who aren't on it, going by roll number. */
export function joinDuty(now: Student[], came: Student[]): Student[] {
  const has = new Set(now.map((s) => tidyRoll(s.roll)).filter(Boolean));
  return [...now, ...came.filter((c) => !has.has(tidyRoll(c.roll))).map(({ name, roll, section }) => ({ name, roll, section }))];
}
/** For Excel. A cell that starts like a formula is kept as words. */
export const sheet = (rows: string[][]) => "\uFEFF" + rows.map((r) => r.map((c) => `"${(/^[=+\-@\t\r]/.test(c) ? `'${c}` : c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
