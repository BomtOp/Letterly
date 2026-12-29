"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fieldKeys } from "@/engine/markup";
import { cleanContent } from "@/engine/clean";
import { mergeLayout } from "@/engine/layout";
import type { TemplateField, Values } from "@/engine/types";
import { action, check, Problem } from "@/lib/action";
import { ask } from "@/lib/ai";
import type { Json } from "@/lib/database.types";
import { searchText, type DocumentRow } from "@/lib/documents";
import { answers, differs, follow, LIMITS, PAPER_NAMES, PAPERS, type EventPaper, type Facts } from "@/lib/event";
import { attendanceOf, facts } from "@/lib/events";
import { checkPage, worthAsking } from "@/lib/facts";
import { reader } from "@/lib/live";
import { titled } from "@/lib/pick";
import { calendar, enclosed, reading, said, sent, papers, wrap } from "@/lib/requests";
import { writer } from "@/lib/remember";
import type { Profile } from "@/lib/session";
import { adminDb, db } from "@/lib/supabase/server";
import { joinDuty, ROLL_LIKE, tidyName, tidyRoll, whoCame } from "@/lib/attendance";
import { clashes, type OnCalendar } from "@/lib/calendar";
import { OPEN_FOR } from "@/lib/door";
import { mayCertify } from "@/lib/words";
import { today } from "@/lib/utils";

const id = z.uuid("That event can't be found.");
const line = (max: number) => z.string().trim().max(max, `Keep that under ${max} characters.`);
const day = z.iso.date("Choose a date.").nullable(), time = z.string().regex(/^(([01]\d|2[0-3]):[0-5]\d)?$/, "Choose a time.");
const event = z.object({
  name: line(160).min(1, "Give the event a name."), starts_on: day, ends_on: day, start_time: time, end_time: time, venue: line(200), people: z.number().int().min(1).max(100000).nullable(),
  participants: line(300), speaker: line(200), speaker_post: line(300), purpose: line(400), about: line(6000), needs: line(4000), club_id: z.uuid().nullable(),
  attended: z.number().int().min(0).max(100000).nullable(), spent: z.number().min(0).max(1e9).nullable(),
  budget: z.array(z.object({ item: line(200).min(1, "Name each cost, or take its row away."), qty: z.number().min(0).max(1e6), each: z.number().min(0).max(1e8) })).max(LIMITS.costs, `A budget holds ${LIMITS.costs} rows.`),
  students: z.array(z.object({ name: line(120).min(1), roll: line(40), section: line(60) })).max(LIMITS.students, `The list holds ${LIMITS.students} students.`),
}).refine((e) => !e.ends_on || (e.starts_on && e.ends_on >= e.starts_on), "The last day comes before the first.");

const fresh = () => revalidatePath("/", "layout");
const title = (paper: EventPaper, name: string) => `${name}: ${PAPER_NAMES[paper].toLowerCase()}`.slice(0, 200);
const own = async (event: string, me: Profile) => {
  const { data } = await (await db()).from("events").select("*").eq("id", event).eq("owner_id", me.id).maybeSingle();
  if (!data) throw new Problem("That event can't be found.");
  return data;
};
const papersOf = async (event: string) => (await (await db()).from("documents").select("*").eq("event_id", event).order("created_at")).data ?? [];

/** Starts one of an event's papers with everything the event already knows. Asked for twice, it gives back the one there is. */
async function write(paper: EventPaper, event: string, f: Facts, me: Profile): Promise<string> {
  const s = await db(), [{ data: t }, there] = await Promise.all([s.from("templates").select("*").eq("paper", paper).eq("archived", false).maybeSingle(), papersOf(event)]);
  const has = there.find((d) => d.paper === paper);
  if (has) return has.id;
  if (!t) throw new Problem("That paper's template has been put away. Bring it back under Templates first.");
  const { data: heads } = await s.from("letterheads").select("id, layout").or(t.letterhead_id ? `id.eq.${t.letterhead_id}` : "is_default.eq.true"), to = there.find((d) => d.paper !== "report" && (d.recipient_id || d.recipient_to));
  const { data, error } = await s.from("documents").insert({
    template_id: t.id, event_id: event, paper, title: title(paper, f.name), content: t.content, plain_text: "", field_values: answers(paper, f), layout: mergeLayout(heads?.[0]?.layout, t.layout) as unknown as Json, letterhead_id: heads?.[0]?.id ?? null,
    doc_date: today(), department_id: t.department_id ?? me.department_id, club_id: f.club_id, ...(t.needs_recipient && to ? { recipient_id: to.recipient_id, recipient_to: to.recipient_to } : {}),
  } as never).select("*").single();
  if (error?.code === "23505") { const now = (await papersOf(event)).find((d) => d.paper === paper); if (now) return now.id; }
  check(error, "The paper couldn't be started. Try again.");
  const row = data as unknown as DocumentRow;
  await s.from("documents").update({ plain_text: searchText(row) }).eq("id", row.id);
  return row.id;
}

