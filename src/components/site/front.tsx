"use client";
import Link from "next/link";
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Thumb } from "../doc/page-view";
import { Backers } from "../backers";
import { Door } from "./door";
import { Flight } from "../flight";
import { MadeFor } from "./made-for";
import { Doodle } from "../doodle";
import { Lively } from "../lively";
import { Person } from "../person";
import { Squiggle } from "../squiggle";
import { StatusTag } from "../status";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { parseMarkup } from "@/engine/markup";
import type { Context, DocumentData, Layout, TemplateField } from "@/engine/types";
import type { Maker } from "@/lib/maker";
import { calm, clamp, clock, smooth, spring } from "@/lib/spring";
import { cn } from "@/lib/utils";

const FIELDS: TemplateField[] = [{ key: "event", label: "What are you planning?", type: "text", required: true }, { key: "venue", label: "Where?", type: "text", required: true }, { key: "on", label: "Which day?", type: "date", required: true }];
const LETTER = parseMarkup(`**Date:** {{date}}

**To
{{recipient.designation}}**
{{institution.name}}
{{institution.address}}
{{institution.city}}

**Subject: Request for permission to conduct {{event}}**

**Respected Sir,**

We request your permission to conduct **{{event}}** in **{{venue}}** on **{{on}}**. The event is open to students of every branch, and will be run by our student coordinators with a faculty member present throughout.

We assure you that the space will be used responsibly, and that discipline will be maintained from start to finish. We will submit a report with photographs within a week of the event.

We shall be grateful for your kind approval and support.

**Thanking you.**

[signatures:left]`, FIELDS);
// A drawn scribble, not anyone's signature.
const SCRIBBLE = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 50" width="300" height="100"><path d="M8 38C20 8 26 6 28 40c4-18 12-20 14-4 6-14 12-14 14 0 6-26 14-26 12-2 8-14 16-14 18-2 12-8 26-10 54-6" fill="none" stroke="#1b2a6b" stroke-width="2.200" stroke-linecap="round"/></svg>`)}`;

const STEPS = [
  { title: "It starts on your letterhead.", text: "The official banner, the border and the footer, set once and used on every page." },
  { title: "The right logos find their place.", text: "Pick a club, and its logo sits beside the department's, the same size every time." },
  { title: "It knows who it's going to.", text: "Choose a person from the directory. Their post and address write themselves." },
  { title: "You answer. It writes.", text: "A few short questions become a proper letter. Change any word you like." },
  { title: "Signed, and ready to print.", text: "Send it for approval here, or print it and have it signed by hand." },
];

type Values = { event: string; venue: string; on: string };
type Write = (values: Values, signed: boolean) => DocumentData;
const BIG = "text-[clamp(2.8rem,6vw,5rem)] leading-[1]";

