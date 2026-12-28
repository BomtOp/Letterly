"use client";
import { useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { toast } from "sonner";
import { ImagePlus, Sparkles } from "lucide-react";
import { Section } from "./layout-panel";
import { Button } from "../ui/button";
import { Field, Input, Textarea } from "../ui/field";
import { plain } from "@/engine/clean";
import { parseMarkup, toMarkup } from "@/engine/markup";
import type { Node, TemplateField, Values } from "@/engine/types";
import { editText, fillBlanks, fillFromPoster, suggestSubjects, writeLetter } from "@/lib/actions/ai";
import { shrink } from "@/lib/shrink";

export function WritePanel({ id, editor, fields, onValues, ready }: { id: string; editor: Editor | null; fields: TemplateField[]; onValues: (v: Values) => void; ready: boolean }) {
  const [about, setAbout] = useState("");
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState("");
  const [asks, setAsks] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const posterInput = useRef<HTMLInputElement>(null);
  const picked = useEditorState({ editor, selector: ({ editor: e }) => (e ? !e.state.selection.empty && e.state.doc.textBetween(e.state.selection.from, e.state.selection.to, " ").trim().length > 1 : false) });
  if (!ready) return (
    <div className="p-6"><Sparkles className="mb-3 size-6 text-mute" /><h3 className="text-lg">AI writing is off</h3><p className="mt-1.5 text-mute">It needs an OpenAI key, which whoever runs letterly adds on the server. Everything else works without it.</p></div>
  );
  const run = async <T,>(name: string, go: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, then: (d: T) => void) => {
    setBusy(name);
    const r = await go();
    setBusy("");
    if (r.ok) then(r.data); else toast.error(r.error);
  };
  const undo = { label: "Undo", onClick: () => editor?.chain().focus().undo().run() };
  const json = () => plain(editor!.getJSON());
  const passage = (how: Parameters<typeof editText>[0]["how"]) => {
    const { from, to } = editor!.state.selection;
    const slice = editor!.state.doc.slice(from, to).toJSON() as { content?: Node[] };
    const nodes = slice.content ?? [];
    const blocks = nodes.every((n) => ["text", "field", "hardBreak"].includes(n.type)) ? [{ type: "paragraph", content: nodes }] : nodes;
    void run(how, () => editText({ text: toMarkup({ type: "doc", content: blocks }), how, wish: how === "ask" ? wish : undefined }), (text) => {
      const got = parseMarkup(text, fields, true).content;
      const inline = blocks.length === 1 && got.length === 1 && got[0].type === "paragraph";
      editor!.chain().focus().insertContentAt({ from, to }, inline ? got[0].content ?? [] : got).run();
      setWish(""); toast("Rewritten", { action: undo });
    });
  };
  const putSubject = (s: string) => {
    let at: { from: number; to: number } | null = null;
    editor!.state.doc.forEach((n, pos) => { if (!at && /^\s*subject\s*:/i.test(n.textContent)) at = { from: pos + 1, to: pos + n.nodeSize - 1 }; });
    if (!at) return void toast.error("This document has no line that starts with Subject:");
    editor!.chain().focus().insertContentAt(at, parseMarkup(`**Subject: ${s.replace(/\*/g, "")}**`, fields, true).content[0].content ?? []).run();
    toast("Subject changed", { action: undo });
  };
  return (
    <>
      <Section title="Describe what you need">
        <Textarea aria-label="Describe what you need" value={about} onChange={(e) => setAbout(e.target.value)} rows={5} maxLength={4000} placeholder="We're running a two-day web workshop on 21 and 22 August in Seminar Hall 2, about 60 students, 10 to 4. We need the projector and OD for volunteers." />
        <div className="flex flex-wrap gap-2">
          {fields.length > 0 && <Button variant="solid" size="sm" busy={busy === "fill"} disabled={!!busy || about.trim().length < 8} onClick={() => run("fill", () => fillBlanks({ id, description: about }), (d) => { onValues(d.values); setAsks(d.missing); const n = Object.keys(d.values).length; toast(n ? `Filled ${n} ${n === 1 ? "blank" : "blanks"}. Read them before you send it.` : "Nothing in that matched a blank."); })}>Fill in the blanks</Button>}
          {fields.length > 0 && <Button size="sm" busy={busy === "poster"} disabled={!!busy} onClick={() => posterInput.current?.click()}><ImagePlus />Read from poster</Button>}
          <Button size="sm" busy={busy === "write"} disabled={!!busy || about.trim().length < 8} onClick={() => run("write", () => writeLetter({ id, description: about, content: json() }), (d) => { editor!.commands.setContent(d.content, { emitUpdate: true }); setAsks(d.missing); toast("Written. Check every fact before you send it.", { action: undo }); })}>Rewrite the whole letter</Button>
        </div>
        <input ref={posterInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const form = new FormData();
          form.set("id", id);
          form.set("poster", await shrink(f));
          if (about.trim()) form.set("notes", about.trim());
          void run("poster", () => fillFromPoster(form), (d) => {
            onValues(d.values); setAsks(d.missing);
            const n = Object.keys(d.values).length;
            toast(n ? `Read ${n} ${n === 1 ? "detail" : "details"} from the poster.` : "Couldn't read any blanks from that poster.");
          });
        }} />
        {asks.length > 0 && <div className="rounded-control bg-sand-soft p-3.5 text-sm"><b>Still needed</b><ul className="mt-1 grid list-disc gap-0.5 pl-4">{asks.map((a) => <li key={a}>{a}</li>)}</ul></div>}
      </Section>
      <Section title="Selected text">
        {!picked && <p className="-mt-1.5 text-sm text-mute">Select a sentence or paragraph on the page to change it.</p>}
        <div className="flex flex-wrap gap-2">{([["grammar", "Fix grammar"], ["formal", "More formal"], ["clearer", "Clearer"], ["shorter", "Shorter"]] as const).map(([how, l]) => <Button key={how} size="sm" busy={busy === how} disabled={!!busy || !picked} onMouseDown={(e) => e.preventDefault()} onClick={() => passage(how)}>{l}</Button>)}</div>
        <Field label="Or say what to change">{(p) => <div className="flex gap-2"><Input {...p} value={wish} maxLength={500} onChange={(e) => setWish(e.target.value)} placeholder="Mention that attendance is needed" /><Button busy={busy === "ask"} disabled={!!busy || !picked || !wish.trim()} onClick={() => passage("ask")}>Change</Button></div>}</Field>
      </Section>
      <Section title="Subject line">
        {subjects.length > 0 && <ul className="grid gap-2">{subjects.map((s) => <li key={s}><button onClick={() => putSubject(s)} className="w-full rounded-control border-2 border-ink px-3 py-2.5 text-left text-sm font-medium hover:border-ink">{s}</button></li>)}</ul>}
        <Button size="sm" className="justify-self-start" busy={busy === "subjects"} disabled={!!busy} onClick={() => run("subjects", () => suggestSubjects({ id, content: json() }), setSubjects)}>{subjects.length ? "Suggest others" : "Suggest three"}</Button>
      </Section>
      <p className="px-5 py-4 text-[13px] leading-snug text-mute">Names, roll numbers and contacts stay as blanks and aren&rsquo;t sent. The writer never makes up facts on purpose, but read everything before you submit.</p>
    </>
  );
}
