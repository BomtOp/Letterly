"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useInView, useMotionValueEvent, useScroll } from "motion/react";
import { Thumb } from "../doc/page-view";
import { Figure } from "../figure";
import { StatusTag } from "../status";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { parseMarkup } from "@/engine/markup";
import type { Context, DocumentData, Layout, TemplateField } from "@/engine/types";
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

export function Front({ college, context, layout, date, shelf, door }: { college: string; context: Context; layout: Layout; date: string; shelf: { name: string; data: DocumentData }[]; door: { href: string; label: string } }) {
  const soon = new Date(Date.parse(date) + 14 * 864e5).toISOString().slice(0, 10);
  const [v, setV] = useState({ event: "Code Sprint", venue: "Seminar Hall 2", on: soon });
  const letter = useMemo(() => (values: typeof v, signed: boolean): DocumentData => ({
    title: "", content: LETTER, fields: FIELDS, values, layout, date, ref: null, files: {},
    context: { ...context, recipient: { name: "", designation: "The Principal", department: null }, signatories: [{ person_id: "x", name: "", line: "Head of Department" }] }, signed: signed ? { x: { image: SCRIBBLE, on: "" } } : undefined,
  }), [context, layout, date]);
  const live = useMemo(() => letter(v, false), [letter, v]);
  return (
    <main className="[&_section]:mx-auto [&_section]:max-w-[1180px] [&_section]:px-5 sm:[&_section]:px-8">
      <section className="pt-16 sm:pt-24">
        <h1 className="max-w-[12ch] text-[clamp(3rem,8.4vw,6.75rem)] font-extrabold leading-[0.96] tracking-[-0.045em]">Every document. Effortlessly.</h1>
        <div className="mt-7 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
          <p className="max-w-[40ch] text-[clamp(1.125rem,1.7vw,1.375rem)] leading-snug text-mute">Letters, permissions and event reports{college && ` for ${college}`}, on the official letterhead and ready to sign.</p>
          <Button asChild variant="lead" size="lg"><Link href={door.href}>{door.label}</Link></Button>
        </div>
      </section>

      <div className="dots mt-14 overflow-hidden border-y border-line bg-sunk sm:mt-20">
        <section className="grid grid-cols-[minmax(0,1fr)] items-start gap-9 pt-10 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-16 lg:pt-20">
          <div className="grid gap-4 rounded-sheet border border-line bg-surface p-6 lg:sticky lg:top-28">
            <h2 className="text-2xl">Try it. Type here.</h2>
            <Field label={FIELDS[0].label}>{(p) => <Input {...p} value={v.event} maxLength={60} onChange={(e) => setV({ ...v, event: e.target.value })} />}</Field>
            <Field label={FIELDS[1].label}>{(p) => <Input {...p} value={v.venue} maxLength={60} onChange={(e) => setV({ ...v, venue: e.target.value })} />}</Field>
            <Field label={FIELDS[2].label}>{(p) => <Input {...p} type="date" value={v.on} onChange={(e) => setV({ ...v, on: e.target.value })} />}</Field>
          </div>
          <div className="-mb-[22%] pr-2.5 lg:-mb-[16%]"><Thumb data={live} className="!overflow-visible shadow-page outline-2 outline-ink [&>.doc-page]:!overflow-visible" /></div>
        </section>
      </div>

      <Assemble data={useMemo(() => letter({ event: "Code Sprint", venue: "Seminar Hall 2", on: soon }, true), [letter, soon])} />
      <Handover />

      <section className="pb-24 pt-8 sm:pb-36">
        <h2 className="max-w-[17ch] text-[clamp(2.25rem,5vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.04em]">The letters you write most are already here.</h2>
        <ul className="mt-12 grid grid-cols-2 gap-x-5 gap-y-9 sm:gap-x-8 lg:grid-cols-4">{shelf.map((t) => (
          <li key={t.name}><div className="grid aspect-[1/1.18] place-items-center rounded-[18px] bg-ground p-[11%]"><Thumb data={t.data} className="outline-1 outline-ink/20" /></div><p className="mt-3 font-semibold">{t.name}</p></li>
        ))}</ul>
      </section>

      <div className="border-t border-line bg-sand-soft"><section className="flex flex-wrap items-center justify-between gap-10 py-20 sm:py-28">
        <div><h2 className="max-w-[14ch] text-[clamp(2.25rem,5vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.04em]">What do you need to write?</h2><Button asChild variant="lead" size="lg" className="mt-9"><Link href={door.href}>{door.label}</Link></Button></div>
        <div aria-hidden className="flex items-end gap-5"><Figure who="club" className="w-22 sm:w-28" /><Figure who="student" holding className="w-26 sm:w-34" /></div>
      </section></div>
    </main>
  );
}

