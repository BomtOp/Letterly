"use client";
import { cheer } from "@/lib/burst";
import type { whoCame } from "@/lib/attendance";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AlignCenter, AlignLeft, AlignRight, Award, Bold, Check, Download, FileSpreadsheet, ImageUp, Italic, Plus, Printer, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { loadFont, MM, urlOf } from "./doc/page-view";
import { Empty } from "./empty";
import { Segmented } from "./ui/bits";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, Textarea } from "./ui/field";
import { Select } from "./ui/select";
import { CERT, CERTIFICATE_CSS, certificateHtml, fitWords, OWN_CSS, ownHtml } from "@/engine/certificate";
import { FONTS } from "@/engine/layout";
import type { Context, FontKey } from "@/engine/types";
import { addDesign, chooseDesign, deleteDesign, giveCertificates, saveItems, saveSigners, takeBack } from "@/lib/actions/certificates";
import { CODE, freshItem, IN_ONE, KIND_NAMES, KINDS, MOST, PART_NAMES, PARTS, SIZES, spaced, type Certificate, type Design, type Item, type Kind, type Part, type Signer } from "@/lib/certificate";
import { readStudents, writeStudents, type Student } from "@/lib/event";
import { PICTURES } from "@/lib/heic";
import { shrink } from "@/lib/shrink";
import { cn } from "@/lib/utils";

const GONE = "That didn't reach the server. Check your connection and try again.";
const tried = <T,>(p: Promise<{ ok: true; data: T } | { ok: false; error: string }>) => p.catch(() => ({ ok: false as const, error: GONE }));
const round = (n: number) => Math.round(n * 10) / 10;
type Given = { id: string; code: string; name: string; roll: string; kind: Kind; award: string; off: boolean };

/** Draws a page as wide as its box, whatever its size on paper. */
function Sheet({ width, height, html, css, fonts, children, label }: { width: number; height: number; html: string; css: string; fonts: FontKey[]; label: string; children?: (scale: number) => React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null), [scale, setScale] = useState(0), all = fonts.join();
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setScale(e.contentRect.width / (width * MM))); o.observe(box.current!); return () => o.disconnect(); }, [width]);
  useLayoutEffect(() => { if (page.current) fitWords(page.current); }, [html, scale]);
  useEffect(() => { let on = true; void Promise.all((all.split(",") as FontKey[]).map(loadFont)).then(() => document.fonts.ready).then(() => { if (on && page.current) fitWords(page.current); }); return () => { on = false; }; }, [all, html]);
  return (
    <div className="day border-[2.5px] border-ink bg-white shadow-page"><div ref={box} className="relative w-full overflow-hidden" style={{ aspectRatio: `${width}/${height}` }}>
      <style>{css}</style>
      <div className="absolute left-0 top-0 origin-top-left" style={{ width: `${width}mm`, height: `${height}mm`, transform: `scale(${scale})`, visibility: scale ? undefined : "hidden" }}>
        <div ref={page} role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: html }} />{children?.(scale)}
      </div>
    </div></div>
  );
}

