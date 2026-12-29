"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Sparkles, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { useWho } from "./ai-who";
import { Attach, Attached, pack, useFiles } from "./files";
import { Button } from "./ui/button";
import { Textarea } from "./ui/field";
import { Spoken, VoiceButton } from "./voice";
import { Written } from "./written";
import { parseMarkup, toMarkup } from "@/engine/markup";
import type { Node, TemplateField, Values } from "@/engine/types";
import { editText, fillBlanks } from "@/lib/actions/ai";
import { forget } from "@/lib/actions/memory";
import type { Learned } from "@/lib/remember";
import { watch } from "@/lib/watch";

export type Went<T> = { ok: true; data: T } | { ok: false; error: string };
/** Runs one AI request at a time, says when it goes wrong, and keeps what is happening in words for screen readers. */
export function useAsk() {
  const [busy, setBusy] = useState(""), [written, setWritten] = useState("");
  const run = async <T,>(name: string, go: () => Promise<Went<T>>, then: (d: T) => void) => {
    setBusy(name); setWritten("");
    const r = await go().catch(() => ({ ok: false as const, error: "That didn't reach the server. Check your connection and try again." }));
    setBusy(""); setWritten("");
    if (r.ok) then(r.data); else toast.error(r.error);
  };
  return { busy, run, written, setWritten };
}
export const Working = ({ on, children = "Writing. This takes a few seconds." }: { on: boolean; children?: string }) => <p role="status" className={on ? "text-sm font-semibold" : "sr-only"}>{on ? children : ""}</p>;
/** What leaves letterly, said where somebody is about to send it. */
export function Kept({ className }: { className?: string }) {
  const { main, spare } = useWho();
  return <p className={className ?? "text-[13px] leading-snug text-mute"}>What you type and attach goes to {main}&rsquo;s AI{spare && `, or to ${spare}\u2019s when ${main}\u2019s is busy`}, with what letterly remembers about you and your letters. Your own name, roll number, phone and email are held back and put in afterwards, and so are those letterly recognises in your files. It can&rsquo;t do that inside photos and scans. Read everything before you send it.</p>;
}

const NAMED = { designation: "designation", year_section: "year and section", roll_no: "roll number", phone: "phone number" } as const;
/** Says what was just remembered, with a way to take it back. */
export function tellLearned(l: Learned) {
  const keys = Object.keys(l.details) as (keyof typeof NAMED)[];
  if (!keys.length && !l.facts.length) return;
  toast([...(keys.length ? [`Saved your ${keys.map((k) => NAMED[k]).join(", ")}.`] : []), ...(l.facts.length ? [`I'll remember: ${l.facts.map((f) => f.fact).join(" ")}`] : [])].join(" "), { duration: 10000, action: { label: "Undo", onClick: () => void forget({ ids: l.facts.map((f) => f.id), details: keys }).then((r) => (r.ok ? toast("Forgotten") : toast.error(r.error))) } });
}

/** What code found in the AI's work that only the writer can settle. */
export const Checks = ({ notes }: { notes: string[] }) => <div role="status" className="rounded-control border-2 border-ink bg-sand-soft p-3 text-[13px]"><b className="flex items-center gap-1.5"><TriangleAlert aria-hidden className="size-4 shrink-0" />Check these</b><ul className="mt-1 grid list-disc gap-1 break-words pl-5 leading-snug">{notes.map((n) => <li key={n}>{n}</li>)}</ul></div>;
type Left = { check: string[]; missing: string[] };
const spot = (id: string) => `letterly:left:${id}`;
/** Carries what was found over to the page the new draft opens on. */
export const leave = (id: string, { check, missing }: Left) => { try { if (check.length || missing.length) sessionStorage.setItem(spot(id), JSON.stringify({ check, missing })); } catch { /* Private windows may refuse. The page itself is safe. */ } };
const pickUp = (id: string): Left | null => { try { const s = sessionStorage.getItem(spot(id)); return s ? JSON.parse(s) as Left : null; } catch { return null; } };
const settle = (id: string) => { try { sessionStorage.removeItem(spot(id)); } catch { /* Nothing was kept. */ } };
/** The same notes at the top of the new draft, until the writer has dealt with them. */
export function LeftOver({ id }: { id: string }) {
  const [left, setLeft] = useState<Left | null>(null);
  useEffect(() => { const t = setTimeout(() => setLeft(pickUp(id))); return () => clearTimeout(t); }, [id]);
  if (!left) return null;
  return (
    <div className="grid gap-3">
      {left.check.length > 0 && <Checks notes={left.check} />}
      {left.missing.length > 0 && <Needed list={left.missing} />}
      <Button size="sm" className="justify-self-start" onClick={() => { settle(id); setLeft(null); }}>I&rsquo;ve checked</Button>
    </div>
  );
}
const Needed = ({ list }: { list: string[] }) => <div role="status" className="rounded-control border-2 border-ink bg-surface p-3.5 text-sm"><b>Still needed</b><ul className="mt-1 grid list-disc gap-0.5 pl-4">{list.map((a) => <li key={a}>{a}</li>)}</ul></div>;