/** One page put together as you scroll. The scroll position decides what is on it, so it runs backwards too. */
function Assemble({ data }: { data: DocumentData }) {
  const track = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (y) => setStep(Math.min(STEPS.length - 1, Math.max(0, Math.floor(y * STEPS.length)))));
  return (
    <div ref={track} style={{ height: `${STEPS.length * 85 + 60}vh` }}>
      <div className="sticky top-16 h-[calc(100dvh-4rem)] overflow-hidden">
        <section className="grid h-full content-center items-center gap-6 max-lg:grid-rows-[auto_minmax(0,1fr)] max-lg:content-start max-lg:pt-8 lg:grid-cols-2 lg:gap-16">
          <ol className="grid">{STEPS.map((s, i) => (
            <li key={s.title} aria-current={i === step ? "step" : undefined} className={cn("col-start-1 row-start-1 transition-[opacity,translate] duration-500 ease-out-quick", i === step ? "opacity-100" : i < step ? "-translate-y-5 opacity-0 duration-200" : "translate-y-5 opacity-0 duration-200")}>
              <h2 className="max-w-[13ch] text-[clamp(2.1rem,5vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.04em]">{s.title}</h2><p className="mt-4 max-w-[38ch] text-[clamp(1.0625rem,1.5vw,1.25rem)] leading-snug text-mute">{s.text}</p>
            </li>
          ))}</ol>
          <div aria-hidden className="assemble mx-auto w-full max-w-[min(27rem,calc((100dvh-9rem)/1.414))] pr-2 max-lg:max-w-[21rem]" data-step={step}><Thumb data={data} className="shadow-page outline-2 outline-ink" /></div>
        </section>
      </div>
    </div>
  );
}

/** The sheet goes along the line once, when you reach it. */
function Handover() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, amount: 0.6 });
  const people = [{ who: "student", role: "You write it", status: "submitted" }, { who: "hod", role: "Your HOD reads it", status: "under_review" }, { who: "principal", role: "The Principal signs it off", status: "approved" }] as const;
  return (
    <section className="py-24 sm:py-36">
      <h2 className="max-w-[16ch] text-[clamp(2.25rem,5vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.04em]">No more chasing people for signatures.</h2>
      <p className="mt-5 max-w-[46ch] text-[clamp(1.0625rem,1.5vw,1.25rem)] leading-snug text-mute">Each reviewer gets it in turn, says yes or says what to change, and you can always see who has it.</p>
      <div ref={box} data-seen={seen} className="handover relative mt-16 grid grid-cols-3 border-b-2 border-ink">
        {people.map((p) => <div key={p.who} className="grid justify-items-center"><Figure who={p.who} className="w-[min(8.5rem,24vw)]" /></div>)}
        <div aria-hidden className="handover-sheet absolute bottom-[12%] left-0 w-1/3"><svg viewBox="0 0 48 60" className="mx-auto w-[min(3.4rem,10vw)] translate-x-[110%]" stroke="#1b1830" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"><path d="M5 5h38v50H5z" fill="#1b1830" transform="translate(3 3)" /><path d="M5 5h38v50H5z" fill="#fff" /><path d="M13 16h22M13 25h22M13 34h12" /></svg></div>
      </div>
      <div className="mt-5 grid grid-cols-3 text-center">{people.map((p) => <div key={p.who} className="grid justify-items-center gap-1 px-1"><b className="text-balance leading-snug sm:text-lg">{p.role}</b><StatusTag status={p.status} className="text-mute max-sm:text-xs" /></div>)}</div>
    </section>
  );
}
