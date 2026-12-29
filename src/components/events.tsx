"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Award, CalendarDays, Check, ScanLine, TriangleAlert, ChevronRight, FilePlus2, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Checks, Kept, leave, LeftOver, useAsk, Working } from "./ai";
import { Attach, Attached, pack, useFiles } from "./files";
import { StatusTag } from "./status";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, Textarea } from "./ui/field";
import { Select } from "./ui/select";
import { VoiceButton } from "./voice";
import { Written } from "./written";
import { Toggle } from "./ui/bits";
import { addEvent, deleteEvent, makePaper, placeTaken, saveEvent, setNoReport, setOnCalendar, type Moved } from "@/lib/actions/events";
import type { Clash } from "@/lib/calendar";
import { hours, when, lastDay, LIMITS, money, PAPER_NAMES, PAPERS, readStudents, total, writeStudents, type EventPaper, type Facts } from "@/lib/event";
import { ago } from "@/lib/utils";
import { watch } from "@/lib/watch";
import type { Status } from "@/lib/words";

const GONE = "That didn't reach the server. Check your connection and try again.";
const tried = <T,>(p: Promise<{ ok: true; data: T } | { ok: false; error: string }>) => p.catch(() => ({ ok: false as const, error: GONE }));

/** Say it once, and the event and its papers are written from it. */
export function EventAsk() {
  const router = useRouter(), id = useId(), [about, setAbout] = useState(""), [leaving, setLeaving] = useState(false);
  const { busy, run, written, setWritten } = useAsk(), files = useFiles(), on = !!busy || leaving, short = files.reading || (about.trim().length < 8 && !files.list.length);
  const go = () => { if (!short && !on) void run("event", async () => watch("event", await pack({ description: about }, files.list), setWritten), (d) => { setLeaving(true); leave(d.id, d); toast("Your event and its first papers are ready. Check the facts, then open each one."); router.push(`/events/${d.id}`); }); };
  return (
    <form {...files.zone} className={`panel !bg-field-say p-5 sm:p-6 ${files.over ? "outline-4 outline-offset-4 outline-ready" : ""}`} onSubmit={(e) => { e.preventDefault(); go(); }}>
      <label htmlFor={id} className="flex items-center gap-2 font-loud text-[26px] tracking-[0.025em]"><Sparkles aria-hidden className="size-5" />Tell it about the event</label>
      <p id={`${id}-how`} className="mt-1 font-medium">What, when, where, who and what it costs. A poster, a budget sheet or a list of students can say it for you.</p>
      <Textarea id={id} aria-describedby={`${id}-how`} value={about} readOnly={on} onChange={(e) => setAbout(e.target.value)} rows={4} maxLength={4000} className="mt-3 text-base" placeholder="A one-day web workshop on 12 January in Seminar Hall 2, 10 to 4, for 60 second years. Snacks 3,000 and certificates 1,200." onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }} />
      <Attached files={files} disabled={on} className="mt-3" /><Written text={written} className="mt-3" />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="order-last min-w-0 max-w-[84ch] basis-full">{on ? <Working on>Taking down the facts and writing the papers. This can take half a minute.</Working> : <Kept className="text-[13px] leading-snug" />}</div>
        <div className="ml-auto flex flex-wrap gap-2.5"><VoiceButton size="md" disabled={on} onText={(t) => setAbout((w) => (w.trim() ? `${w.trim()} ${t}` : t).slice(0, 4000))} /><Attach files={files} disabled={on} size="md" /><Button type="submit" variant="lead" busy={on} disabled={short}>{!on && <Sparkles aria-hidden />}Start the event</Button></div>
      </div>
    </form>
  );
}

