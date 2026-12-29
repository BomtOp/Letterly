"use client";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { ArrowUp, Eye, Sparkles, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Checks, Kept, tellLearned, useAsk } from "../ai";
import { Attach, Attached, pack, useFiles } from "../files";
import { Spoken, VoiceButton } from "../voice";
import { Button } from "../ui/button";
import { Textarea } from "../ui/field";
import { Written } from "../written";
import { plain } from "@/engine/clean";
import type { DocContent, TemplateField, Values } from "@/engine/types";
import { BUILT_IN, isBuiltIn } from "@/engine/fields";
import { diffWords } from "@/engine/diff";
import { toMarkup } from "@/engine/markup";
import { watch } from "@/lib/watch";
import { cn } from "@/lib/utils";

export type Who = { recipient_id: string | null; recipient_to: string };
type Change = { content: DocContent | null; values: Values; to?: Who };
type Said = { n: number; mine: boolean; text: string; files?: string[]; missing?: string[]; check?: string[]; filled?: string[]; /** A page that is waiting, because the writer kept typing. */ next?: Change; /** How things were before. */ back?: Change; undone?: boolean; /** The page before and after, for showing what changed. */ page?: [string, string] };
const STARTS = ["Write the whole letter for me", "Put the details in a table", "Make it shorter and more formal"];
const WITH = ["Write the whole document from this", "Put what's in it in a table", "Add a summary of it to the letter"];

/** What was put in and taken out, word by word, so nobody has to find it by reading the whole page again. */
function Changes({ page: [before, after], name }: { page: [string, string]; name: (key: string) => string }) {
  const [open, setOpen] = useState(false);
  const tidy = (s: string) => s.replace(/\{\{([\w.]+)\}\}/g, (_, k: string) => `[${name(k)}]`).replace(/\*\*/g, "");
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-2 rounded-[11px] border-2 border-line px-2.5 py-1.5">
      <summary className="rounded-md text-[13px] font-bold">See what changed</summary>
      {open && <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed">{diffWords(tidy(before), tidy(after)).map((p, i) => p.kind === "same" ? <span key={i}>{p.text.length > 180 ? `${p.text.slice(0, 80)} … ${p.text.slice(-80)}` : p.text}</span>
        : p.kind === "add" ? <ins key={i} className="rounded-[3px] bg-field-say font-semibold decoration-2 underline-offset-2"><span className="sr-only">Added: </span>{p.text}</ins> : <del key={i} className="text-mute decoration-2"><span className="sr-only">Taken out: </span>{p.text}</del>)}</p>}
    </details>
  );
}