const make = action(z.object({ event: id, paper: z.enum(PAPERS) }), async (p, me) => { const d = await write(p.paper, p.event, facts(await own(p.event, me)), me); fresh(); return d; });
/** Opens an event's paper, making it first if it isn't there yet. */
export async function makePaper(i: Parameters<typeof make>[0]) { return make(i); }

const start = action(event, async (p, me) => {
  const { data, error } = await (await db()).from("events").insert(p as never).select("id").single();
  check(error, "The event couldn't be saved. Try again.");
  await write("letter", data!.id, p, me);
  fresh();
  return data!.id;
});
export async function addEvent(i: Parameters<typeof start>[0]) { return start(i); }

/** What saving an event did to one of its papers. */
export type Moved = { id: string; paper: EventPaper; done: boolean; /** Why it, or part of it, stayed as it was. */ note?: string };
async function keep(p: { id: string; event: Facts }, me: Profile): Promise<Moved[]> {
  const s = await db(), was = facts(await own(p.id, me)), now: Facts = p.event;
  // While there is an attendance list, the headcount is its count.
  if ((await s.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", p.id)).count) now.attended = was.attended;
  const { data, error } = await s.from("events").update(now as never).eq("id", p.id).select("id");
  check(error);
  if (!data?.length) throw new Problem("That event can't be found.");
  const moved: Moved[] = [];
  for (const d of await papersOf(p.id)) {
    const paper = d.paper as EventPaper, club = was.club_id !== now.club_id;
    if (!differs(paper, was, now) && !club) continue;
    if (d.status !== "draft" && d.status !== "rejected") { moved.push({ id: d.id, paper, done: false, note: ["submitted", "under_review"].includes(d.status) ? "has been sent for approval, so it still says what it said. Take it back to change it." : "is already approved, so it still says what it said. Write a new one if this matters." }); continue; }
    const fields = d.fields as unknown as TemplateField[], label = (k: string) => fields.find((f) => f.key === k)?.label.toLowerCase() ?? k, on = new Set(fieldKeys(cleanContent(d.content)));
    const { values, changed, kept } = follow(paper, was, now, d.field_values as Values), typed = changed.filter((k) => !on.has(k) && fields.some((f) => f.key === k));
    const { data: row, error: bad } = await s.from("documents").update({ field_values: values, ...(d.title === title(paper, was.name) ? { title: title(paper, now.name) } : {}), ...(club && d.club_id === was.club_id ? { club_id: now.club_id } : {}) }).eq("id", d.id).select("*").maybeSingle();
    if (bad || !row) { moved.push({ id: d.id, paper, done: false, note: "couldn't be updated. Open it and check it." }); continue; }
    await s.from("documents").update({ plain_text: searchText(row) }).eq("id", d.id);
    const list = (k: string[]) => k.map(label).join(", ");
    moved.push({ id: d.id, paper, done: changed.length > typed.length || club, note: [kept.length ? `keeps your own wording for: ${list(kept)}.` : "", typed.length ? `has this written on the page itself, so change it there: ${list(typed)}.` : ""].filter(Boolean).join(" It also ") || undefined });
  }
  fresh();
  return moved;
}
const save = action(z.object({ id, event }), keep);
/** Saves an event and brings every draft made from it into step. */
export async function saveEvent(i: Parameters<typeof save>[0]) { return save(i); }

const drop = action(z.object({ id }), async (p, me) => { await own(p.id, me); check((await (await db()).from("events").delete().eq("id", p.id)).error); fresh(); });
/** Its papers stay, among the documents. */
export async function deleteEvent(i: { id: string }) { return drop(i); }
const skip = action(z.object({ id, off: z.boolean() }), async (p, me) => { await own(p.id, me); check((await (await db()).from("events").update({ no_report: p.off }).eq("id", p.id)).error); fresh(); });
export async function setNoReport(i: { id: string; off: boolean }) { return skip(i); }

const show = action(z.object({ id, on: z.boolean() }), async (p, me) => { await own(p.id, me); check((await (await db()).from("events").update({ on_calendar: p.on }).eq("id", p.id)).error); fresh(); });
export async function setOnCalendar(i: { id: string; on: boolean }) { return show(i); }

const taken = action(z.object({ id, starts_on: z.iso.date(), ends_on: day, start_time: time, end_time: time, venue: line(200) }), async (p) => {
  const { data, error } = await (await db()).rpc("calendar_between", { p_from: p.starts_on, p_to: p.ends_on ?? p.starts_on });
  check(error);
  return clashes(p, (data ?? []) as OnCalendar[], p.id).slice(0, 5);
});
/** Other events in the same place at the same time. */
export async function placeTaken(i: Parameters<typeof taken>[0]) { return taken(i); }

/* ---- who came ---- */
const runs = async (event: string, me: Profile) => { const e = await own(event, me); if (!mayCertify(me, e.club_id)) throw new Problem("Attendance is taken by faculty, or by the head of the club holding the event."); return e; };
const door = action(z.object({ event: id, open: z.boolean() }), async (p, me) => {
  await runs(p.event, me);
  const until = new Date(Date.now() + (p.open ? OPEN_FOR : 0)).toISOString();
  check((await adminDb().from("event_doors").upsert({ event_id: p.event, open_until: until })).error);
  fresh();
});
/** Lets people sign in with the code on the screen, for the next few hours or until it is closed. */
export async function setDoor(i: Parameters<typeof door>[0]) { return door(i); }
const came = action(z.object({ event: id, day: z.iso.date(), name: line(120).transform(tidyName).pipe(z.string().min(1, "Write their name.")), roll: line(60).transform(tidyRoll).pipe(z.string().regex(ROLL_LIKE, "Check the roll number.")), section: line(60).transform(tidyName) }), async (p, me) => {
  await runs(p.event, me);
  const { event, ...who } = p, { error } = await (await db()).from("attendance").insert({ event_id: event, ...who });
  if (error?.code === "23505") throw new Problem(`${p.roll} is already on the list for that day.`);
  check(error);
  fresh();
});
export async function addCame(i: Parameters<typeof came>[0]) { return came(i); }
const left = action(z.object({ id }), async (p) => {
  const { data, error } = await (await db()).from("attendance").delete().eq("id", p.id).select("id");
  check(error); if (!data?.length) throw new Problem("They're no longer on the list.");
  fresh();
});
export async function removeCame(i: { id: string }) { return left(i); }
const duty = action(z.object({ event: id }), async (p, me) => {
  const e = await own(p.event, me), was = facts(e), students = joinDuty(was.students, whoCame(await attendanceOf(p.event)).people), added = students.length - was.students.length;
  if (students.length > LIMITS.students) throw new Problem(`That would make ${students.length} students, and an on-duty list holds ${LIMITS.students}. Download the attendance and attach it to the letter instead.`);
  if (!added) return { added, moved: [] };
  const moved = await keep({ id: p.event, event: { ...was, students } }, me);
  return { added, moved };
});
/** Puts everybody who came on the event's on-duty list, and into its letter if that is still a draft. */
export async function putOnDuty(i: { event: string }) { return duty(i); }

const shape = z.object({
  name: z.string(), starts_on: z.string(), ends_on: z.string(), start_time: z.string(), end_time: z.string(), venue: z.string(), people: z.string(), participants: z.string(), speaker: z.string(), speaker_post: z.string(), purpose: z.string(), about: z.string(), needs: z.string(), club: z.string(),
  budget: z.array(z.object({ item: z.string(), qty: z.string(), each: z.string() })), students: z.array(z.object({ name: z.string(), roll: z.string(), section: z.string() })), missing: z.array(z.string()),
});
const TASK = `Take down the facts of an event from what the writer says and from their files. Letterly writes the permission letter, the on-duty list, the budget and the report from them. Leave anything they didn't say empty.
"name" is the event's title, such as "Web Workshop". Dates are YYYY-MM-DD, with "ends_on" empty for one day. Times are HH:MM in 24 hours. "people" is digits only: how many are expected.
"participants" is who it is for, such as "Second year students". "speaker" and "speaker_post" are the main speaker or guest and their designation. "purpose" finishes the sentence "It was organised ...", such as "to introduce students to web development", only if the writer said why.
"about" is one or two short formal paragraphs for a permission letter: what will happen and who it is for, written before the event. Don't repeat the date, the time or the venue in it, nor the budget, nor any student's name. "needs" is what the college is asked to give, as "- item" lines.
"club" is the club holding it, copied from the list of clubs, or their own club when they say "our club".
"budget" has a row for each cost: "qty" and "each" are digits only. When only an amount is given, "qty" is 1 and "each" is that amount. Never a row for the total.
"students" are those who need on-duty attendance, one row each, with "roll" and "section" as given.
"missing" lists only what a permission letter can't do without and nobody said: the date, the time, the venue or what it is about, as short questions.`;
const number = (s: string) => { const n = Number(s.replace(/[^\d.]/g, "")); return s.trim() && Number.isFinite(n) ? n : null; };
const plan = action(z.instanceof(FormData), async (form, me) => {
  const { p, images } = await sent(form, z.object({ description: said, papers })), files = reading(p.papers), s = await db();
  if (p.description.length < 8 && !files.text && !images.length) throw new Problem("Say a little more about the event, or add a file.");
  const [w, { data: clubs }] = await Promise.all([writer(me, p.description, undefined, files.text), s.from("clubs").select("id, name").order("created_at")]);
  reader(w.tell);
  const got = await ask("event", shape, TASK, `${calendar()}\n\nClubs:\n${clubs?.map((c) => `- ${c.name}`).join("\n") || "None"}\n\n${w.about}\n\n${wrap(w.hide(p.description) || "Take the event from the files.")}${enclosed(files.text, images, w.hide)}`, { images, long: true });
  const text = (x: string, max: number) => w.tell(x).replace(/\{\{[^}]*\}\}/g, "").trim().slice(0, max), date = (x: string) => (/^\d{4}-\d{2}-\d{2}$/.test(x) && z.iso.date().safeParse(x).success ? x : null), hour = (x: string) => (time.safeParse(x).success ? x : "");
  const first = date(got.starts_on), last = date(got.ends_on), people = number(got.people), club = got.club.trim().toLowerCase();
  const told = `${p.description}\n${files.text}`, source = [told, w.tell(w.about)].join("\n"), read = (x: string, max: number) => checkPage(text(x, max), { source, said: told, today: today(), keys: [], pictures: images.length > 0 }), about = read(got.about, 6000), needs = read(got.needs, 4000);
  const f: Facts = {
    name: titled(text(got.name, 160)) || "New event", starts_on: first, ends_on: first && last && last > first ? last : null, start_time: hour(got.start_time), end_time: hour(got.end_time), venue: text(got.venue, 200), people: people && people >= 1 && people <= 100000 ? Math.round(people) : null,
    participants: text(got.participants, 300), speaker: text(got.speaker, 200), speaker_post: text(got.speaker_post, 300), purpose: text(got.purpose, 400), about: about.markup.trim(), needs: needs.markup.trim(), club_id: (club && clubs?.find((c) => c.name.toLowerCase() === club)?.id) || me.club_id, attended: null, spent: null,
    budget: got.budget.map((b) => ({ item: text(b.item, 200), qty: number(b.qty) ?? 1, each: number(b.each) ?? 0 })).filter((b) => b.item && !/^(grand |sub ?-?)?total\b/i.test(b.item) && b.qty <= 1e6 && b.each <= 1e8).slice(0, LIMITS.costs),
    students: got.students.map((x) => ({ name: text(x.name, 120), roll: text(x.roll, 40), section: text(x.section, 60) })).filter((x) => x.name).slice(0, LIMITS.students),
  };
  // Every figure the answer holds is looked for in what the writer gave.
  const loose = checkPage([answers("letter", f).dates, ...f.budget.map((b) => `${b.item}: ${b.each}`), f.venue, f.speaker].filter(Boolean).join("\n\n"), { source, said: told, today: today(), keys: [], pictures: images.length > 0 });
  const { data, error } = await s.from("events").insert(f as never).select("id").single();
  check(error, "The event couldn't be saved. Try again.");
  for (const paper of ["letter", ...(f.students.length ? ["duty"] : []), ...(f.budget.length ? ["budget"] : [])] as EventPaper[]) await write(paper, data!.id, f, me);
  return { id: data!.id, check: [...new Set([...about.notes, ...needs.notes, ...loose.notes])], missing: worthAsking(got.missing.map(w.tell)) };
});
export async function planEvent(f: FormData) { return plan(f); }
