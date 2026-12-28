"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { Bold, FileText, Heading1, Heading2, Image as Photo, Italic, List, ListOrdered, LoaderCircle, Minus, Signature, Sparkles, SquareDashed, Table as TableIcon, Underline } from "lucide-react";
import { toast } from "sonner";
import { BUILT_IN } from "@/engine/fields";
import { parseMarkup, toMarkup } from "@/engine/markup";
import type { Node, TemplateField } from "@/engine/types";
import { editText } from "@/lib/actions/ai";
import { cn } from "@/lib/utils";

type Pos = { top: number; left: number };
type Trigger = { kind: "slash" | "blank"; from: number; to: number; query: string; pos: Pos };

export function FloatingMenus({ editor, fields, ai, onPhoto, onSigns }: {
  editor: Editor | null; fields: TemplateField[]; ai: boolean; onPhoto?: () => void; onSigns?: () => void;
}) {
  const [bubble, setBubble] = useState<Pos | null>(null);
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  const [idx, setIdx] = useState(0);
  const [busy, setBusy] = useState("");
  const triggerRef = useRef<Trigger | null>(null);
  triggerRef.current = trigger;

  const slashItems = useMemo(() => [
    { id: "h1", label: "Title", icon: Heading1, run: (e: Editor) => e.chain().focus().setHeading({ level: 1 }).run() },
    { id: "h2", label: "Heading", icon: Heading2, run: (e: Editor) => e.chain().focus().setHeading({ level: 2 }).run() },
    { id: "ul", label: "Bulleted list", icon: List, run: (e: Editor) => e.chain().focus().toggleBulletList().run() },
    { id: "ol", label: "Numbered list", icon: ListOrdered, run: (e: Editor) => e.chain().focus().toggleOrderedList().run() },
    { id: "table", label: "Table (3×3)", icon: TableIcon, run: (e: Editor) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
    ...(onPhoto ? [{ id: "photo", label: "Photographs", icon: Photo, run: () => onPhoto() }] : []),
    { id: "break", label: "Page break", icon: FileText, run: (e: Editor) => e.chain().focus().insertContent([{ type: "pageBreak" }, { type: "paragraph" }]).run() },
    { id: "signs", label: "Signatures", icon: Signature, run: (e: Editor) => { onSigns?.(); e.chain().focus().insertContent({ type: "signatures", attrs: { align: "left" } }).run(); } },
    { id: "hr", label: "Divider line", icon: Minus, run: (e: Editor) => e.chain().focus().setHorizontalRule().run() },
  ], [onPhoto, onSigns]);

  const blankItems = useMemo(() => [
    ...fields.map((f) => ({ id: f.key, label: f.label, sub: `{{${f.key}}}` })),
    ...Object.entries(BUILT_IN).map(([k, label]) => ({ id: k, label, sub: `{{${k}}}` })),
  ], [fields]);

  const items = useMemo(() => {
    if (!trigger) return [];
    const q = trigger.query.toLowerCase();
    if (trigger.kind === "slash") return slashItems.filter((i) => i.label.toLowerCase().includes(q));
    return blankItems.filter((i) => i.label.toLowerCase().includes(q) || i.id.toLowerCase().includes(q)).slice(0, 10);
  }, [trigger, slashItems, blankItems]);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const idxRef = useRef(idx);
  idxRef.current = idx;

  const applyItem = (i: number) => {
    const tr = triggerRef.current;
    const item = itemsRef.current[i];
    if (!editor || !tr || !item) return;
    editor.chain().focus().deleteRange({ from: tr.from, to: tr.to }).run();
    if (tr.kind === "slash" && "run" in item) item.run(editor);
    else editor.chain().focus().insertContent({ type: "field", attrs: { key: item.id } }).run();
    setTrigger(null);
  };

  useEffect(() => {
    if (!editor) return;
    const update = () => {
      const { selection, doc } = editor.state;
      // 1. Bubble menu on non-empty text selection
      if (!selection.empty && !(selection instanceof NodeSelection) && doc.textBetween(selection.from, selection.to, " ").trim().length > 0) {
        try {
          const a = editor.view.coordsAtPos(selection.from);
          const b = editor.view.coordsAtPos(selection.to);
          const left = Math.max(16, Math.min(window.innerWidth - 260, (a.left + b.right) / 2));
          const top = Math.max(56, Math.min(a.top, b.top) - 48);
          setBubble({ top, left });
        } catch { setBubble(null); }
        setTrigger(null);
        return;
      }
      setBubble(null);

      // 2. Slash `/` or blank `{{` trigger at collapsed caret
      if (!selection.empty || !editor.isFocused) { setTrigger(null); return; }
      const { $from } = selection;
      const before = $from.parent.textBetween(0, $from.parentOffset, "\n", "\0");
      const blankMatch = /\{\{([a-z0-9_.\s-]{0,30})$/i.exec(before);
      const slashMatch = !blankMatch ? /(?:^|\s)\/([a-z0-9\s-]{0,20})$/i.exec(before) : null;
      const match = blankMatch ?? slashMatch;
      if (!match) { setTrigger(null); return; }
      const token = blankMatch ? match[0] : `/${match[1]}`;
      const from = selection.from - token.length;
      try {
        const c = editor.view.coordsAtPos(selection.from);
        setTrigger({
          kind: blankMatch ? "blank" : "slash",
          from,
          to: selection.from,
          query: match[1].trim(),
          pos: { top: Math.min(window.innerHeight - 280, c.bottom + 6), left: Math.max(16, Math.min(window.innerWidth - 272, c.left)) },
        });
        setIdx(0);
      } catch { setTrigger(null); }
    };

    const onKey = (e: KeyboardEvent) => {
      if (!triggerRef.current || !itemsRef.current.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setIdx((n) => (n + 1) % itemsRef.current.length); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((n) => (n - 1 + itemsRef.current.length) % itemsRef.current.length); }
      else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); applyItem(idxRef.current); }
      else if (e.key === "Escape") { e.preventDefault(); setTrigger(null); }
    };

    const dom = editor.view.dom;
    editor.on("selectionUpdate", update);
    editor.on("update", update);
    editor.on("blur", () => { setTimeout(() => { setBubble(null); setTrigger(null); }, 160); });
    dom.addEventListener("keydown", onKey, true);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("update", update);
      dom.removeEventListener("keydown", onKey, true);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  const rewrite = async (how: "grammar" | "formal" | "shorter") => {
    if (!editor || busy) return;
    const { from, to } = editor.state.selection;
    const slice = editor.state.doc.slice(from, to).toJSON() as { content?: Node[] };
    const nodes = slice.content ?? [];
    const blocks = nodes.every((n) => ["text", "field", "hardBreak"].includes(n.type)) ? [{ type: "paragraph", content: nodes }] : nodes;
    setBusy(how);
    const r = await editText({ text: toMarkup({ type: "doc", content: blocks }), how });
    setBusy("");
    if (!r.ok) { toast.error(r.error); return; }
    const got = parseMarkup(r.data, fields, true).content;
    const inline = blocks.length === 1 && got.length === 1 && got[0].type === "paragraph";
    editor.chain().focus().insertContentAt({ from, to }, inline ? got[0].content ?? [] : got).run();
    toast("Rewritten", { action: { label: "Undo", onClick: () => editor.chain().focus().undo().run() } });
  };

  if (!editor) return null;
  const c = () => editor.chain().focus();
  const btn = (on: boolean) => cn("grid size-7.5 place-items-center rounded-lg text-ink-soft hover:bg-sunk [&_svg]:size-4", on && "bg-sunk text-ink");

  return (
    <>
      {bubble && (
        <div
          role="toolbar"
          aria-label="Selection formatting"
          onMouseDown={(e) => e.preventDefault()}
          className="fixed z-50 flex -translate-x-1/2 items-center gap-0.5 rounded-control border border-ink/15 bg-surface p-1 shadow-float"
          style={{ top: bubble.top, left: bubble.left }}
        >
          <button type="button" aria-label="Bold" className={btn(editor.isActive("bold"))} onClick={() => c().toggleBold().run()}><Bold /></button>
          <button type="button" aria-label="Italic" className={btn(editor.isActive("italic"))} onClick={() => c().toggleItalic().run()}><Italic /></button>
          <button type="button" aria-label="Underline" className={btn(editor.isActive("underline"))} onClick={() => c().toggleUnderline().run()}><Underline /></button>
          {ai && (
            <>
              <span className="mx-1 h-4 w-px bg-line" />
              <Sparkles className="mx-1 size-3.5 text-mute" />
              {([["formal", "Formal"], ["shorter", "Shorter"], ["grammar", "Grammar"]] as const).map(([how, label]) => (
                <button
                  key={how}
                  type="button"
                  disabled={!!busy}
                  onClick={() => void rewrite(how)}
                  className="flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ink hover:bg-sand-soft disabled:opacity-40"
                >
                  {busy === how && <LoaderCircle className="size-3 animate-spin" />}
                  {label}
                </button>
              ))}
            </>
          )}
        </div>
      )}

      {trigger && items.length > 0 && (
        <div
          role="listbox"
          aria-label={trigger.kind === "slash" ? "Insert block" : "Insert blank"}
          onMouseDown={(e) => e.preventDefault()}
          className="fixed z-50 w-64 overflow-hidden rounded-control border border-ink/15 bg-surface p-1 shadow-float"
          style={{ top: trigger.pos.top, left: trigger.pos.left }}
        >
          <p className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-mute">
            {trigger.kind === "slash" ? "Insert" : "Insert blank"}
          </p>
          <div className="max-h-60 overflow-y-auto">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={i === idx}
                onMouseEnter={() => setIdx(i)}
                onClick={() => applyItem(i)}
                className={cn("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm font-semibold", i === idx ? "bg-sand-soft text-ink" : "text-ink-soft hover:bg-sunk")}
              >
                {"icon" in item ? <item.icon className="size-4 shrink-0 text-mute" /> : <SquareDashed className="size-4 shrink-0 text-mute" />}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {"sub" in item && <span className="truncate font-mono text-[11px] font-normal text-mute">{item.sub}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
