"use client";
import { useRef } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, ChevronDown, Columns3, Image as Photo, Italic, List, ListOrdered, Merge, Plus, Redo2, Rows3, Signature, Sparkles, SpellCheck, Split, SquareDashed, TextQuote, Table as TableIcon, Trash2, Underline, Undo2, FileText } from "lucide-react";
import { HOWS, usePassage } from "../ai";
import { Tip } from "../ui/bits";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { parseMarkup } from "@/engine/markup";
import { SNIPPETS } from "./snippets";
import { BUILT_IN } from "@/engine/fields";
import type { TemplateField } from "@/engine/types";
import { PICTURES } from "@/lib/heic";
import { cn } from "@/lib/utils";

export const B = ({ label, on, children, ...p }: { label: string; on?: boolean } & React.ComponentProps<"button">) => (
  <Tip label={label}><button type="button" aria-label={label} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} className={cn("grid size-8.5 shrink-0 place-items-center rounded-[9px] text-ink-soft transition-colors duration-75 hover:bg-sand-soft disabled:opacity-35 [&_svg]:size-[18px]", on && "bg-sand text-ink shadow-[inset_0_0_0_2px_var(--ink)] hover:bg-sand")} {...p}>{children}</button></Tip>
);
export const Line = () => <span className="mx-1 h-5 w-px shrink-0 bg-line" />;
export const drop = "flex h-8.5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] px-2.5 text-sm font-semibold hover:bg-sand-soft [&_svg]:size-4";

