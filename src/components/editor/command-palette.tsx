"use client";
import { useEffect } from "react";
import { Command } from "cmdk";
import type { Editor } from "@tiptap/react";
import { Download, FileText, FileType2, History, Image as Photo, Minimize2, PanelsTopLeft, Printer, Search, Send, Signature, Sparkles, SquareDashed, Stamp, Table as TableIcon, TextCursorInput } from "lucide-react";
import { BUILT_IN } from "@/engine/fields";
import type { TemplateField } from "@/engine/types";

export function CommandPalette({ open, onOpenChange, editor, fields, pages, watermark, needReviewer, onDownload, onSend, onFitOnePage, onToggleWatermark, onPhoto, onSigns, onNextBlank, onTab }: {
  open: boolean; onOpenChange: (o: boolean) => void; editor: Editor | null; fields: TemplateField[]; pages: number; watermark: boolean; needReviewer: boolean;
  onDownload: (k: "pdf" | "docx" | "print") => void; onSend: () => void; onFitOnePage: () => void; onToggleWatermark: () => void;
  onPhoto: () => void; onSigns: () => void; onNextBlank: () => void; onTab: (t: "fill" | "write" | "layout" | "history") => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  if (!open) return null;
  const run = (fn: () => void) => { onOpenChange(false); requestAnimationFrame(fn); };
  const item = "flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink aria-selected:bg-sand-soft [&_svg]:size-4 [&_svg]:text-mute";

  return (
    <div className="fixed inset-0 z-60 flex items-start justify-center bg-ink/25 px-4 pt-[14vh] backdrop-blur-[1px]" onMouseDown={(e) => { if (e.target === e.currentTarget) onOpenChange(false); }}>
      <Command label="Editor commands" className="w-full max-w-lg overflow-hidden rounded-panel border border-ink/15 bg-surface shadow-float">
        <div className="flex items-center gap-2.5 border-b border-line px-3.5">
          <Search className="size-4 text-mute" />
          <Command.Input autoFocus placeholder="Type a command or search blanks…" className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-mute" />
          <kbd className="rounded border border-line bg-sunk px-1.5 py-0.5 text-[11px] font-semibold text-mute">Esc</kbd>
        </div>
        <Command.List className="max-h-80 overflow-y-auto p-2">
          <Command.Empty className="py-8 text-center text-sm text-mute">No matching command.</Command.Empty>

          <Command.Group heading="Document" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-mute">
            <Command.Item className={item} onSelect={() => run(() => onDownload("pdf"))}><Download />Download PDF</Command.Item>
            <Command.Item className={item} onSelect={() => run(() => onDownload("docx"))}><FileType2 />Download Word (.docx)</Command.Item>
            <Command.Item className={item} onSelect={() => run(() => onDownload("print"))}><Printer />Open to print</Command.Item>
            {!needReviewer && <Command.Item className={item} onSelect={() => run(onSend)}><Send />Send for approval</Command.Item>}
            <Command.Item className={item} onSelect={() => run(onToggleWatermark)}><Stamp />{watermark ? "Hide draft watermark on PDFs" : "Show draft watermark on PDFs"}</Command.Item>
            {pages > 1 && <Command.Item className={item} onSelect={() => run(onFitOnePage)}><Minimize2 />Fit to 1 page</Command.Item>}
            <Command.Item className={item} onSelect={() => run(onNextBlank)}><TextCursorInput />Jump to next empty blank</Command.Item>
          </Command.Group>

          <Command.Group heading="Insert" className="mt-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-mute">
            <Command.Item className={item} onSelect={() => run(() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}><TableIcon />Insert table</Command.Item>
            <Command.Item className={item} onSelect={() => run(onPhoto)}><Photo />Add photographs</Command.Item>
            <Command.Item className={item} onSelect={() => run(() => editor?.chain().focus().insertContent([{ type: "pageBreak" }, { type: "paragraph" }]).run())}><FileText />Insert page break</Command.Item>
            <Command.Item className={item} onSelect={() => run(() => { onSigns(); editor?.chain().focus().insertContent({ type: "signatures", attrs: { align: "left" } }).run(); })}><Signature />Insert signatures</Command.Item>
          </Command.Group>

          <Command.Group heading="Panels" className="mt-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-mute">
            <Command.Item className={item} onSelect={() => run(() => onTab("fill"))}><TextCursorInput />Open Fill in panel</Command.Item>
            <Command.Item className={item} onSelect={() => run(() => onTab("write"))}><Sparkles />Open AI Write panel</Command.Item>
            <Command.Item className={item} onSelect={() => run(() => onTab("layout"))}><PanelsTopLeft />Open Layout panel</Command.Item>
            <Command.Item className={item} onSelect={() => run(() => onTab("history"))}><History />Open Versions panel</Command.Item>
          </Command.Group>

          <Command.Group heading="Insert Blank" className="mt-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-mute">
            {fields.map((f) => (
              <Command.Item key={f.key} className={item} onSelect={() => run(() => editor?.chain().focus().insertContent({ type: "field", attrs: { key: f.key } }).run())}>
                <SquareDashed /><span>{f.label}</span><span className="ml-auto font-mono text-[11px] text-mute">{`{{${f.key}}}`}</span>
              </Command.Item>
            ))}
            {Object.entries(BUILT_IN).map(([k, label]) => (
              <Command.Item key={k} className={item} onSelect={() => run(() => editor?.chain().focus().insertContent({ type: "field", attrs: { key: k } }).run())}>
                <SquareDashed /><span>{label}</span><span className="ml-auto font-mono text-[11px] text-mute">{`{{${k}}}`}</span>
              </Command.Item>
            ))}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}
