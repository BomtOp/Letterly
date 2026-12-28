"use client";
import { useEffect, useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { toast } from "sonner";
import { CircleCheck, Sparkles, SpellCheck } from "lucide-react";
import { Section } from "./layout-panel";
import { Describe, HOWS, tellLearned, useAsk, usePassage, Working } from "../ai";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { plain } from "@/engine/clean";
import { parseMarkup } from "@/engine/markup";
import type { TemplateField, Values } from "@/engine/types";
import { checkLetter, suggestSubjects, writeLetter, type Note } from "@/lib/actions/ai";

/** Where these words are on the page, if they stand together in one block. */
function find(editor: Editor, words: string) {
  let at: { from: number; to: number } | null = null;
  editor.state.doc.descendants((n, pos) => {
    if (at || !n.isTextblock) return !at;
    const i = n.textBetween(0, n.content.size, undefined, "\ufffc").indexOf(words);
    if (i >= 0) at = { from: pos + 1 + i, to: pos + 1 + i + words.length };
    return false;
  });
  return at as { from: number; to: number } | null;
}

export function WritePanel({ id, editor, fields, values, onValues, onShow, ready, check, left }: {
  id: string; editor: Editor | null; fields: TemplateField[]; values: Values; onValues: (v: Values) => void; /** Take the writer to an answer. */ onShow: (key: string) => void; ready: boolean; /** Goes up each time somebody asks for a check from elsewhere. */ check: number; /** What still has to be filled in. */ left: string[];
}) {
  const [wish, setWish] = useState("");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [found, setFound] = useState<{ verdict: string; notes: Note[] } | null>(null);
  const { busy, run } = useAsk(), passage = usePassage(editor, fields);
  const picked = useEditorState({ editor, selector: ({ editor: e }) => (e ? !e.state.selection.empty && e.state.doc.textBetween(e.state.selection.from, e.state.selection.to, " ").trim().length > 1 : false) });
  const json = () => plain(editor!.getJSON());
  const look = () => { setFound(null); void run("check", () => checkLetter({ id, content: json(), values }), setFound); };
  const asked = useRef(0), again = useRef(look);
  useEffect(() => { again.current = look; });
  useEffect(() => { if (ready && editor && check > asked.current) { asked.current = check; again.current(); } }, [check, ready, editor]);
  if (!ready) return (
    <div className="p-6"><Sparkles aria-hidden className="mb-3 size-6 text-mute" /><h3 className="text-lg">AI help is off</h3><p className="mt-1.5 text-mute">It needs a key, which whoever runs letterly adds on the server. Everything else works without it.</p></div>
  );
  const undo = { label: "Undo", onClick: () => editor?.chain().focus().undo().run() };
  const done = (n: Note) => setFound((f) => f && { ...f, notes: f.notes.filter((x) => x !== n) });
  const fix = (n: Note) => {
    if (n.where !== "page") {
      const was = values[n.where] ?? "";
      if (!was.includes(n.quote)) return void toast.error("Those words have changed since the check. Check it again.");
      onValues({ [n.where]: was.replace(n.quote, () => n.fix) });
      toast("Changed", { action: { label: "Undo", onClick: () => onValues({ [n.where]: was }) } });
    } else {
      const at = find(editor!, n.quote);
      if (!at) return void toast.error("Those words can't be changed from here. Edit them on the page.");
      editor!.chain().focus().command(({ tr }) => { tr.insertText(n.fix, at.from, at.to); return true; }).run();
      toast("Changed", { action: undo });
    }
    done(n);
  };
  const show = (n: Note) => {
    if (n.where !== "page") return onShow(n.where);
    const at = n.quote && find(editor!, n.quote);
    if (at) editor!.chain().focus().setTextSelection(at).scrollIntoView().run();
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
      <Section title="Describe it">
        <Describe id={id} fields={fields} onValues={onValues}>
          {(about, going, go, needs) => <Button size="sm" busy={going === "write"} disabled={!!going || about.trim().length < 8} onClick={() => go("write", () => writeLetter({ id, description: about, content: json() }), (d) => { editor!.commands.setContent(d.content, { emitUpdate: true }); needs(d.missing); toast("Written. Check every fact before you send it.", { action: undo }); tellLearned(d.learned); })}>Rewrite the whole letter</Button>}
        </Describe>
      </Section>
      <Section title="Check it">
        <p className="-mt-1.5 text-sm text-mute">Finds mistakes, clashing dates and anything the reader would miss.</p>
        <Button size="sm" className="justify-self-start" busy={busy === "check"} disabled={!!busy} onClick={look}>{busy !== "check" && <SpellCheck aria-hidden />}{found ? "Check again" : "Check my letter"}</Button>
        <Working on={busy === "check"}>Reading your letter. This takes a few seconds.</Working>
        <div aria-live="polite">{found && <>
          <p className="flex gap-2 text-sm font-semibold">{!found.notes.length && !left.length && <CircleCheck aria-hidden className="size-5 shrink-0" />}{!left.length ? found.verdict : found.notes.length ? "Fix these, then fill in what's left." : "The wording is fine, but it isn't finished."}</p>
          {left.length > 0 && <p className="mt-1 text-sm">Still to fill in: {left.join(", ")}.</p>}
          {found.notes.length > 0 && <ol className="mt-3 grid gap-2.5">{found.notes.map((n, i) => (
            <li key={i} className="rounded-control border-2 border-ink p-3 text-sm">
              <p className="font-semibold">{n.problem}</p>
              {n.quote && <p className="mt-1.5 break-words"><del className="text-mute decoration-ink">{n.quote}</del>{n.fix && <> <ins className="bg-sand-soft font-semibold no-underline"><span className="sr-only">becomes </span>{n.fix}</ins></>}</p>}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {n.quote && n.fix && <Button size="sm" variant="solid" onClick={() => fix(n)}>Change it</Button>}
                {(n.quote || n.where !== "page") && <Button size="sm" onClick={() => show(n)}>Show me</Button>}
                <Button size="sm" variant="ghost" onClick={() => done(n)}>Leave it</Button>
              </div>
            </li>))}</ol>}
        </>}</div>
      </Section>
      <Section title="Selected text">
        <p className="-mt-1.5 text-sm text-mute">{picked ? "Changes only the words you selected." : "Select a sentence or paragraph on the page to change it."}</p>
        <div className="flex flex-wrap gap-2">{HOWS.map(([how, l]) => <Button key={how} size="sm" busy={passage.busy === how} disabled={!!passage.busy || !picked} onMouseDown={(e) => e.preventDefault()} onClick={() => passage.change(how)}>{l}</Button>)}</div>
        <Field label="Or say what to change">{(p) => <div className="flex gap-2"><Input {...p} value={wish} maxLength={500} onChange={(e) => setWish(e.target.value)} placeholder="Mention that attendance is needed" /><Button busy={passage.busy === "ask"} disabled={!!passage.busy || !picked || !wish.trim()} onClick={() => passage.change("ask", wish, () => setWish(""))}>Change</Button></div>}</Field>
      </Section>
      <Section title="Subject line">
        {subjects.length > 0 && <ul className="grid gap-2">{subjects.map((s) => <li key={s}><button onClick={() => putSubject(s)} className="w-full rounded-control border-2 border-ink px-3 py-2.5 text-left text-sm font-medium hover:bg-sand-soft">{s}</button></li>)}</ul>}
        <Button size="sm" className="justify-self-start" busy={busy === "subjects"} disabled={!!busy} onClick={() => run("subjects", () => suggestSubjects({ id, content: json() }), setSubjects)}>{subjects.length ? "Suggest others" : "Suggest three"}</Button>
      </Section>
    </>
  );
}