const NONE: Facts = { name: "", starts_on: null, ends_on: null, start_time: "", end_time: "", venue: "", people: null, participants: "", speaker: "", speaker_post: "", purpose: "", about: "", needs: "", budget: [], students: [], club_id: null, attended: null, spent: null };
export function NewEvent({ club, lead }: { club: string | null; lead: boolean }) {
  const [open, setOpen] = useState(false);
  return <><Button variant={lead ? "lead" : "plain"} onClick={() => setOpen(true)}><Plus aria-hidden />New event</Button><Dialog open={open} onOpenChange={setOpen} title="New event" description="Only the name is needed now. The rest can come later.">{open && <Quick club={club} />}</Dialog></>;
}
function Quick({ club }: { club: string | null }) {
  const router = useRouter(), [name, setName] = useState(""), [day, setDay] = useState(""), [venue, setVenue] = useState(""), [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const r = await tried(addEvent({ ...NONE, name, starts_on: day || null, venue, club_id: club }));
    if (r.ok) router.push(`/events/${r.data}`); else { toast.error(r.error); setBusy(false); }
  };
  return (
    <form onSubmit={go} className="grid gap-4 pb-2">
      <Field label="Name of the event">{(p) => <Input {...p} value={name} required maxLength={160} onChange={(e) => setName(e.target.value)} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Date" optional>{(p) => <Input {...p} type="date" value={day} onChange={(e) => setDay(e.target.value)} />}</Field><Field label="Venue" optional>{(p) => <Input {...p} value={venue} maxLength={200} onChange={(e) => setVenue(e.target.value)} />}</Field></div>
      <Button type="submit" variant="solid" className="justify-self-end" busy={busy} disabled={!name.trim()}>Start the event</Button>
    </form>
  );
}

export type PaperRow = { id: string; paper: EventPaper; title: string; status: Status; updated_at: string };
const WHY: Record<EventPaper, string> = { letter: "Asks for permission, with the date, the venue and what you need.", duty: "Everyone who needs on-duty attendance, in a table.", budget: "Every cost with its amount, and the total worked out.", report: "For after the event, in the college's report format." };
/** The papers of one event: what there is, and what can be made. */
function Papers({ event, list, unsaved, over }: { event: string; list: PaperRow[]; unsaved: () => Promise<boolean>; over: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState<EventPaper | null>(null);
  const open = async (paper: EventPaper) => {
    setBusy(paper);
    const there = list.find((d) => d.paper === paper);
    if (!(await unsaved())) return setBusy(null);
    if (there) return router.push(`/documents/${there.id}`);
    const r = await tried(makePaper({ event, paper }));
    if (r.ok) router.push(`/documents/${r.data}`); else { toast.error(r.error); setBusy(null); }
  };
  return (
    <ul className="panel divide-y divide-line overflow-hidden">{PAPERS.map((p) => {
      const d = list.find((x) => x.paper === p);
      return (
        <li key={p} className="grid gap-3 px-5 py-4">
          <div><h3 className="font-sans text-base font-bold tracking-normal">{PAPER_NAMES[p]}</h3>{d ? <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-sm text-mute"><StatusTag status={d.status} className="text-ink" />Changed {ago(d.updated_at)}</p> : <p className="mt-0.5 text-sm text-mute">{WHY[p]}</p>}</div>
          <Button size="sm" className="justify-self-start" variant={!d && p === "report" && over ? "solid" : "plain"} busy={busy === p} disabled={!!busy} onClick={() => void open(p)} aria-label={`${d ? "Open" : "Write it:"} the ${PAPER_NAMES[p].toLowerCase()}`}>{!d && <FilePlus2 aria-hidden />}{d ? "Open" : "Write it"}</Button>
        </li>
      );
    })}</ul>
  );
}

type Row = { item: string; qty: string; each: string };
const rows = (f: Facts): Row[] => f.budget.map((b) => ({ item: b.item, qty: String(b.qty), each: String(b.each) }));
const num = (s: string) => Number(s.replace(/,/g, "")) || 0;
const worked = (list: Row[]) => list.filter((r) => r.item.trim() || r.each.trim()).map((r) => ({ item: r.item.trim(), qty: r.qty.trim() ? num(r.qty) : 1, each: num(r.each) }));

/** The facts of an event. Saving them brings every draft made from them into step. */
export function EventForm({ id, start, papers, clubs, today, noReport, given, venues, came, shared }: { given: number | null; /** Places other events use. */ venues: string[]; /** The headcount, when an attendance list says it. */ came: number | null; /** Whether others see it on the calendar. Null for someone who joined by themselves. */ shared: boolean | null; id: string; start: Facts; papers: PaperRow[]; clubs: { id: string; name: string }[]; today: string; noReport: boolean }) {
  const router = useRouter(), [f, setF] = useState(start), [costs, setCosts] = useState(() => rows(start)), [names, setNames] = useState(() => writeStudents(start.students));
  const [busy, setBusy] = useState(false), [moved, setMoved] = useState<Moved[] | null>(null), [going, setGoing] = useState(false), [asked, setAsked] = useState(false);
  const last = useRef<HTMLDivElement>(null), places = useId();
  const { starts_on, ends_on, start_time, end_time, venue } = f, [taken, setTaken] = useState<Clash[]>([]);
  // Looks a moment after the last key whether the place is free.
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => { const r = starts_on && venue.trim() && (!ends_on || ends_on >= starts_on) ? await tried(placeTaken({ id, starts_on, ends_on, start_time, end_time, venue })) : null; if (live) setTaken(r?.ok ? r.data : []); }, 500);
    return () => { live = false; clearTimeout(t); };
  }, [id, starts_on, ends_on, start_time, end_time, venue]);
  const read = (): Facts => ({ ...f, budget: worked(costs), students: readStudents(names) }), now = read();
  const [saved, setSaved] = useState(() => JSON.stringify(now)), dirty = JSON.stringify(now) !== saved;
  useEffect(() => { if (!dirty) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", stay); return () => removeEventListener("beforeunload", stay); }, [dirty]);
  const set = <K extends keyof Facts>(k: K, v: Facts[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = async () => {
    setBusy(true);
    const next = read(), r = await tried(saveEvent({ id, event: next }));
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return false; }
    setSaved(JSON.stringify(next)); setMoved(r.data.length ? r.data : null);
    const n = r.data.filter((m) => m.done).length;
    toast(n ? `Saved, and ${n === 1 ? "one paper" : `${n} papers`} updated.` : "Saved");
    router.refresh();
    return true;
  };
  const text = (k: "name" | "venue" | "participants" | "speaker" | "speaker_post" | "purpose", label: string, max: number, hint?: string) => <Field label={label} hint={hint}>{(p) => <Input {...p} value={f[k]} required={k === "name"} maxLength={max} onChange={(e) => set(k, e.target.value)} />}</Field>;
  const end = lastDay(f), over = !!end && end < today, count = now.students.length;
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <form id="facts" className="grid grid-cols-[minmax(0,1fr)] gap-6" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <LeftOver id={id} />
          <section className="panel grid gap-4 p-6">
            <div><h2 className="text-[25px]">The facts</h2><p className="mt-1 text-sm text-mute">Only the name is needed. Fill in the rest as you find out.</p></div>
            {text("name", "Name of the event", 160)}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First day">{(p) => <Input {...p} type="date" value={f.starts_on ?? ""} onChange={(e) => setF((x) => ({ ...x, starts_on: e.target.value || null, ends_on: e.target.value ? x.ends_on : null }))} />}</Field>
              <Field label="Last day" hint={f.starts_on ? undefined : "Only for more than one day."}>{(p) => <Input {...p} type="date" disabled={!f.starts_on} min={f.starts_on ?? undefined} value={f.ends_on ?? ""} onChange={(e) => set("ends_on", e.target.value || null)} />}</Field>
              <Field label="Starts at">{(p) => <Input {...p} type="time" value={f.start_time} onChange={(e) => set("start_time", e.target.value)} />}</Field>
              <Field label="Ends at">{(p) => <Input {...p} type="time" value={f.end_time} onChange={(e) => set("end_time", e.target.value)} />}</Field>
              <Field label="Venue">{(p) => <Input {...p} value={f.venue} maxLength={200} list={places} onChange={(e) => set("venue", e.target.value)} />}</Field><datalist id={places}>{venues.map((v) => <option key={v} value={v} />)}</datalist>
              <Field label="People expected">{(p) => <Input {...p} type="number" inputMode="numeric" min={1} max={100000} value={f.people ?? ""} onChange={(e) => set("people", e.target.value ? Math.round(Number(e.target.value)) : null)} />}</Field>
              {text("participants", "Who it is for", 300)}
              {clubs.length > 0 && <Field label="Club holding it">{(p) => <Select {...p} value={f.club_id ?? ""} none="No club" onChange={(v) => set("club_id", v || null)} options={clubs.map((c) => ({ value: c.id, label: c.name }))} />}</Field>}
              {text("speaker", "Speaker or guest", 200)}{text("speaker_post", "Their designation", 300)}
            </div>
            <div role="status" className="empty:hidden">{taken.length > 0 && <div className="flex gap-2.5 rounded-control border-2 border-ink bg-field-lead p-3 text-sm"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /><div><p className="font-bold">{taken.some((c) => c.sure) ? "This place is already taken then" : "This place may be taken then"}</p><ul>{taken.map(({ event: x }) => <li key={x.id} className="[overflow-wrap:anywhere]">{[x.name, when(x), hours(x) || "no time given", x.venue, x.club, x.mine ? "yours" : `by ${x.written_by}`].filter(Boolean).join(", ")}</li>)}</ul><p className="mt-1">You can still save. Letterly doesn&rsquo;t book halls, so settle it with them or the office.</p></div></div>}</div>
            {text("purpose", "Why it is held", 400, "Finishes “It was organised”, such as: to introduce students to web development.")}
            <Field label="What will happen" hint="Goes into the permission letter as you write it here.">{(p) => <Textarea {...p} rows={4} maxLength={6000} value={f.about} onChange={(e) => set("about", e.target.value)} />}</Field>
            <Field label="What you need from the college" hint="One to a line, starting with a dash.">{(p) => <Textarea {...p} rows={3} maxLength={4000} value={f.needs} placeholder={"- Seminar hall from 9 AM\n- Projector and two microphones"} onChange={(e) => set("needs", e.target.value)} />}</Field>
          </section>
          <section className="panel p-6" aria-labelledby="costs">
            <h2 id="costs" className="text-[25px]">Budget</h2>
            {costs.length > 0 && <div aria-hidden className="mt-4 grid grid-cols-[minmax(0,1fr)_4.5rem_7rem_7.5rem_2.5rem] gap-2 text-sm font-bold max-sm:hidden"><span>Item</span><span>Quantity</span><span>Each, Rs.</span><span className="text-right">Amount</span></div>}
            {costs.length > 0 && <ul className="mt-4 sm:mt-1.5 grid gap-4 sm:gap-2.5">{costs.map((c, i) => {
              const put = (v: Partial<Row>) => setCosts((l) => l.map((x, j) => (j === i ? { ...x, ...v } : x))), what = c.item || `row ${i + 1}`;
              return (
                <li key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_4.5rem_7rem_7.5rem_2.5rem]">
                  <Input aria-label={`Item, row ${i + 1}`} placeholder="Item" value={c.item} maxLength={200} onChange={(e) => put({ item: e.target.value })} className="max-sm:col-span-3" />
                  <Input aria-label={`How many, ${what}`} placeholder="Qty" inputMode="decimal" value={c.qty} onChange={(e) => put({ qty: e.target.value.replace(/[^\d.,]/g, "") })} />
                  <Input aria-label={`Cost of each in rupees, ${what}`} placeholder="Each, Rs." inputMode="decimal" value={c.each} onChange={(e) => put({ each: e.target.value.replace(/[^\d.,]/g, "") })} />
                  <span className="tnum text-right text-[15px] font-semibold max-sm:hidden">{money(total(worked([{ ...c, item: c.item || "x" }])))}</span>
                  <Button size="icon" variant="ghost" aria-label={`Take away ${what}`} onClick={() => setCosts((l) => l.filter((_, j) => j !== i))}><X aria-hidden /></Button>
                </li>
              );
            })}</ul>}
            <div ref={last} className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <Button size="sm" disabled={costs.length >= LIMITS.costs} onClick={() => { setCosts((l) => [...l, { item: "", qty: "1", each: "" }]); requestAnimationFrame(() => last.current?.previousElementSibling?.querySelector<HTMLInputElement>("li:last-child input")?.focus()); }}><Plus aria-hidden />Add a cost</Button>
              {costs.length > 0 && <p className="font-bold">Total <span className="tnum">{money(total(now.budget))}</span></p>}
            </div>
          </section>
          <section className="panel p-6">
            <h2 className="mb-3 text-[25px]">Students on duty</h2>
            <Field label="One student to a line" hint={names.trim() ? `Letterly reads ${count} ${count === 1 ? "student" : "students"} here${count >= LIMITS.students ? ", which is as many as a list holds" : ""}.` : "Name, roll number, year and section. You can paste the rows from Excel."}>{(p) => <Textarea {...p} rows={6} value={names} onChange={(e) => setNames(e.target.value)} placeholder="Asha Rao, 22XX1A0501, III CSE A" />}</Field>
          </section>
          <section className="panel grid gap-4 p-6">
            <div><h2 className="text-[25px]">Afterwards</h2><p className="mt-1 text-sm text-mute">For the club&rsquo;s yearly record. Its head and the college office see these there, with the event&rsquo;s name, date, venue, speaker, expected headcount and budget total.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              {came !== null ? <div className="grid content-start gap-1.5"><p className="text-sm font-bold">People who came</p><p className="tnum py-1.5 text-lg font-bold">{came}</p><p className="text-[13px] text-mute">Counted from the attendance list.</p></div> : <Field label="People who came">{(p) => <Input {...p} type="number" inputMode="numeric" min={0} max={100000} step={1} value={f.attended ?? ""} onChange={(e) => set("attended", e.target.value ? Math.round(Number(e.target.value)) : null)} />}</Field>}
              <Field label="Spent in all, Rs." hint={now.budget.length ? `The budget was ${money(total(now.budget))}.` : undefined}>{(p) => <Input {...p} type="number" inputMode="decimal" min={0} max={1e9} step="0.01" value={f.spent ?? ""} onChange={(e) => set("spent", e.target.value ? Math.round(Number(e.target.value) * 100) / 100 : null)} />}</Field>
            </div>
          </section>
        </form>
        <aside className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:sticky lg:top-6" aria-label="Papers">
          <div className="grid gap-3"><h2 className="tape justify-self-start">Its papers</h2>
            {moved && <MovedList list={moved} />}
            <Papers event={id} list={papers} unsaved={async () => !dirty || save()} over={over} /></div>
          {given !== null && <div className="panel grid gap-3 px-5 py-4"><div><h3 className="font-sans text-base font-bold tracking-normal">Attendance</h3><p className="mt-0.5 text-sm text-mute">{came !== null ? `${came} came.` : "Students scan a code at the door and sign in on their phones."}</p></div><Button size="sm" className="justify-self-start" onClick={async () => { if (!dirty || (await save())) router.push(`/events/${id}/attendance`); }}><ScanLine aria-hidden />{came !== null ? "Open attendance" : "Take attendance"}</Button></div>}
          {given !== null && <div className="panel grid gap-3 px-5 py-4"><div><h3 className="font-sans text-base font-bold tracking-normal">Certificates</h3><p className="mt-0.5 text-sm text-mute">{given ? `${given} made.` : "One for everybody who came, from a list of names."}</p></div><Button size="sm" className="justify-self-start" onClick={async () => { if (!dirty || (await save())) router.push(`/events/${id}/certificates`); }}><Award aria-hidden />{given ? "Open certificates" : "Make certificates"}</Button></div>}
          {shared !== null && <div className="panel px-5 py-4"><Toggle label="On the shared calendar" checked={shared} onChange={(on) => void tried(setOnCalendar({ id, on })).then((r) => (r.ok ? toast(on ? "Others can see it on the calendar." : "Only you see it on the calendar.") : toast.error(r.error)))} /><p className="mt-1 text-sm text-mute">Everyone the college added sees its name, date, time, venue and club, and your name.</p></div>}
          <div className="flex flex-wrap gap-2.5">
            {!papers.some((p) => p.paper === "report") && (over || noReport) && <Button size="sm" variant="ghost" onClick={() => void tried(setNoReport({ id, off: !noReport })).then((r) => (r.ok ? toast(noReport ? "Letterly will remind you about the report." : "No reminder for this one.") : toast.error(r.error)))}>{noReport ? "Remind me about the report" : "No report needed"}</Button>}
            <Button size="sm" variant="ghost" onClick={() => setAsked(true)}>Delete this event</Button>
          </div>
        </aside>
      </div>
      <div className={`sticky bottom-4 z-20 mt-6 flex items-center justify-between gap-4 rounded-[18px] border-[2.5px] border-ink bg-surface px-4 py-3 shadow-press max-lg:bottom-28 ${dirty || busy ? "" : "hidden"}`}><p role="status" className="text-sm font-semibold">{dirty ? "Not saved yet. Your drafts follow when you save." : ""}</p><Button type="submit" form="facts" variant="lead" busy={busy} disabled={!f.name.trim()}>Save</Button></div>
      <Dialog open={asked} onOpenChange={setAsked} title="Delete this event?" description="Its facts, budget and student list go for good. Its attendance list goes too. The papers already written stay in your documents. Certificates already given keep checking out, but you can no longer print them or take them back." footer={<><Button variant="ghost" onClick={() => setAsked(false)}>Keep it</Button><Button variant="danger" busy={going} onClick={async () => { setGoing(true); const r = await tried(deleteEvent({ id })); if (r.ok) { toast("Event deleted"); router.push("/events"); } else { toast.error(r.error); setGoing(false); } }}>Delete</Button></>} />
    </>
  );
}
const MovedList = ({ list }: { list: Moved[] }) => {
  const good = list.filter((m) => m.done), more = list.filter((m) => m.note);
  return <>{good.length > 0 && <p role="status" className="flex gap-2 rounded-control border-2 border-ink bg-field-say p-3 text-sm font-semibold"><Check aria-hidden className="mt-0.5 size-4 shrink-0" />Updated: {good.map((m) => PAPER_NAMES[m.paper].toLowerCase()).join(", ")}.</p>}{more.length > 0 && <Checks notes={more.map((m) => `The ${PAPER_NAMES[m.paper].toLowerCase()} ${m.note}`)} />}</>;
};

/** Asks for the report of an event that is over, a few days after it. */
export function ReportsDue({ list }: { list: { id: string; name: string; ago: number; started: boolean }[] }) {
  const router = useRouter(), [busy, setBusy] = useState(""), [gone, setGone] = useState<string[]>([]);
  const left = list.filter((e) => !gone.includes(e.id));
  if (!left.length) return null;
  const go = async (id: string) => { setBusy(id); const r = await tried(makePaper({ event: id, paper: "report" })); if (r.ok) router.push(`/documents/${r.data}`); else { toast.error(r.error); setBusy(""); } };
  const no = async (id: string) => {
    setGone((g) => [...g, id]);
    const back = () => setGone((g) => g.filter((x) => x !== id)), r = await tried(setNoReport({ id, off: true }));
    if (!r.ok) { back(); return void toast.error(r.error); }
    toast("No report for that one.", { action: { label: "Undo", onClick: () => void tried(setNoReport({ id, off: false })).then((x) => (x.ok ? back() : toast.error(x.error))) } });
  };
  return (
    <section className="mb-11"><h2 className="tape mb-4">Reports to write</h2>
      <ul className="panel divide-y divide-line overflow-hidden">{left.slice(0, 4).map((e) => (
        <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
          <div className="min-w-0 flex-1 basis-56"><Link href={`/events/${e.id}`} className="font-semibold underline-offset-4 [overflow-wrap:anywhere] hover:underline">{e.name}</Link><p className="text-sm text-mute">Ended {e.ago} days ago. {e.started ? "Its report is started." : "Its report already knows the date, the venue and who it was for."}</p></div>
          <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => void no(e.id)} aria-label={`Not needed: the report for ${e.name}`}>Not needed</Button><Button size="sm" variant="solid" busy={busy === e.id} disabled={!!busy} onClick={() => void go(e.id)} aria-label={`${e.started ? "Finish it:" : "Write"} the report for ${e.name}`}>{e.started ? "Finish it" : "Write the report"}</Button></div>
        </li>
      ))}</ul>
    </section>
  );
}
export const EventRowLink = ({ e }: { e: { id: string; name: string; under: string; papers: string } }) => (
  <li className="relative flex items-center gap-4 px-5 py-4 hover:bg-sand-soft"><CalendarDays aria-hidden className="size-5 shrink-0" /><div className="min-w-0 flex-1"><Link href={`/events/${e.id}`} className="block truncate font-semibold after:absolute after:inset-0">{e.name}</Link><p className="truncate text-sm text-mute">{e.under}</p></div><p className="text-sm font-semibold text-mute max-sm:hidden">{e.papers}</p><ChevronRight aria-hidden className="size-4.5 shrink-0 text-mute" /></li>
);