export function Front({ college, context, layout, date, shelf, maker, open }: { college: string; context: Context; layout: Layout; date: string; shelf: { name: string; data: DocumentData }[]; maker: Maker | null; open: boolean }) {
  const soon = new Date(Date.parse(date) + 14 * 864e5).toISOString().slice(0, 10);
  const first = useMemo(() => ({ event: "Code Sprint", venue: "Seminar Hall 2", on: soon }), [soon]);
  const write = useMemo<Write>(() => (values, signed) => ({
    title: "", content: LETTER, fields: FIELDS, values, layout, date, ref: null, files: {},
    context: { ...context, recipient: { name: "", designation: "The Principal", department: null }, signatories: [{ person_id: "x", name: "", line: "Head of Department" }] }, signed: signed ? { x: { image: SCRIBBLE, on: "" } } : undefined,
  }), [context, layout, date]);
  const done = useMemo(() => write(first, true), [write, first]);
  return (
    <main className="[&_section]:mx-auto [&_section]:max-w-[1180px] [&_section]:px-5 sm:[&_section]:px-8">
      <Lively className="relative overflow-hidden">
        <section className="relative grid gap-x-6 pt-10 sm:pt-14 lg:min-h-[min(46rem,calc(100dvh-4rem))] lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] lg:items-center lg:pt-6">
          <div className="relative z-10 lg:pb-14">
            <h1 className="max-w-[11ch] text-[clamp(4rem,10.4vw,8.25rem)] leading-[0.92]">{["Every", "document.", "Effortlessly."].map((w, i) => <span key={w}><span className="word" style={{ animationDelay: `${i * 85}ms` }}>{w}</span> </span>)}</h1>
            <Squiggle className="mt-5 w-32 text-trouble sm:w-44" />
            <p className="mt-6 max-w-[38ch] text-[clamp(1.125rem,1.7vw,1.375rem)] font-medium leading-snug text-mute">Letters, permissions and event reports{college && ` for ${college}`}, on the official letterhead and ready to sign.</p>
            <Door variant="lead" size="lg" className="mt-7" open={open} />
          </div>
          <Sheet data={done} />
        </section>
        <Doodle of="plane" depth={34} late={420} className="left-[47%] top-[5%] w-19 max-lg:hidden" />
        <Doodle of="star" depth={14} late={560} className="right-[3%] top-[9%] w-13 max-lg:top-[46%] sm:w-15" />
        <Doodle of="pen" depth={26} late={500} className="right-[2%] top-[44%] w-18 max-lg:hidden" />
        <Doodle of="spark" depth={10} late={620} className="left-[53%] top-[52%] w-9 max-lg:left-[6%] max-lg:top-[60%]" />
        <Doodle of="clip" depth={20} late={680} className="bottom-[9%] left-[49%] w-14 max-lg:hidden" />
      </Lively>
      <MadeFor of={maker} />
      <TryIt write={write} first={first} />
      <Assemble data={done} />
      <Handover />
      <Throw />
      <Shelf shelf={shelf} />
      <Lively className="halftone relative overflow-hidden border-t-[3px] border-ink bg-field-sand">
        <section className="flex flex-wrap items-end justify-between gap-x-10 pt-20 sm:pt-24">
          <div className="pb-16 sm:pb-24"><h2 className={cn("shout max-w-[12ch]", BIG)}>What do you need to write?</h2><Door variant="lead" size="lg" className="mt-9" open={open} /><Backers of={maker} className="mt-9 flex h-24 gap-5 px-5 py-3 shadow-card sm:h-28" /></div>
          <div className="flex items-end gap-5"><Person who="club" wave says="See you inside!" className="-mb-1 w-28 sm:w-36" /><Person who="student" holding says="Mine took a minute." className="-mb-1 w-28 sm:w-36" /></div>
        </section>
        <Doodle of="plane" depth={30} className="left-[52%] top-[14%] w-20 max-sm:hidden" /><Doodle of="spark" depth={18} late={90} className="right-[7%] top-[9%] w-16 sm:w-20" /><Doodle of="tick" depth={12} late={160} className="left-[46%] top-[56%] w-12 max-lg:hidden" />
      </Lively>
    </main>
  );
}

const PEOPLE = [{ who: "club", says: "Event next week!" }, { who: "student", says: "I wrote this one.", holding: true }, { who: "hod", says: "Reads well." }, { who: "principal", says: "Approved!", wave: true }] as const;
const INKS = ["#c2185b", "#1f57c3", "#1b7a43"];