const IDEAS = ["Permission for a one-day coding workshop in Seminar Hall 2 next Friday, 60 students", "On duty for six of us at a two-day hackathon next month", "A report on yesterday's guest lecture about cloud computing"];
/** Say it in your own words, and the right template opens with its blanks filled. */
export function AskBox({ start = "", autoFocus, as, lacks = [] }: { start?: string; autoFocus?: boolean; /** Who it writes as. */ as?: string; /** Details that would save typing. */ lacks?: string[] }) {
  const router = useRouter(), id = useId(), box = useRef<HTMLTextAreaElement>(null);
  const [about, setAbout] = useState(start);
  const [leaving, setLeaving] = useState(false);
  const { busy, run, written, setWritten } = useAsk();
  const files = useFiles(), on = !!busy || leaving, short = files.reading || (about.trim().length < 8 && !files.list.length);
  const go = () => { if (!short && !on) void run("start", async () => watch("letter", await pack({ description: about }, files.list), setWritten), (d) => { setLeaving(true); toast(d.check.length ? "Your draft is ready, with a few things to check." : "Your draft is ready. Read it through, then fill in what's left."); leave(d.id, d); tellLearned(d.learned); router.push(`/documents/${d.id}`); }); };
  return (
    <form {...files.zone} className={`panel !bg-field-say p-5 sm:p-6 ${files.over ? "outline-4 outline-offset-4 outline-ready" : ""}`} onSubmit={(e) => { e.preventDefault(); go(); }}>
      <label htmlFor={id} className="flex items-center gap-2 font-loud text-[26px] tracking-[0.025em]"><Sparkles aria-hidden className="size-5" />Say what you need</label>
      <p id={`${id}-how`} className="mt-1 font-medium">Letterly picks the template, writes it, and fills in what it knows about you. Add a photo, PDF, Word or Excel file and it reads that too.</p>
      {as && <p className="mt-1 text-sm font-medium">Writing as <b>{as}</b>. <Link href="/account" className="font-bold underline underline-offset-4">{lacks.length ? `Add your ${lacks.join(", ")} once` : "What it remembers"}</Link></p>}
      <Textarea ref={box} id={id} aria-describedby={`${id}-how`} autoFocus={autoFocus} value={about} readOnly={on} onChange={(e) => setAbout(e.target.value)} rows={3} maxLength={4000} className="mt-3 text-base"
        placeholder="What it's for, when, where and how many people" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }} />
      <Attached files={files} disabled={on} className="mt-3" />
      <Written text={written} className="mt-3" />
      {!about && !files.list.length && <ul aria-label="Examples" className="mt-3 flex flex-wrap gap-2">{IDEAS.map((x) => <li key={x}><button type="button" onClick={() => { setAbout(x); box.current?.focus(); }} className="rounded-[14px] border-2 border-ink bg-surface px-3 py-1.5 text-left text-sm font-semibold hover:bg-sand-soft">{x}</button></li>)}</ul>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="order-last min-w-0 max-w-[84ch] basis-full">{on ? <Working on>{files.list.length ? "Reading your files and writing it. This can take half a minute." : "Choosing a template and writing it. This can take half a minute."}</Working> : <><Kept className="text-[13px] leading-snug" /><Spoken /></>}</div>
        <div className="ml-auto flex flex-wrap gap-2.5"><VoiceButton size="md" disabled={on} onText={(t) => setAbout((w) => (w.trim() ? `${w.trim()} ${t}` : t).slice(0, 4000))} /><Attach files={files} disabled={on} size="md" /><Button type="submit" variant="lead" busy={on} disabled={short}>{!on && <Sparkles aria-hidden />}Write it</Button></div>
      </div>
    </form>
  );
}

