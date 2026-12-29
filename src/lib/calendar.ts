export type Slot = { starts_on: string | null; ends_on: string | null; start_time: string; end_time: string; venue: string };
export type OnCalendar = Slot & { id: string; mine: boolean; name: string; starts_on: string; club: string; written_by: string };

const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/(\p{L})(\d)/gu, "$1 $2").replace(/(\d)(\p{L})/gu, "$1 $2").trim().split(" ").map((w) => (/^\d+$/.test(w) ? String(Number(w)) : w)).filter((w) => w && w !== "the");
/** Whether two venues are one place. "Seminar Hall-02" is "seminar hall 2", and may be "Seminar Hall 2, Main Block". It is never "Seminar Hall 3". */
export function samePlace(a: string, b: string): "yes" | "maybe" | "no" {
  const x = words(a), y = words(b), X = new Set(x), Y = new Set(y);
  if (!x.length || !y.length) return "no";
  if (x.join(" ") === y.join(" ")) return "yes";
  const nums = (l: Set<string>) => [...l].filter((w) => /^\d/.test(w)).sort().join(" ");
  return nums(X) === nums(Y) && Math.min(X.size, Y.size) > 1 && (x.every((w) => Y.has(w)) || y.every((w) => X.has(w))) ? "maybe" : "no";
}
/** Whether two events are on at once. One with no times takes the whole day. */
export function atOnce(a: Slot, b: Slot): boolean {
  if (!a.starts_on || !b.starts_on || a.starts_on > (b.ends_on ?? b.starts_on) || b.starts_on > (a.ends_on ?? a.starts_on)) return false;
  // Something that ends before it starts runs past midnight, so it is taken to the end of the day.
  const from = (s: Slot) => s.start_time || "00:00", to = (s: Slot) => (s.end_time && s.end_time > from(s) ? s.end_time : "24:00");
  return from(a) < to(b) && from(b) < to(a);
}
export type Clash = { event: OnCalendar; sure: boolean };
export const clashes = (mine: Slot, others: OnCalendar[], self?: string): Clash[] => others.flatMap((event) => {
  const place = event.id === self || !atOnce(mine, event) ? "no" : samePlace(mine.venue, event.venue);
  return place === "no" ? [] : [{ event, sure: place === "yes" }];
});
/** Every event that shares a place and time with another. */
export const clashing = (list: OnCalendar[]) => new Set(list.filter((e) => clashes(e, list, e.id).length).map((e) => e.id));

const iso = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
export const addMonths = (month: string, n: number) => { const [y, m] = month.split("-").map(Number); return iso(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7); };
export const readMonth = (said: string | undefined, today: string) => (said && /^20\d\d-(0[1-9]|1[0-2])$/.test(said) ? said : today.slice(0, 7));
/** The weeks of a month, Monday first, with the days either side that fill them. */
export function weeks(month: string): string[][] {
  const first = `${month}-01`, back = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7, next = `${addMonths(month, 1)}-01`, out: string[][] = [];
  for (let day = addDays(first, -back); day < next; day = addDays(day, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(day, i)));
  return out;
}
export const onDay = <T extends Slot>(list: T[], day: string) => list.filter((e) => e.starts_on && e.starts_on <= day && (e.ends_on ?? e.starts_on) >= day);
