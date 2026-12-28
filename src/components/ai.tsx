"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { ImagePlus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Textarea } from "./ui/field";
import { parseMarkup, toMarkup } from "@/engine/markup";
import type { Node, TemplateField, Values } from "@/engine/types";
import { editText, fillBlanks, fillFromPoster, startFromDescription } from "@/lib/actions/ai";
import { forget } from "@/lib/actions/memory";
import type { Learned } from "@/lib/remember";
import { shrink } from "@/lib/shrink";

export type Went<T> = { ok: true; data: T } | { ok: false; error: string };
/** Runs one AI request at a time, says when it goes wrong, and keeps what is happening in words for screen readers. */
export function useAsk() {
  const [busy, setBusy] = useState("");
  const run = async <T,>(name: string, go: () => Promise<Went<T>>, then: (d: T) => void) => {
    setBusy(name);
    const r = await go().catch(() => ({ ok: false as const, error: "That didn't reach the server. Check your connection and try again." }));
    setBusy("");
    if (r.ok) then(r.data); else toast.error(r.error);
  };
  return { busy, run };
}
export const Working = ({ on, children = "Writing. This takes a few seconds." }: { on: boolean; children?: string }) => <p role="status" className={on ? "text-sm font-semibold" : "sr-only"}>{on ? children : ""}</p>;
/** What leaves letterly, said where somebody is about to send it. */
export const Kept = ({ className }: { className?: string }) => <p className={className ?? "text-[13px] leading-snug text-mute"}>What you type goes to Google&rsquo;s AI, with what letterly remembers about you and your letters. The name, roll number, phone and email in your details stay here and are put in afterwards. Leave out other people&rsquo;s. Read it before you send it.</p>;

const NAMED = { designation: "designation", year_section: "year and section", roll_no: "roll number", phone: "phone number" } as const;
/** Says what was just remembered, with a way to take it back. */
export function tellLearned(l: Learned) {
  const keys = Object.keys(l.details) as (keyof typeof NAMED)[];
  if (!keys.length && !l.facts.length) return;
  toast([...(keys.length ? [`Saved your ${keys.map((k) => NAMED[k]).join(", ")}.`] : []), ...(l.facts.length ? [`I'll remember: ${l.facts.map((f) => f.fact).join(" ")}`] : [])].join(" "), { duration: 10000, action: { label: "Undo", onClick: () => void forget({ ids: l.facts.map((f) => f.id), details: keys }).then((r) => (r.ok ? toast("Forgotten") : toast.error(r.error))) } });
}

const IDEAS = ["Permission for a one-day coding workshop in Seminar Hall 2 next Friday, 60 students", "On duty for six of us at a two-day hackathon next month", "A report on yesterday's guest lecture about cloud computing"];
/** Say it in your own words, and the right template opens with its blanks filled. */
export function AskBox({ start = "", autoFocus, as, lacks = [] }: { start?: string; autoFocus?: boolean; /** Who it writes as. */ as?: string; /** Details that would save typing. */ lacks?: string[] }) {
  const router = useRouter(), id = useId(), box = useRef<HTMLTextAreaElement>(null);
  const [about, setAbout] = useState(start);
  const [leaving, setLeaving] = useState(false);
  const { busy, run } = useAsk();
  const on = !!busy || leaving, short = about.trim().length < 8;
  const go = () => { if (!short && !on) void run("start", () => startFromDescription({ description: about }), (d) => { setLeaving(true); toast("Your draft is ready. Check the dates, then fill in what's left."); tellLearned(d.learned); router.push(`/documents/${d.id}`); }); };
  return (
    <form className="panel !bg-field-say p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <label htmlFor={id} className="flex items-center gap-2 font-loud text-[26px] tracking-[0.025em]"><Sparkles aria-hidden className="size-5" />Say what you need</label>
      <p id={`${id}-how`} className="mt-1 font-medium">Letterly picks the template and fills in what it knows about you.</p>
      {as && <p className="mt-1 text-sm font-medium">Writing as <b>{as}</b>. <Link href="/account" className="font-bold underline underline-offset-4">{lacks.length ? `Add your ${lacks.join(", ")} once` : "What it remembers"}</Link></p>}
      <Textarea ref={box} id={id} aria-describedby={`${id}-how`} autoFocus={autoFocus} value={about} readOnly={on} onChange={(e) => setAbout(e.target.value)} rows={3} maxLength={4000} className="mt-3 text-base"
        placeholder="What it's for, when, where and how many people" onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }} />
      {!about && <ul aria-label="Examples" className="mt-3 flex flex-wrap gap-2">{IDEAS.map((x) => <li key={x}><button type="button" onClick={() => { setAbout(x); box.current?.focus(); }} className="rounded-[14px] border-2 border-ink bg-surface px-3 py-1.5 text-left text-sm font-semibold hover:bg-sand-soft">{x}</button></li>)}</ul>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-[52ch] flex-1 basis-64">{on ? <Working on>Choosing a template and filling it in. This takes a few seconds.</Working> : <Kept className="text-[13px] leading-snug" />}</div>
        <Button type="submit" variant="lead" busy={on} disabled={short}>{!on && <Sparkles aria-hidden />}Write it</Button>
      </div>
    </form>
  );
}