/** A conversation about the open document. Each answer can rewrite the page, and each can be taken back. */
export function Talk({ id, editor, fields, values, onValues, to, onTo, onSee }: { id: string; editor: Editor | null; fields: TemplateField[]; values: Values; onValues: (v: Values) => void; /** Who it is addressed to. */ to: Who; onTo: (to: Who) => void; onSee: () => void }) {
  const [wish, setWish] = useState(""), [said, setSaid] = useState<Said[]>([]);
  const files = useFiles(), { busy, run, written, setWritten } = useAsk();
  const box = useRef<HTMLTextAreaElement>(null), end = useRef<HTMLDivElement>(null), count = useRef(0), held = useRef(values), sent = useRef(to);
  useEffect(() => { held.current = values; sent.current = to; });
  useEffect(() => { if (said.length) end.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [said.length, busy]);
  const patch = (n: number, p: Partial<Said>) => setSaid((l) => l.map((s) => (s.n === n ? { ...s, ...p } : s)));
  const apply = (next: NonNullable<Said["next"]>): NonNullable<Said["back"]> => {
    const back = { content: next.content && plain(editor!.getJSON()), values: Object.fromEntries(Object.keys(next.values).map((k) => [k, held.current[k] ?? ""])), ...(next.to !== undefined ? { to: sent.current } : {}) };
    if (next.content) editor!.commands.setContent(next.content, { emitUpdate: true });
    if (Object.keys(next.values).length) onValues(next.values);
    if (next.to !== undefined) onTo(next.to);
    return back;
  };
  const go = (text = wish) => {
    const t = text.trim();
    if (!editor || busy || files.reading || (!t && !files.list.length)) return;
    const was = editor.state.doc, mine: Said = { n: ++count.current, mine: true, text: t || "Write the document from these files.", files: files.list.map((f) => f.name) };
    const before = said.slice(-10).map((s) => ({ mine: s.mine, text: s.text.slice(0, 4000) }));
    setSaid((l) => [...l, mine]); setWish("");
    let got = false;
    void run("talk", async () => watch("talk", await pack({ id, wish: t, content: plain(editor.getJSON()), values: held.current, before }, files.list), setWritten), (d) => {
      got = true;
      const next: Change = { content: d.content, values: d.values, ...(d.to && d.to !== sent.current.recipient_to ? { to: { recipient_id: null, recipient_to: d.to } } : {}) }, any = !!d.content || next.to !== undefined || Object.keys(d.values).length > 0, free = !d.content || editor.state.doc.eq(was);
      const filled = Object.keys(d.values).filter((k) => d.values[k] !== held.current[k]).map((k) => fields.find((f) => f.key === k)?.label ?? k).concat(next.to ? "To" : []);
      const n = ++count.current, put: Partial<Said> = any ? (free ? { back: apply(next) } : { next }) : {};
      setSaid((l) => [...l, { n, mine: false, page: d.content && free ? [toMarkup(plain(was.toJSON())), toMarkup(d.content)] : undefined, text: d.reply || "Done.", missing: d.missing, check: d.check, filled, ...put }]);
      tellLearned(d.learned);
    }).then(() => { if (!got) { setSaid((l) => l.filter((s) => s !== mine)); setWish((w) => w || t); } });
  };
  const undo = (s: Said) => { apply(s.back!); patch(s.n, { undone: true }); toast(s.back!.content ? "The page is back as it was" : "The answers are back as they were"); };
  const last = said.findLast((s) => s.back && !s.undone), on = !!busy;
  return (
    <section {...files.zone} aria-label="Ask the AI" className={cn("grid grid-cols-[minmax(0,1fr)] gap-3.5 border-b border-line px-5 py-5 transition-colors duration-100", files.over && "bg-field-say")}>
      <div><h3 className="flex items-center gap-2 text-[15px]"><Sparkles aria-hidden className="size-4" />Ask for anything</h3>
        <p className="mt-1 text-sm text-mute">It can write or change the whole letter, and read photos, PDFs, Word, Excel and PowerPoint files.</p></div>
      {said.length > 0 && <ol aria-label="Conversation" className="grid gap-3">{said.map((s) => (
        <li key={s.n} className={cn("max-w-[94%] rounded-[16px] border-2 border-ink px-3.5 py-2.5 text-sm animate-in fade-in slide-in-from-bottom-1 duration-200", s.mine ? "justify-self-end rounded-br-[4px] bg-field-ready" : "justify-self-start rounded-bl-[4px] bg-surface")}>
          <span className="sr-only">{s.mine ? "You: " : "Letterly: "}</span><p className="whitespace-pre-wrap break-words font-medium">{s.text}</p>
          {!!s.files?.length && <p className="mt-1 break-words text-[13px]">With {s.files.join(", ")}</p>}
          {!!s.filled?.length && <p className="mt-1.5 text-[13px]"><b>Filled in:</b> {s.filled.join(", ")}</p>}
          {!!s.check?.length && <div className="mt-2"><Checks notes={s.check} /></div>}
          {!!s.missing?.length && <><p className="mt-1.5 text-[13px] font-bold">Still needed</p><ul className="grid list-disc gap-0.5 pl-4 text-[13px]">{s.missing.map((m) => <li key={m}>{m}</li>)}</ul></>}
          {s.next && <><p className="mt-1.5 text-[13px] font-semibold">You changed the page while it was writing, so nothing was replaced.</p><Button size="sm" variant="solid" className="mt-2" onClick={() => { const back = apply(s.next!); patch(s.n, { back, next: undefined }); }}>Use its version</Button></>}
          {s.page && !s.undone && <Changes page={s.page} name={(k) => fields.find((f) => f.key === k)?.label ?? (isBuiltIn(k) ? BUILT_IN[k] : k)} />}
          {s.undone ? <p className="mt-1.5 text-[13px] text-mute">Taken back</p> : s === last && !on && <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" onClick={() => undo(s)}><Undo2 aria-hidden />Take it back</Button><Button size="sm" className="lg:hidden" onClick={onSee}><Eye aria-hidden />See the page</Button></div>}
        </li>))}</ol>}
      <p role="status" className={on ? "flex items-center gap-2 text-sm font-semibold" : "sr-only"}>{on && <><Sparkles aria-hidden className="size-4 motion-safe:animate-pulse" />{files.list.length ? "Reading your files and writing. This can take half a minute." : "Working on it. A whole letter can take half a minute."}</>}</p>
      <Written text={written} />
      <div ref={end} />
      <form className="grid gap-2.5" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <Attached files={files} disabled={on} />
        <Textarea ref={box} aria-label="What you'd like" value={wish} onChange={(e) => setWish(e.target.value)} rows={3} maxLength={4000} placeholder={files.list.length ? "Say what to do with it" : "Write it for a two-day web workshop on 21 and 22 August, with a table of the sessions"} className="field-sizing-content max-h-60"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); go(); } }} />
        {!wish && !on && (!said.length || files.list.length > 0) && <ul aria-label="Examples" className="flex flex-wrap gap-1.5">{(files.list.length ? WITH : STARTS).map((x) => <li key={x}><button type="button" onClick={() => { setWish(x); box.current?.focus(); }} className="rounded-[11px] border-2 border-ink bg-surface px-2.5 py-1 text-left text-[13px] font-semibold hover:bg-sand-soft">{x}</button></li>)}</ul>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Attach files={files} disabled={on} />
            <VoiceButton disabled={on} onText={(spoken) => setWish((w) => (w.trim() ? `${w.trim()} ${spoken}` : spoken))} />
          </div>
          <Button type="submit" size="sm" variant="solid" busy={on} disabled={files.reading || !editor || (!wish.trim() && !files.list.length)}>{!on && <ArrowUp aria-hidden />}Send</Button>
        </div>
      </form>
      <Kept />
      <Spoken />
    </section>
  );
}