/** Fills the blanks of the open document from a description, a poster or any other file. */
export function Describe({ id, onValues, rows = 4 }: { id: string; onValues: (v: Values) => void; rows?: number }) {
  const [about, setAbout] = useState(""), [asks, setAsks] = useState<string[]>([]), [check, setCheck] = useState<string[]>([]);
  const { busy, run } = useAsk(), files = useFiles();
  const go = () => run("fill", async () => fillBlanks(await pack({ id, description: about }, files.list)), (d) => {
    onValues(d.values); setAsks(d.missing); setCheck(d.check);
    const n = Object.keys(d.values).length;
    toast(n ? `Filled ${n} ${n === 1 ? "blank" : "blanks"}. Read them before you send it.` : "Nothing in that matched a blank.");
    tellLearned(d.learned);
  });
  return (
    <div {...files.zone} className="grid gap-3">
      <Textarea aria-label="Describe what you need" value={about} onChange={(e) => setAbout(e.target.value)} rows={rows} maxLength={4000} placeholder="A two-day web workshop on 21 and 22 August in Seminar Hall 2, about 60 students, 10 to 4" />
      <Attached files={files} disabled={!!busy} />
      <div className="flex flex-wrap gap-2">
        <Button variant="solid" size="sm" busy={!!busy} disabled={!!busy || files.reading || (about.trim().length < 8 && !files.list.length)} onClick={go}>Fill in the blanks</Button>
        <Attach files={files} disabled={!!busy} />
      </div>
      <Working on={!!busy}>{files.list.length ? "Reading your files. This takes a few seconds." : undefined}</Working>
      {check.length > 0 && <Checks notes={check} />}
      {asks.length > 0 && <Needed list={asks} />}
      <Kept />
    </div>
  );
}

export type How = Parameters<typeof editText>[0]["how"];
export const HOWS = [["grammar", "Fix grammar"], ["formal", "More formal"], ["clearer", "Clearer"], ["shorter", "Shorter"]] as const;
/** Rewrites whatever is selected on the page, and leaves everything around it alone. */
export function usePassage(editor: Editor | null, fields: TemplateField[]) {
  const { busy, run } = useAsk();
  const change = (how: How, wish?: string, then?: () => void) => {
    if (!editor || busy) return;
    const { from, to } = editor.state.selection, was = editor.state.doc;
    const nodes = (editor.state.doc.slice(from, to).toJSON() as { content?: Node[] } | null)?.content ?? [];
    if (!nodes.length) return;
    const blocks = nodes.every((n) => ["text", "field", "hardBreak"].includes(n.type)) ? [{ type: "paragraph", content: nodes }] : nodes;
    toast.loading("Rewriting", { id: "passage" });
    void run(how, () => editText({ text: toMarkup({ type: "doc", content: blocks }), how, wish }), (text) => {
      if (!editor.state.doc.eq(was)) return void toast("The page changed while it was writing, so nothing was replaced. Select the words and try again.", { id: "passage" });
      const got = parseMarkup(text, fields, true).content, inline = blocks.length === 1 && got.length === 1 && got[0].type === "paragraph";
      editor.chain().focus().insertContentAt({ from, to }, inline ? got[0].content ?? [] : got).run();
      toast("Rewritten", { id: "passage", action: { label: "Undo", onClick: () => editor.chain().focus().undo().run() } });
      then?.();
    }).then(() => { if (editor.state.doc.eq(was)) toast.dismiss("passage"); });
  };
  return { busy, change };
}