/** Fills the blanks of the open document from a description or a poster. */
export function Describe({ id, fields, onValues, children, rows = 4 }: { id: string; fields: TemplateField[]; onValues: (v: Values) => void; rows?: number; children?: (about: string, busy: string, run: ReturnType<typeof useAsk>["run"], needs: (list: string[]) => void) => React.ReactNode }) {
  const [about, setAbout] = useState("");
  const [asks, setAsks] = useState<string[]>([]);
  const { busy, run } = useAsk();
  const poster = useRef<HTMLInputElement>(null);
  const filled = (d: { values: Values; missing: string[] }, none: string) => {
    onValues(d.values); setAsks(d.missing);
    const n = Object.keys(d.values).length;
    toast(n ? `Filled ${n} ${n === 1 ? "blank" : "blanks"}. Read them before you send it.` : none);
  };
  return (
    <>
      <Textarea aria-label="Describe what you need" value={about} onChange={(e) => setAbout(e.target.value)} rows={rows} maxLength={4000} placeholder="A two-day web workshop on 21 and 22 August in Seminar Hall 2, about 60 students, 10 to 4" />
      <div className="flex flex-wrap gap-2">
        {fields.length > 0 && <Button variant="solid" size="sm" busy={busy === "fill"} disabled={!!busy || about.trim().length < 8} onClick={() => run("fill", () => fillBlanks({ id, description: about }), (d) => { filled(d, "Nothing in that matched a blank."); tellLearned(d.learned); })}>Fill in the blanks</Button>}
        {fields.length > 0 && <Button size="sm" busy={busy === "poster"} disabled={!!busy} onClick={() => poster.current?.click()}>{busy !== "poster" && <ImagePlus aria-hidden />}Read from a poster</Button>}
        {children?.(about, busy, run, setAsks)}
      </div>
      <Working on={!!busy}>{busy === "poster" ? "Reading the poster. This takes a few seconds." : undefined}</Working>
      <input ref={poster} type="file" aria-label="Event poster" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        const form = new FormData();
        form.set("id", id); form.set("poster", await shrink(f));
        if (about.trim()) form.set("notes", about.trim());
        void run("poster", () => fillFromPoster(form), (d) => filled(d, "Couldn't read any blanks from that poster."));
      }} />
      {asks.length > 0 && <div role="status" className="rounded-control border-2 border-ink bg-surface p-3.5 text-sm"><b>Still needed</b><ul className="mt-1 grid list-disc gap-0.5 pl-4">{asks.map((a) => <li key={a}>{a}</li>)}</ul></div>}
      <Kept />
    </>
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