/** The letter in the room. It leans to the pointer, and wherever you press it, it gets stamped. */
const Sheet = memo(function Sheet({ data }: { data: DocumentData }) {
  const [stamps, setStamps] = useState<{ id: number; x: number; y: number; r: number }[]>([{ id: 0, x: 66, y: 71, r: -13 }]);
  const count = useRef(0), page = useRef<HTMLDivElement>(null), hit = useRef<(x: number, y: number) => void>(() => {});
  useEffect(() => {
    if (calm()) return;
    const x = spring(0, 0.42, 0.34), y = spring(0, 0.42, 0.34), z = spring(0, 0.36, 0.45);
    const c = clock([x, y, z], () => { page.current!.style.transform = `translateZ(${z.x.toFixed(1)}px) rotateX(${x.x.toFixed(2)}deg) rotateY(${y.x.toFixed(2)}deg)`; });
    // The far side of the sheet comes up when the near side is struck.
    hit.current = (px, py) => { x.v += (0.5 - py) * 300; y.v += (px - 0.5) * 300; z.v -= 620; c.wake(); };
    return () => c.stop();
  }, []);
  const press = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // A key has no place, so it goes somewhere near the middle.
    const n = ++count.current, by = e.detail > 0, x = by ? clamp((e.clientX - r.left) / r.width, 0.14, 0.86) : 0.3 + ((n * 37) % 40) / 100, y = by ? clamp((e.clientY - r.top) / r.height, 0.06, 0.94) : 0.3 + ((n * 53) % 50) / 100;
    setStamps((s) => [...s.slice(-6), { id: n, x: x * 100, y: y * 100, r: ((n * 47) % 38) - 21 }]);
    setTimeout(() => hit.current(x, y), 170);
  };
  return (
    <div className="scene relative mx-auto mt-14 w-[min(21rem,74vw)] pb-24 lg:mt-0 lg:w-[min(23rem,calc((100dvh-13rem)/1.42))]">
      <svg aria-hidden data-depth="8" viewBox="-110 -110 220 220" className="absolute left-1/2 top-[44%] -ml-[78%] -mt-[78%] w-[156%]"><path d={BURST} className="fill-field-sand stroke-ink" strokeWidth="2" strokeLinejoin="round" /></svg>
      <div className="solid pointer-events-none" data-tilt="13"><div className="sway relative">
        <div aria-hidden className="absolute inset-0 border-2 border-ink bg-trouble" style={{ transform: "translateZ(-70px) rotate(8deg)" }} />
        <div aria-hidden className="absolute inset-0 border-2 border-ink bg-ready" style={{ transform: "translateZ(-34px) rotate(-6deg)" }} />
        <div ref={page} className="solid relative">
          <Thumb data={data} className="outline-2 outline-ink" />
          {stamps.map((s) => <span key={s.id} aria-hidden className="pointer-events-none absolute" style={{ left: `${s.x}%`, top: `${s.y}%`, transform: `translate(-50%,-50%) translateZ(1px) rotate(${s.r}deg)`, color: INKS[s.id % INKS.length] }}><b className={cn("block rounded-lg border-4 border-current px-2.5 pb-0.5 pt-1 font-loud text-[clamp(1.35rem,2.3vw,1.9rem)] font-normal leading-none tracking-wide", s.id > 0 && "stamped")}>APPROVED</b></span>)}
          <button type="button" onClick={press} aria-label="Stamp the letter" className="pointer-events-auto absolute inset-0 cursor-pointer touch-manipulation" style={{ transform: "translateZ(2px)" }} />
        </div>
      </div></div>
      <p className="tape absolute -left-3 -top-7 z-10 text-[19px] text-night lg:-left-24 lg:top-[64%]" data-depth="-10">Press it to stamp it</p>
      <div className="absolute inset-x-0 -bottom-1 z-10 -mx-[14%] flex items-end justify-between">{PEOPLE.map((p, i) => <Person key={p.who} {...p} late={260 + i * 80} className="w-[23%]" />)}</div>
    </div>
  );
});
const BURST = `${Array.from({ length: 36 }, (_, i) => { const a = (i * Math.PI) / 18, r = i % 2 ? 78 : i % 4 ? 104 : 94; return `${i ? "L" : "M"}${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`; }).join("")}Z`;

/** Only this part draws again while you type, and the typing never waits for the page. */
function TryIt({ write, first }: { write: Write; first: Values }) {
  const [v, setV] = useState(first);
  const later = useDeferredValue(v);
  const live = useMemo(() => write(later, false), [write, later]);
  return (
    <div className="overflow-hidden border-y-[3px] border-ink bg-field-lead">
      <section className="grid grid-cols-[minmax(0,1fr)] items-start gap-9 pt-10 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-16 lg:pt-20">
        <div className="panel grid gap-4 p-6 lg:sticky lg:top-28">
          <h2 className="text-[34px]">Try it. Type here.</h2>
          <Field label={FIELDS[0].label}>{(p) => <Input {...p} value={v.event} maxLength={60} onChange={(e) => setV({ ...v, event: e.target.value })} />}</Field>
          <Field label={FIELDS[1].label}>{(p) => <Input {...p} value={v.venue} maxLength={60} onChange={(e) => setV({ ...v, venue: e.target.value })} />}</Field>
          <Field label={FIELDS[2].label}>{(p) => <Input {...p} type="date" value={v.on} onChange={(e) => setV({ ...v, on: e.target.value })} />}</Field>
        </div>
        <div className="-mb-[22%] pr-2.5 lg:-mb-[16%]"><Thumb data={live} className="!overflow-visible shadow-page outline-2 outline-ink [&>.doc-page]:!overflow-visible" /></div>
      </section>
    </div>
  );
}

const LAYERS = ["", "bg-sand", "bg-ready", "bg-trouble", "bg-lead"];
/** One page in layers, which come down onto each other as you scroll. The scroll position decides, so it runs backwards too. */
const Assemble = memo(function Assemble({ data }: { data: DocumentData }) {
  const track = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const el = track.current!, room = stage.current!, still = calm();
    const layers = [...room.children] as HTMLElement[];
    // A mouse wheel moves in jumps. The spring turns them into one movement.
    const at = spring(0, 0.32);
    const draw = () => {
      const p = at.x * STEPS.length;
      setNow(clamp(Math.floor(p), 0, STEPS.length - 1));
      const lean = still ? 0 : 1 - smooth((p - 3.9) / 0.9);
      room.style.transform = `translateY(${(lean * 17).toFixed(2)}%) scale(${(1 - lean * 0.27).toFixed(3)}) rotateX(${(lean * 54).toFixed(2)}deg) rotateZ(${(lean * -36).toFixed(2)}deg)`;
      layers.forEach((l, i) => {
        if (!i) return;
        const up = 1 - smooth((p - i + 0.3) / 0.75);
        l.style.transform = `translateZ(${(still ? 0 : up * (50 + i * 58) + i * 0.4).toFixed(1)}px)`;
        l.style.opacity = still ? String(1 - up) : "1";
        (l.firstElementChild as HTMLElement).style.opacity = (up * 0.8).toFixed(3);
      });
    };
    const c = clock([at], draw);
    let top = 0, long = 1;
    const measure = () => { const r = el.getBoundingClientRect(); top = r.top + scrollY; long = r.height - innerHeight; go(); };
    const go = () => { const to = clamp((scrollY - top) / long); if (to === at.to) return; at.to = to; if (still) { at.x = to; draw(); } else c.wake(); };
    const ro = new ResizeObserver(measure); ro.observe(document.body);
    measure(); draw();
    addEventListener("scroll", go, { passive: true });
    return () => { c.stop(); ro.disconnect(); removeEventListener("scroll", go); };
  }, []);
  return (
    <div ref={track} style={{ height: `${STEPS.length * 62 + 100}vh` }}>
      <div className="sticky top-16 h-[calc(100dvh-4rem)] overflow-hidden">
        <section className="grid h-full content-center items-center gap-6 max-lg:grid-rows-[auto_minmax(0,1fr)] max-lg:content-start max-lg:pt-8 lg:grid-cols-2 lg:gap-16">
          <ol className="relative z-10 grid">{STEPS.map((s, i) => (
            <li key={s.title} aria-current={i === now ? "step" : undefined} className={cn("col-start-1 row-start-1 transition-[opacity,transform] duration-500 ease-out-quick", i === now ? "opacity-100" : i < now ? "-translate-y-6 opacity-0 duration-200" : "translate-y-6 opacity-0 duration-200")}>
              <h2 className="max-w-[13ch] text-[clamp(2.6rem,6vw,5rem)] leading-[1]">{s.title}</h2><p className="mt-4 max-w-[38ch] text-[clamp(1.0625rem,1.5vw,1.25rem)] font-medium leading-snug text-mute">{s.text}</p>
            </li>
          ))}</ol>
          <div aria-hidden className="mx-auto w-full max-w-[min(27rem,calc((100dvh-9rem)/1.414))] pr-2 [perspective:1700px] max-lg:max-w-[min(20rem,calc((100dvh-25rem)/1.2))]"><div ref={stage} className="solid relative">{LAYERS.map((tint, i) => (
            <div key={i} data-part={i} className={cn("layer", i ? "absolute inset-0" : "shadow-page")}>{i > 0 && <span className={cn("absolute inset-0 border-2 border-ink", tint)} />}<Thumb data={data} className={i ? "!bg-transparent" : "outline-2 outline-ink"} /></div>
          ))}</div></div>
        </section>
      </div>
    </div>
  );
});