type Drag = { part: Part; wide: boolean; x: number; y: number; from: Item; moving: boolean };
/** Grips over each detail on a design. Drag one, or use the arrow keys. */
function Grips({ design, scale, chosen, onChoose, onItem }: { design: Design; scale: number; chosen: Part | null; onChoose: (p: Part) => void; onItem: (i: Item) => void }) {
  const drag = useRef<Drag | null>(null), [middle, setMiddle] = useState(false);
  const tall = (i: Item) => (i.part === "code" ? i.w * 1.13 : i.size * 1.25 * 0.3528);
  const put = (i: Item, to: { x?: number; y?: number; w?: number }) => {
    const code = i.part === "code", w = Math.max(code ? CODE.least : 10, Math.min(to.w ?? i.w, code ? CODE.most : design.width, design.width - (to.w === undefined ? 0 : i.x)));
    onItem({ ...i, w: round(w), x: round(Math.max(0, Math.min(design.width - w, to.x ?? i.x))), y: round(Math.max(0, Math.min(design.height - tall({ ...i, w }), to.y ?? i.y))) });
  };
  const down = (i: Item, wide: boolean) => (e: React.PointerEvent<HTMLElement>) => { if (e.button) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); onChoose(i.part); drag.current = { part: i.part, wide, x: e.clientX, y: e.clientY, from: i, moving: false }; };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const px = [e.clientX - d.x, e.clientY - d.y];
    if (!d.moving && Math.hypot(...px) < 4) return;
    d.moving = true;
    const [dx, dy] = px.map((n) => n / (MM * scale)), i = d.from;
    if (d.wide) return put(i, { w: i.w + dx });
    const off = design.width / 2 - (i.x + dx + i.w / 2), snap = !e.altKey && Math.abs(off) < 1.6;
    setMiddle(snap);
    put(i, { x: i.x + dx + (snap ? off : 0), y: i.y + dy });
  };
  const up = () => { drag.current = null; setMiddle(false); };
  const keys = (i: Item, wide: boolean) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by) return;
    e.preventDefault();
    const n = e.shiftKey ? 5 : 0.5;
    put(i, wide ? { w: i.w + (by[0] || -by[1]) * n } : { x: i.x + by[0] * n, y: i.y + by[1] * n });
  };
  const on = (i: Item, wide: boolean) => ({ onPointerDown: down(i, wide), onPointerMove: move, onPointerUp: up, onPointerCancel: up, onKeyDown: keys(i, wide), onFocus: () => onChoose(i.part) });
  const k = 1 / Math.max(scale, 0.05); // Lines and grips stay the same size on screen, however small the page is drawn.
  return <>
    {design.items.map((i) => { const is = chosen === i.part; return (
      <div key={i.part} className="absolute" style={{ left: `${i.x}mm`, top: `${i.y}mm`, width: `${i.w}mm`, height: `${tall(i)}mm`, zIndex: is ? 2 : 1 }}>
        <button type="button" {...on(i, false)} aria-pressed={is} aria-label={`Move: ${PART_NAMES[i.part].toLowerCase()}. Drag it, or use the arrow keys.`} className="absolute cursor-grab touch-none active:cursor-grabbing" style={{ right: 0, top: 0, width: `max(100%, ${44 * k}px)`, height: `max(100%, ${26 * k}px)` }} /><span aria-hidden className="pointer-events-none absolute inset-0" style={{ outline: `${(is ? 2.5 : 1.5) * k}px ${is ? "solid" : "dashed"} ${is ? "#0a6fd1" : "#6b6780"}`, outlineOffset: `${2 * k}px` }} />
        <button type="button" {...on(i, true)} aria-label={`Width: ${PART_NAMES[i.part].toLowerCase()}. Drag it, or use the arrow keys.`} className="absolute top-1/2 grid cursor-ew-resize touch-none place-items-center" style={{ right: 0, width: 26 * k, height: 26 * k, transform: "translate(50%,-50%)" }}><span className="rounded-full bg-white" style={{ width: 13 * k, height: 13 * k, border: `${2.5 * k}px solid #0a6fd1` }} /></button>
      </div>
    ); })}
    {middle && <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: "50%", width: 2 * k, marginLeft: -k, background: "#ff4f9f" }} />}
  </>;
}
const Press = ({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) => <button type="button" aria-pressed={on} aria-label={label} title={label} onClick={onClick} className={cn("grid size-10 place-items-center rounded-control border-2 border-ink [&_svg]:size-4.5", on ? "bg-sand" : "bg-surface hover:bg-sand-soft")}>{children}</button>;

/** What is on the design, and how the chosen one looks. */
function Parts({ design, chosen, setChosen, onItems }: { design: Design; chosen: Part | null; setChosen: (p: Part | null) => void; onItems: (i: Item[]) => void }) {
  const item = design.items.find((i) => i.part === chosen), set = (v: Partial<Item>) => onItems(design.items.map((i) => (i.part === chosen ? { ...i, ...v } : i)));
  const left = PARTS.filter((p) => !design.items.some((i) => i.part === p));
  return (
    <div className="mt-5 grid gap-4">
      <div role="group" aria-label="On the certificate" className="flex flex-wrap gap-2">
        {design.items.map((i) => <button key={i.part} type="button" aria-pressed={chosen === i.part} onClick={() => setChosen(i.part)} className={cn("h-8.5 rounded-[11px] border-2 border-ink px-3 text-sm font-bold", chosen === i.part ? "bg-sand" : "bg-surface hover:bg-sand-soft")}>{PART_NAMES[i.part]}</button>)}
        {left.map((p) => <button key={p} type="button" onClick={() => { onItems([...design.items, freshItem(p, design)]); setChosen(p); }} className="inline-flex h-8.5 items-center gap-1.5 rounded-[11px] border-2 border-dashed border-ink px-3 text-sm font-semibold hover:bg-sand-soft"><Plus aria-hidden className="size-4" /><span className="sr-only">Add: </span>{PART_NAMES[p]}</button>)}
      </div>
      {item && (
        <div role="group" aria-label={`How it looks: ${PART_NAMES[item.part].toLowerCase()}`} className="flex flex-wrap items-end gap-3">
          {item.part !== "code" ? <>
            <Field label="Letters" className="w-40">{(p) => <Select {...p} value={item.font} onChange={(v) => set({ font: v as FontKey })} options={Object.entries(FONTS).map(([value, f]) => ({ value, label: f.label }))} />}</Field>
            <Field label="Size" className="w-22">{(p) => <Input {...p} key={item.part} type="number" min={SIZES.least} max={SIZES.most} defaultValue={item.size} onChange={(e) => { const n = e.target.valueAsNumber; if (n >= SIZES.least && n <= SIZES.most) set({ size: n }); }} />}</Field>
            <Field label="Colour" className="w-16">{(p) => <input {...p} type="color" value={item.color} onChange={(e) => set({ color: e.target.value })} className="h-10 w-full cursor-pointer rounded-control border-2 border-ink bg-surface p-1" />}</Field>
            <div className="flex gap-1.5"><Press on={item.bold} label="Bold" onClick={() => set({ bold: !item.bold })}><Bold /></Press><Press on={item.italic} label="Italic" onClick={() => set({ italic: !item.italic })}><Italic /></Press></div>
            <div className="flex gap-1.5">{([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Icon]) => <Press key={a} on={item.align === a} label={a === "center" ? "In the middle" : `To the ${a}`} onClick={() => set({ align: a })}><Icon /></Press>)}</div>
          </> : <p className="max-w-[52ch] text-sm text-mute">Scanning this shows that the certificate is real, and who got it. Keep it on a plain part of the design.</p>}
          {item.part !== "name" && <Button size="sm" variant="ghost" className="h-10" onClick={() => { onItems(design.items.filter((i) => i.part !== item.part)); setChosen("name"); }}>Take it off</Button>}
        </div>
      )}
      {!design.items.some((i) => i.part === "code") && <p role="status" className="text-sm font-semibold">Without the code, nobody can check that a printed certificate is real.</p>}
    </div>
  );
}