export function Toolbar({ editor, fields, onPhoto, onSign, onAlign, onCheck }: { /** Given when AI help is on. */ onCheck?: () => void; /** Lines up the chosen photograph. */ onAlign?: (a: "left" | "center" | "right") => void; editor: Editor | null; fields: TemplateField[]; onPhoto?: (files: File[]) => void; onSign?: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const passage = usePassage(editor, fields);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => e && {
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), h1: e.isActive("heading", { level: 1 }), h2: e.isActive("heading", { level: 2 }),
      ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), table: e.isActive("table"), undo: e.can().undo(), redo: e.can().redo(),
      align: (["left", "center", "right"] as const).find((a) => e.isActive({ textAlign: a })) ?? "justify",
      block: e.state.selection instanceof NodeSelection && !e.state.selection.node.isInline ? e.state.selection.node.type.name : "", signs: e.getAttributes("signatures").align as string | undefined,
      canMerge: e.can().mergeCells(),
      canSplit: e.can().splitCell(),
      picked: !e.state.selection.empty && e.state.doc.textBetween(e.state.selection.from, e.state.selection.to, " ").trim().length > 1,
    },
  });
  if (!editor || !s) return <div className="h-12 border-b border-line bg-surface" />;
  const c = () => editor.chain().focus();
  const Align = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify }[s.align as "left" | "center" | "right" | "justify"];
  return (
    <div role="toolbar" aria-label="Formatting" className="flex h-12 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line bg-surface px-3 [scrollbar-width:none]">
      <B label="Undo" disabled={!s.undo} onClick={() => c().undo().run()}><Undo2 /></B><B label="Redo" disabled={!s.redo} onClick={() => c().redo().run()}><Redo2 /></B><Line />
      <Menu align="start" trigger={<button className={cn(drop, "w-28 justify-between")}>{s.h1 ? "Title" : s.h2 ? "Heading" : "Text"}<ChevronDown /></button>}>
        <MenuItem onSelect={() => c().setParagraph().run()}>Text</MenuItem>
        <MenuItem className="font-bold" onSelect={() => c().setHeading({ level: 2 }).run()}>Heading</MenuItem>
        <MenuItem className="text-lg font-bold" onSelect={() => c().setHeading({ level: 1 }).run()}>Title</MenuItem>
      </Menu><Line />
      <B label="Bold" on={s.bold} onClick={() => c().toggleBold().run()}><Bold /></B><B label="Italic" on={s.italic} onClick={() => c().toggleItalic().run()}><Italic /></B><B label="Underline" on={s.underline} onClick={() => c().toggleUnderline().run()}><Underline /></B><Line />
      <Menu align="start" trigger={<button aria-label="Alignment" className={cn(drop, "px-2")}><Align className="!size-[18px]" /><ChevronDown /></button>}>
        {([["left", "Left", AlignLeft], ["center", "Centre", AlignCenter], ["right", "Right", AlignRight], ["justify", "Justified", AlignJustify]] as const).map(([v, label, I]) => <MenuItem key={v} onSelect={() => s.block === "photo" ? onAlign?.(v === "justify" ? "center" : v) : (v === "justify" ? c().unsetTextAlign() : c().setTextAlign(v)).run()}><I />{label}</MenuItem>)}
      </Menu>
      <B label="Bulleted list" on={s.ul} onClick={() => c().toggleBulletList().run()}><List /></B><B label="Numbered list" on={s.ol} onClick={() => c().toggleOrderedList().run()}><ListOrdered /></B><Line />
      <Menu align="start" trigger={<button className={drop}><Plus />Insert</button>}>
        <MenuItem onSelect={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon />Table</MenuItem>
        {onPhoto && <MenuItem onSelect={() => file.current?.click()}><Photo />Photographs</MenuItem>}
        <MenuItem onSelect={() => c().insertContent([{ type: "pageBreak" }, { type: "paragraph" }]).run()}><FileText />Page break</MenuItem>
        {onSign && <MenuItem onSelect={onSign}><Signature />My name and signature</MenuItem>}
        <MenuItem onSelect={() => c().insertContent({ type: "signatures", attrs: { align: "left" } }).run()}><Signature />Space for others to sign</MenuItem>
        <MenuLine />
        {SNIPPETS.map((x) => <MenuItem key={x.id} onSelect={() => c().insertContent(parseMarkup(x.body, fields, true).content).run()}><TextQuote />{x.title}</MenuItem>)}
      </Menu>
      <Menu align="start" trigger={<button className={drop}><SquareDashed />Blank</button>}>
        <div className="max-h-80 overflow-y-auto">
          {fields.map((f) => <MenuItem key={f.key} onSelect={() => c().insertContent({ type: "field", attrs: { key: f.key } }).run()}>{f.label}</MenuItem>)}
          {fields.length > 0 && <MenuLine />}
          {Object.entries(BUILT_IN).map(([k, label]) => <MenuItem key={k} onSelect={() => c().insertContent({ type: "field", attrs: { key: k } }).run()}>{label}</MenuItem>)}
        </div>
      </Menu>
      {onCheck && <><Line /><Menu align="start" trigger={<button aria-busy={!!passage.busy || undefined} className={cn(drop, "border-2 border-ink bg-field-say font-bold")}><Sparkles aria-hidden />AI help<ChevronDown aria-hidden /></button>}>
        {!s.picked && <p className="max-w-60 px-3 py-2 text-sm text-mute">Select some words on the page to change just those.</p>}
        {HOWS.map(([how, label]) => <MenuItem key={how} disabled={!s.picked || !!passage.busy} onSelect={() => passage.change(how)}>{label}</MenuItem>)}
        <MenuLine />
        <MenuItem onSelect={onCheck}><SpellCheck />Check the whole letter</MenuItem>
      </Menu></>}
      {s.table && <><Line /><Menu align="start" trigger={<button className={drop}><TableIcon />Table<ChevronDown /></button>}>
        <MenuItem onSelect={() => c().addRowBefore().run()}><Rows3 />Add a row above</MenuItem>
        <MenuItem onSelect={() => c().addRowAfter().run()}><Rows3 />Add a row below</MenuItem>
        <MenuItem onSelect={() => c().addColumnBefore().run()}><Columns3 />Add a column to the left</MenuItem>
        <MenuItem onSelect={() => c().addColumnAfter().run()}><Columns3 />Add a column to the right</MenuItem>
        <MenuItem onSelect={() => c().toggleHeaderRow().run()}><Bold />Bold first row</MenuItem>
        {(s.canMerge || s.canSplit) && <MenuLine />}
        {s.canMerge && <MenuItem onSelect={() => c().mergeCells().run()}><Merge />Merge cells</MenuItem>}
        {s.canSplit && <MenuItem onSelect={() => c().splitCell().run()}><Split />Split cell</MenuItem>}
        <MenuLine />
        <MenuItem danger onSelect={() => c().deleteRow().run()}><Trash2 />Delete row</MenuItem><MenuItem danger onSelect={() => c().deleteColumn().run()}><Trash2 />Delete column</MenuItem><MenuItem danger onSelect={() => c().deleteTable().run()}><Trash2 />Delete table</MenuItem>
      </Menu></>}
      {s.block === "signatures" && <><Line /><Menu align="start" trigger={<button className={drop}><Signature />Place<ChevronDown /></button>}>
        {([["left", "On the left"], ["center", "In the centre"], ["right", "On the right"], ["spread", "Across the page"]] as const).map(([v, l]) => <MenuItem key={v} onSelect={() => c().updateAttributes("signatures", { align: v }).run()}>{l}</MenuItem>)}
      </Menu></>}
      {s.block && s.block !== "photo" && <B label="Remove" onClick={() => c().deleteSelection().run()}><Trash2 /></B>}
      <input ref={file} type="file" accept={PICTURES} multiple hidden onChange={(e) => { onPhoto?.([...(e.target.files ?? [])]); e.target.value = ""; }} />
    </div>
  );
}