function useSeen<T extends Element>(amount: number) {
  const ref = useRef<T>(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, { threshold: amount });
    o.observe(ref.current!);
    return () => o.disconnect();
  }, [amount]);
  return [ref, seen] as const;
}

const LINE = [{ who: "student", role: "You write it", status: "submitted", says: "Off it goes!" }, { who: "hod", role: "Your HOD reads it", status: "under_review", says: "Looks right." }, { who: "principal", role: "The Principal signs it off", status: "approved", says: "Approved!" }] as const;
const BITS = Array.from({ length: 18 }, (_, i) => ({ "--x": `${Math.round(Math.cos(i * 0.7 + 0.2) * (70 + (i % 4) * 34))}px`, "--y": `${Math.round(-Math.abs(Math.sin(i * 1.3)) * 150 + 34)}px`, "--r": `${i * 97}deg`, background: ["#FFD23F", "#27A8FF", "#FF6FB1", "#FF9330"][i % 4] }) as React.CSSProperties);

/** The sheet is thrown along the line when you reach it, and again when you ask. */
const Handover = memo(function Handover() {
  const [box, seen] = useSeen<HTMLDivElement>(0.6);
  const [turn, setTurn] = useState(0);
  return (
    <section className="py-24 sm:py-32">
      <h2 className={cn("max-w-[16ch]", BIG)}>No more chasing people for signatures.</h2>
      <p className="mt-5 max-w-[46ch] text-[clamp(1.0625rem,1.5vw,1.25rem)] font-medium leading-snug text-mute">Each reviewer gets it in turn, says yes or says what to change, and you can always see who has it.</p>
      <div ref={box} className="relative mt-24 grid grid-cols-3 border-b-[3px] border-ink">
        {LINE.map((p, i) => <div key={p.who} className="grid justify-items-center"><span key={turn} className={seen ? "catch" : undefined} style={{ animationDelay: `${[150, 1250, 2550][i]}ms` }}><Person who={p.who} says={p.says} className="w-[min(8.5rem,24vw)]" /></span></div>)}
        <div key={turn} aria-hidden className={cn("pointer-events-none absolute bottom-[12%] left-0 w-1/3", seen && "trip")}><div className="mx-auto w-[min(3.4rem,10vw)] translate-x-[110%]"><div className={cn("relative", seen && "trip-hop")}>
          <svg viewBox="0 0 48 60" stroke="#1b1830" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"><path d="M5 5h38v50H5z" fill="#1b1830" transform="translate(3 3)" /><path d="M5 5h38v50H5z" fill="#fff" /><path d="M13 16h22M13 25h22M13 34h12" /></svg>
          {seen && <><b className="verdict absolute -left-11 sm:-left-4 top-1/3 rounded-md border-[3px] border-current bg-white px-1.5 pt-0.5 font-loud text-lg font-normal leading-none text-[#c2185b]">APPROVED</b>{BITS.map((b, i) => <i key={i} className="bit absolute left-1/2 top-1/2 h-3 w-2 rounded-[2px] border border-night" style={b} />)}</>}
        </div></div></div>
      </div>
      <div className="mt-5 grid grid-cols-3 text-center">{LINE.map((p) => <div key={p.who} className="grid justify-items-center gap-1 px-1"><b className="text-balance leading-snug sm:text-lg">{p.role}</b><StatusTag status={p.status} className="text-mute max-sm:text-xs" /></div>)}</div>
      <div className="mt-9 text-center"><Button onClick={() => setTurn((t) => t + 1)}>Send it again</Button></div>
    </section>
  );
});