type Event = { id: string; name: string; starts_on: string; ends_on: string | null; venue: string; club_name: string };
export function Certificates({ event, given, duty, came, context, signers: first, designs: had, design: used, links: had_links, site }: {
  event: Event; given: Given[]; duty: Student[]; /** The attendance list. */ came: ReturnType<typeof whoCame>; context: Context; signers: Signer[]; designs: Design[]; design: string | null; links: Record<string, string>; site: string;
}) {
  const router = useRouter(), [designs, setDesigns] = useState(had), [use, setUse] = useState(used), [links, setLinks] = useState(had_links), [chosen, setChosen] = useState<Part | null>("name");
  const [kind, setKind] = useState<Kind>("participation"), [award, setAward] = useState(""), [names, setNames] = useState(""), [signers, setSigners] = useState<Signer[]>(() => [...first, ...Array.from({ length: 3 }, () => ({ post: "", name: "" }))].slice(0, 3));
  const [busy, setBusy] = useState<"" | "up" | "give" | "list">(""), [asked, setAsked] = useState<Design | null>(null);
  const picture = useRef<HTMLInputElement>(null), list = useRef<HTMLInputElement>(null);
  const design = designs.find((d) => d.id === use) ?? null, live = given.filter((g) => !g.off), all = useMemo(() => readStudents(names, 5000), [names]), people = all.slice(0, MOST);
  // The longest name shows whether everybody's will fit.
  const longest = (people.length ? people : live).reduce<{ name: string; roll: string } | null>((a, p) => (!a || p.name.length > a.name.length ? p : a), null);
  const eg: Certificate = { ...event, event_name: event.name, code: "", name: longest?.name ?? "Name of the student", roll: longest ? longest.roll : "Roll number", kind, award: kind === "participation" ? "" : award || (design && kind === "achievement" ? "First place" : "") };

  // Places are kept a moment after the last move.
  const waiting = useRef<{ t: ReturnType<typeof setTimeout>; go: () => Promise<boolean> } | null>(null);
  const settle = async () => { const w = waiting.current; if (!w) return true; clearTimeout(w.t); return w.go(); };
  useEffect(() => () => { const w = waiting.current; if (w) { clearTimeout(w.t); void w.go(); } }, []);
  const later = (run: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>) => {
    if (waiting.current) clearTimeout(waiting.current.t);
    const go = async () => { waiting.current = null; const r = await tried(run()); if (!r.ok) toast.error(r.error); return r.ok; };
    waiting.current = { go, t: setTimeout(() => void go(), 700) };
  };
  const onItems = (items: Item[]) => { if (!design) return; const id = design.id; setDesigns((l) => l.map((d) => (d.id === id ? { ...d, items } : d))); later(() => saveItems({ id, items })); };
  const onSigner = (n: number, v: Partial<Signer>) => { const next = signers.map((s, i) => (i === n ? { ...s, ...v } : s)); setSigners(next); later(() => saveSigners({ event: event.id, signers: next.filter((s) => s.post.trim() || s.name.trim()) })); };
  const pick = async (id: string | null) => { const old = use; if (id === old) return; await settle(); setUse(id); setChosen("name"); const r = await tried(chooseDesign({ event: event.id, design: id })); if (!r.ok) { setUse(old); toast.error(r.error); } };

  const upload = async (given?: File) => {
    if (!given) return;
    setBusy("up"); await settle();
    try {
      const { pageImage } = await import("@/lib/read-file"), f = new FormData();
      f.set("event", event.id); f.set("name", given.name.replace(/\.\w+$/, "").replace(/[-_]+/g, " ")); f.set("file", await shrink(await pageImage(given)));
      const r = await tried(addDesign(f));
      if (r.ok) { setLinks((l) => ({ ...l, [r.data.design.path]: r.data.url })); setDesigns((l) => [...l, r.data.design]); setUse(r.data.design.id); setChosen("name"); toast("Your design is in. Drag the name to where it belongs."); } else toast.error(r.error);
    } catch (e) { toast.error(e instanceof Error && e.message && e.constructor.name !== "TypeError" ? e.message : "That design couldn't be read. Save it as a PDF, PNG or JPG and try again."); }
    setBusy("");
  };
  const fromFile = async (file?: File) => {
    if (!file) return;
    setBusy("list");
    try {
      const { readFile, Unread } = await import("@/lib/read-file");
      try {
        const got = await readFile(file);
        if (!got.text.trim()) throw new Unread("That's a picture of a list. Use the Excel, CSV or Word file, or paste the names.");
        // Tables arrive with bars between the cells. A heading row, a sheet's name and the like are not people.
        const lines = got.text.split("\n"), rows = lines.filter((l) => /^\|.*\|$/.test(l.trim())), found = readStudents(rows.length ? rows.map((l) => l.trim().slice(1, -1).split("|").map((c) => c.trim()).join("\t")).join("\n") : got.text, 5000);
        if (!found.length) throw new Unread(`Letterly found no names in ${file.name}.`);
        setNames((n) => [n.trim(), writeStudents(found)].filter(Boolean).join("\n"));
        toast(`${found.length} ${found.length === 1 ? "name" : "names"} added. Look them over before you make the certificates.`);
      } catch (e) { toast.error(e instanceof Unread ? e.message : `${file.name} couldn't be read. Try another copy of it.`); }
    } finally { setBusy(""); }
  };
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy("give");
    if (!(await settle())) return setBusy("");
    const r = await tried(giveCertificates({ event: event.id, kind, award: kind === "participation" ? "" : award, people: people.map(({ name, roll }) => ({ name, roll })) }));
    setBusy("");
    if (!r.ok) return void toast.error(r.error);
    const same = people.length - r.data, rest = all.slice(MOST);
    toast(`${r.data ? `${r.data} ${r.data === 1 ? "certificate" : "certificates"} made.` : "Nothing new to make."}${same ? ` ${same} ${same === 1 ? "person" : "people"} already had one, or ${same === 1 ? "was" : "were"} listed twice.` : ""}${rest.length ? ` ${rest.length} names are still in the box.` : ""}`);
    if (r.data) cheer();
    setNames(writeStudents(rest)); router.refresh();
  };
  const off = async (g: Given, to: boolean) => {
    const r = await tried(takeBack({ id: g.id, off: to }));
    if (!r.ok) return void toast.error(r.error);
    router.refresh();
    if (to) toast(`${g.name}'s certificate no longer checks out.`, { action: { label: "Undo", onClick: () => void off(g, false) } });
  };
  const all_days = came.people.filter((p) => p.days === came.days);
  const parts = Math.ceil(live.length / IN_ONE), pdf = (q: string) => `/api/events/${event.id}/certificates?${q}`;
  const card = "flex min-h-14 items-center gap-2.5 rounded-control border-2 border-ink px-3.5 py-2 text-left text-sm font-bold";
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section className="panel p-5 sm:p-6" aria-labelledby="look">
        <h2 id="look" className="text-[25px]">The certificate</h2>
        <p className="mt-1 max-w-[70ch] text-sm text-mute">Use letterly&rsquo;s own, or add one you designed in Canva or anywhere else, as a PDF or a picture. Leave the name blank on yours: you place it here.</p>
        <div role="radiogroup" aria-label="Design" className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" role="radio" aria-checked={!design} onClick={() => void pick(null)} className={cn(card, !design ? "bg-sand" : "bg-surface hover:bg-sand-soft")}><Award aria-hidden className="size-5" />Letterly&rsquo;s design</button>
          {designs.map((d) => <button key={d.id} type="button" role="radio" aria-checked={use === d.id} onClick={() => void pick(d.id)} className={cn(card, "max-w-64", use === d.id ? "bg-sand" : "bg-surface hover:bg-sand-soft")}>{links[d.path] && <img src={links[d.path]} alt="" className="h-9 max-w-14 shrink-0 border border-ink object-contain" />}<span className="truncate">{d.name}</span></button>)}
          <Button className="h-14" busy={busy === "up"} disabled={!!busy} onClick={() => picture.current?.click()}>{busy !== "up" && <ImageUp aria-hidden />}Add your own</Button>
          <input ref={picture} type="file" hidden aria-label="Your certificate design" accept={`${PICTURES},.pdf,application/pdf`} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        <div className="mx-auto mt-6 max-w-[860px]">
          {design ? <Sheet width={design.width} height={design.height} css={OWN_CSS} fonts={design.items.map((i) => i.font)} label={`The certificate, as ${eg.name} would get it`} html={ownHtml({ design, certificate: eg, site }, (p) => links[p] ?? "")}>{(scale) => scale > 0 && <Grips design={design} scale={scale} chosen={chosen} onChoose={setChosen} onItem={(i) => onItems(design.items.map((x) => (x.part === i.part ? i : x)))} />}</Sheet>
            : <Sheet width={CERT.w} height={CERT.h} css={CERTIFICATE_CSS} fonts={["source"]} label={`The certificate, as ${eg.name} would get it`} html={certificateHtml({ certificate: eg, signers, context, site }, urlOf())} />}
          {design && <Parts design={design} chosen={chosen} setChosen={setChosen} onItems={onItems} />}
          {design && <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-mute">{longest ? "Shown with the longest name on your list. " : ""}Words too long for their box are made smaller. Places are saved as you go.</p><Button size="sm" variant="ghost" onClick={() => setAsked(design)}><Trash2 aria-hidden />Delete this design</Button></div>}
          {!design && <fieldset className="mt-6"><legend className="text-sm font-bold">Who signs it, by hand</legend><div className="mt-2 grid gap-3 sm:grid-cols-3">{signers.map((s, n) => <div key={n} className="grid gap-2"><Input aria-label={`Post of signer ${n + 1}`} placeholder="Post" maxLength={80} value={s.post} onChange={(e) => onSigner(n, { post: e.target.value })} /><Input aria-label={`Name of signer ${n + 1}, if you want it printed`} placeholder="Name, if you want it printed" maxLength={80} value={s.name} onChange={(e) => onSigner(n, { name: e.target.value })} /></div>)}</div></fieldset>}
        </div>
      </section>

      <form className="panel grid gap-4 p-5 sm:p-6" onSubmit={go} aria-labelledby="who">
        <h2 id="who" className="text-[25px]">Who gets one</h2>
        <div className="grid gap-1.5"><p aria-hidden className="text-sm font-bold">What it is for</p><Segmented label="What it is for" value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: KIND_NAMES[k] }))} className="max-sm:flex-col sm:justify-self-start" /></div>
        {kind !== "participation" && <Field label={kind === "achievement" ? "What they won" : "What they did"} optional={kind === "appreciation"} hint={kind === "achievement" ? "Reads “for achieving first place in”. Do each place by itself." : "Reads “for volunteering as stage coordinator at”."} className="max-w-md">{(p) => <Input {...p} value={award} maxLength={120} required={kind === "achievement"} placeholder={kind === "achievement" ? "first place" : "volunteering as stage coordinator"} onChange={(e) => setAward(e.target.value)} />}</Field>}
        <Field label="One person to a line" hint={all.length ? `Letterly reads ${all.length} ${all.length === 1 ? "person" : "people"} here.${all.length > MOST ? ` The first ${MOST} are made first.` : ""}` : "Name, then roll number if you want it on there. Paste the rows from Excel or Google Forms, or add the file."}>{(p) => <Textarea {...p} rows={8} value={names} onChange={(e) => setNames(e.target.value)} placeholder="Asha Rao, 22XX1A0501" />}</Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2.5">
            <Button size="sm" busy={busy === "list"} disabled={!!busy} onClick={() => list.current?.click()}>{busy !== "list" && <FileSpreadsheet aria-hidden />}Add a list from a file</Button><input ref={list} type="file" hidden aria-label="A list of names" accept=".xlsx,.csv,.tsv,.docx,.pdf,.txt" onChange={(e) => { void fromFile(e.target.files?.[0]); e.target.value = ""; }} />
            {came.people.length > 0 && <Button size="sm" onClick={() => setNames((n) => [n.trim(), writeStudents(came.people)].filter(Boolean).join("\n"))}>Add the {came.people.length} who came</Button>}
            {came.days > 1 && all_days.length > 0 && all_days.length < came.people.length && <Button size="sm" onClick={() => setNames((n) => [n.trim(), writeStudents(all_days)].filter(Boolean).join("\n"))}>Add the {all_days.length} who came every day</Button>}
            {duty.length > 0 && <Button size="sm" onClick={() => setNames((n) => [n.trim(), writeStudents(duty)].filter(Boolean).join("\n"))}>Add the {duty.length} on duty</Button>}
          </div>
          <Button type="submit" variant="lead" busy={busy === "give"} disabled={!people.length || !!busy}>{people.length ? `Make ${people.length} ${people.length === 1 ? "certificate" : "certificates"}` : "Make the certificates"}</Button>
        </div>
        <p className="text-sm text-mute">Anyone who has a certificate&rsquo;s code can see its name, event and date. Roll numbers aren&rsquo;t shown there.</p>
      </form>

      <section aria-labelledby="made"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 id="made" className="tape">Made so far: {live.length}</h2>
        {live.length > 0 && <div className="flex flex-wrap gap-2.5">{Array.from({ length: parts }, (_, i) => { const q = parts > 1 ? `part=${i + 1}&` : "", which = parts > 1 ? ` ${i * IN_ONE + 1} to ${Math.min(live.length, (i + 1) * IN_ONE)}` : ""; return <span key={i} className="flex flex-wrap gap-2.5"><Button variant="solid" onClick={() => void settle().then((ok) => { if (ok) location.assign(pdf(`${q}d`)); })}><Download aria-hidden />{which ? `PDF${which}` : "Download all"}</Button><Button aria-label={`Open to print${which}`} onClick={() => { const w = window.open("", "_blank"); void settle().then((ok) => { if (ok && w) w.location.href = pdf(`${q}open`); else w?.close(); }); }}><Printer aria-hidden />Print</Button></span>; })}</div>}</div>
        {given.length ? <ul className="panel max-h-[34rem] divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="Certificates made">{given.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
            <div className="min-w-0 flex-1 basis-52"><p className={cn("font-semibold [overflow-wrap:anywhere]", g.off && "text-mute line-through")}>{g.name}</p><p className="text-sm text-mute">{[g.roll, g.kind === "participation" ? "Took part" : g.award || KIND_NAMES[g.kind], g.off ? "Taken back" : ""].filter(Boolean).join(", ")}</p></div>
            {g.off ? <span className="tnum text-sm font-semibold text-mute">{spaced(g.code)}</span> : <a href={`/certificate/${g.code}`} target="_blank" rel="noreferrer" aria-label={`Check code ${spaced(g.code)}, for ${g.name}`} className="tnum text-sm font-semibold underline underline-offset-4">{spaced(g.code)}</a>}
            <div className="flex gap-1.5">{g.off ? <Button size="sm" variant="ghost" onClick={() => void off(g, false)} aria-label={`Give back: ${g.name}`}><Undo2 aria-hidden />Give back</Button> : <><Button size="sm" variant="ghost" onClick={() => void settle().then((ok) => { if (ok) location.assign(pdf(`one=${g.id}`)); })} aria-label={`PDF for ${g.name}`}><Download aria-hidden />PDF</Button><Button size="sm" variant="ghost" onClick={() => void off(g, true)} aria-label={`Take back: ${g.name}`}>Take back</Button></>}</div>
          </li>))}</ul> : <div className="panel"><Empty who="club" title="None yet">Add the names above, and each person gets a page of their own.</Empty></div>}
        {live.length > 0 && <p className="mt-3 flex gap-2 text-sm text-mute"><Check aria-hidden className="mt-0.5 size-4 shrink-0" />A misspelt name can&rsquo;t be changed. Take that one back and make it again.</p>}
      </section>
      <Dialog open={!!asked} onOpenChange={(o) => !o && setAsked(null)} title="Delete this design?" description="Certificates already made keep their codes. Any event using it goes back to letterly's own design." footer={<><Button variant="ghost" onClick={() => setAsked(null)}>Keep it</Button><Button variant="danger" onClick={async () => { const d = asked!; setAsked(null); if (waiting.current) { clearTimeout(waiting.current.t); waiting.current = null; } const r = await tried(deleteDesign({ id: d.id })); if (!r.ok) return void toast.error(r.error); setDesigns((l) => l.filter((x) => x.id !== d.id)); setUse(null); toast("Design deleted"); }}>Delete</Button></>} />
    </div>
  );
}
