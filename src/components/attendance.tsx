"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Award, Download, Maximize, MonitorUp, Plus, UserCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Empty } from "./empty";
import { Figure } from "./figure";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/field";
import { Select } from "./ui/select";
import { Wordmark } from "./wordmark";
import { addCame, putOnDuty, removeCame, setDoor } from "@/lib/actions/events";
import { sheet, whoCame, type Came } from "@/lib/attendance";
import { cn, dayTime, safeFile } from "@/lib/utils";
import { longDate } from "@/engine/fields";

const tried = <T,>(p: Promise<{ ok: true; data: T } | { ok: false; error: string }>) => p.catch(() => ({ ok: false as const, error: "That didn't reach the server. Check your connection and try again." }));

export function Attendance({ event, list, open, today, days }: { event: { id: string; name: string }; list: Came[]; open: boolean; today: string; days: string[] }) {
  const router = useRouter(), [busy, setBusy] = useState(""), [day, setDay] = useState(days.includes(today) ? today : days.at(-1) ?? today), [who, setWho] = useState({ name: "", roll: "", section: "" }), first = useRef<HTMLInputElement>(null);
  // New names appear by themselves while people are signing in.
  useEffect(() => { if (!open) return; const t = setInterval(() => { if (!document.hidden) router.refresh(); }, 8000); return () => clearInterval(t); }, [open, router]);
  const { people, days: held } = whoCame(list), shown = days.length > 1 ? list.filter((c) => c.day === day) : list;
  const run = async (what: string, go: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>, done?: string) => { setBusy(what); const r = await tried(go()); setBusy(""); if (!r.ok) { toast.error(r.error); return false; } if (done) toast(done); router.refresh(); return true; };
  const add = async (e: React.FormEvent) => { e.preventDefault(); if (await run("add", () => addCame({ event: event.id, day, ...who }))) { setWho({ name: "", roll: "", section: "" }); first.current?.focus(); } };
  const duty = async () => {
    setBusy("duty"); const r = await tried(putOnDuty({ event: event.id })); setBusy("");
    if (!r.ok) return void toast.error(r.error);
    const m = r.data.moved.find((x) => x.paper === "duty");
    toast(!r.data.added ? "Everybody who came is already on the on-duty list." : `${r.data.added} added to the on-duty list.${m?.done ? " Its letter is updated." : m?.note ? ` The letter ${m.note}` : ""}`);
    router.refresh();
  };
  const save = () => {
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([sheet([["S. No.", "Name", "Roll number", "Year and section", "Day", "Signed in"], ...[...list].sort((x, y) => x.day.localeCompare(y.day) || x.roll.localeCompare(y.roll, "en", { numeric: true })).map((c, i) => [String(i + 1), c.name, c.roll, c.section, longDate(c.day), dayTime(c.created_at)])])], { type: "text/csv" }));
    a.href = url; a.download = `${safeFile(event.name)} attendance.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <section className="panel !bg-field-say grid gap-4 p-5 sm:p-6" aria-labelledby="door">
        <div><h2 id="door" className="text-[26px]">{open ? "People can sign in now" : "Sign in at the door"}</h2><p className="mt-1 max-w-[70ch] font-medium">{open ? "Keep the code on the projector. It closes by itself four hours after you opened it." : "Put a code on the projector. Students scan it with their phone camera and type their name and roll number. Nobody needs an account."}</p></div>
        <div className="flex flex-wrap gap-2.5">
          {open ? <><Button asChild variant="lead"><a href={`/door/${event.id}`} target="_blank" rel="noreferrer"><MonitorUp aria-hidden />Show the code</a></Button><Button busy={busy === "door"} onClick={() => void run("door", () => setDoor({ event: event.id, open: false }), "Signing in is closed.")}>Close signing in</Button></>
            : <Button variant="lead" busy={busy === "door"} onClick={() => { const w = window.open("", "_blank"); void run("door", () => setDoor({ event: event.id, open: true })).then((ok) => { if (!w) return; if (ok) w.location.href = `/door/${event.id}`; else w.close(); }); }}><MonitorUp aria-hidden />Open signing in</Button>}
        </div>
        <p className="text-sm">The code changes every ten seconds, so a photo of it soon stops working. Someone inside could still send it to a friend straight away, so look over the list before you give certificates.</p>
      </section>

      <section aria-labelledby="came"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="came" className="tape">{people.length} came</h2>{list.length > 0 && <div className="flex flex-wrap gap-2.5"><Button asChild variant="solid"><Link href={`/events/${event.id}/certificates`}><Award aria-hidden />Certificates</Link></Button><Button busy={busy === "duty"} onClick={() => void duty()}>{busy !== "duty" && <UserCheck aria-hidden />}Put on the duty list</Button><Button onClick={save}><Download aria-hidden />Excel list</Button></div>}</div>
        <form onSubmit={add} className="panel mb-4 grid items-end gap-4 p-5 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
          {days.length > 1 && <Field label="Day" className="sm:col-span-2 lg:col-span-4 lg:max-w-xs">{(p) => <Select {...p} value={day} onChange={setDay} options={days.map((d) => ({ value: d, label: longDate(d) }))} />}</Field>}
          <Field label="Name">{(p) => <Input {...p} ref={first} required maxLength={120} value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} />}</Field>
          <Field label="Roll number">{(p) => <Input {...p} required maxLength={40} value={who.roll} onChange={(e) => setWho({ ...who, roll: e.target.value })} />}</Field>
          <Field label="Year and section" optional>{(p) => <Input {...p} maxLength={60} value={who.section} onChange={(e) => setWho({ ...who, section: e.target.value })} />}</Field>
          <Button type="submit" busy={busy === "add"} className="justify-self-start">{busy !== "add" && <Plus aria-hidden />}Add by hand</Button>
        </form>
        {shown.length ? <ul className="panel max-h-[40rem] divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="People who came">{shown.map((c) => (
          <li key={c.id} className="flex items-center gap-4 px-5 py-3"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{c.name}</p><p className="truncate text-sm text-mute">{[c.roll, c.section].filter(Boolean).join(", ")}</p></div><p className="tnum text-sm text-mute max-sm:hidden">{dayTime(c.created_at)}</p>
            <Button size="icon" variant="ghost" aria-label={`Take ${c.name} off the list`} disabled={busy === c.id} onClick={() => void run(c.id, () => removeCame({ id: c.id })).then((ok) => { if (ok) toast(`${c.name} is off the list.`, { action: { label: "Undo", onClick: () => void run("add", () => addCame({ event: event.id, day: c.day, name: c.name, roll: c.roll, section: c.section })) } }); })}><X aria-hidden /></Button></li>))}</ul>
          : <div className="panel"><Empty title={days.length > 1 && list.length ? "Nobody on this day" : "Nobody yet"}>They appear here as they sign in.</Empty></div>}
        {held > 1 && <p className="mt-3 text-sm text-mute">{people.filter((p) => p.days === held).length} of them came on all {held} days.</p>}
      </section>
    </div>
  );
}

/** The code for the projector. It asks for a new one every few seconds, and covers an old one rather than let people scan it in vain. */
export function DoorScreen({ id, name, club }: { id: string; name: string; club: string }) {
  const [now, setNow] = useState<{ open: boolean; count: number; svg: string } | null>(null), [lost, setLost] = useState(false);
  useEffect(() => {
    let last = 0, live = true;
    const ask = async () => {
      try { const r = await fetch(`/api/events/${id}/door`, { cache: "no-store", signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(); const d = await r.json(); if (live) { last = Date.now(); setNow(d); setLost(false); } }
      catch { if (live && Date.now() - last > 20_000) setLost(true); }
    };
    void ask();
    const t = setInterval(() => void ask(), 5000);
    // A dark screen helps nobody.
    let lock: WakeLockSentinel | undefined;
    const wake = () => { if (!document.hidden) navigator.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    wake(); document.addEventListener("visibilitychange", wake);
    return () => { live = false; clearInterval(t); document.removeEventListener("visibilitychange", wake); void lock?.release(); };
  }, [id]);
  return (
    <main className="whole grid min-h-dvh grid-rows-[auto_1fr_auto] gap-4 bg-ground p-5 sm:p-8">
      <div className="flex items-center justify-between gap-4"><Wordmark /><Button onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); }}><Maximize aria-hidden />Full screen</Button></div>
      <div className="grid content-center justify-items-center gap-6 text-center">
        <div><h1 className="text-[clamp(34px,5vw,76px)] [overflow-wrap:anywhere]">{name}</h1>{club && <p className="mt-1 text-xl font-semibold text-mute">{club}</p>}</div>
        <div className="panel grid aspect-square w-[min(54dvh,82vw)] place-items-center !bg-white p-[3%] text-[#1b1830]">
          {lost ? <p role="alert" className="max-w-[20ch] text-2xl font-bold">No connection, so the code has run out. It comes back by itself.</p>
            : !now ? <p className="text-xl font-semibold">Getting the code</p>
            : now.open ? <div role="img" aria-label="Code to scan with a phone" className="size-full [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: now.svg }} />
            : <p className="max-w-[18ch] text-2xl font-bold">Signing in is closed</p>}
        </div>
        {now?.open && !lost && <p className="text-[clamp(20px,2.4vw,34px)] font-bold">Scan with your phone camera to sign in</p>}
      </div>
      <div className="relative"><span key={now?.count} aria-hidden className={cn("toy absolute bottom-0 right-2 w-[min(9rem,12vw)] max-sm:hidden", now?.count && "catch")}><Figure who="club" wave={!!now?.count} /></span><p className="tnum text-center text-xl font-semibold">{now ? `${now.count} signed in today` : " "}</p></div>
    </main>
  );
}