const Throw = memo(function Throw() {
  return (
    <div className="toy overflow-hidden border-y-[3px] border-ink bg-field-ready">
      <section className="py-20 sm:py-24"><h2 className={cn("shout max-w-[15ch]", BIG)}>Or send it by air.</h2><Flight className="mt-10" /></section>
    </div>
  );
});

const Shelf = memo(function Shelf({ shelf }: { shelf: { name: string; data: DocumentData }[] }) {
  const [box, seen] = useSeen<HTMLUListElement>(0.08);
  return (
    <section className="pb-24 pt-20 sm:pb-36 sm:pt-28">
      <h2 className={cn("max-w-[17ch]", BIG)}>The letters you write most are already here.</h2>
      <ul ref={box} data-seen={seen} className="deal mt-12 grid grid-cols-2 gap-x-5 gap-y-9 sm:gap-x-8 lg:grid-cols-4">{shelf.map((t, i) => (
        <li key={t.name} style={{ "--n": i % 4, "--tint": TINTS[i % TINTS.length] } as React.CSSProperties}><Link href="/documents/new" prefetch={false} className="lift block"><span className="grid aspect-[1/1.18] place-items-center rounded-[22px] border-[2.5px] border-ink bg-(--tint) p-[11%] shadow-card [perspective:700px]"><span className="lifts block w-full"><Thumb data={t.data} className="outline-2 outline-ink" /></span></span><b className="mt-4 block">{t.name}</b></Link></li>
      ))}</ul>
    </section>
  );
});
const TINTS = ["#ffd23f", "#a8dbff", "#ffb8d9", "#ffb877", "#ffffff"];
