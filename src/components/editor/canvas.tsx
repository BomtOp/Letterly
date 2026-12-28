"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Decoration, type EditorView } from "@tiptap/pm/view";
import { Minimize2, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { extensions, Live, pages, photosIn } from "./nodes";
import { loadFont, MM, SHEET_GAP as GAP, urlOf, type Links } from "../doc/page-view";
import { chromeHtml, docVars, pageSpec, type PageSpec } from "@/engine/render";
import { LogoHandles } from "./logo-handles";
import { PhotoBar, PhotoHandles } from "./photo-tools";
import { findBreaks, pageOf } from "@/engine/paginate";
import { plain } from "@/engine/clean";
import { hasHeadings, pastedTable } from "@/engine/copies";
import type { DocContent, DocumentData, Layout } from "@/engine/types";

const pictures = (list: FileList | undefined) => [...(list ?? [])].filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type));
const spacer = (kind: "block" | "line" | "row", h: number, across = 1) => {
  const el = document.createElement(kind === "row" ? "tr" : kind === "line" ? "span" : "div");
  el.className = "doc-spacer";
  el.contentEditable = "false";
  if (kind === "row") el.innerHTML = `<td colspan="${across}" style="height:${h}px"></td>`;
  else el.style.cssText = `display:block;height:${h}px`;
  return el;
};

/** Find where pages end, then push what follows down to the next sheet. Returns the number of pages. */
function paginate(view: EditorView, wrap: HTMLElement, live: Live, spec: PageSpec): number {
  const dom = view.dom;
  wrap.classList.add("measuring");
  live.redraw();
  const breaks = findBreaks(dom, spec);
  const sheets = new Map<number, number>();
  view.state.doc.forEach((n, pos) => { const el = view.nodeDOM(pos); if (el instanceof HTMLElement) sheets.set(pos, pageOf(el, breaks)); });
  const scale = dom.getBoundingClientRect().width / dom.offsetWidth;
  const top = (i: number) => i * (spec.h * MM + GAP) + (i ? spec.rest.top : spec.first.top) * MM;
  let start = 0;
  const inText: Decoration[] = [];
  const inAnswers: (() => void)[] = [];
  breaks.forEach((b, i) => {
    if (b.tail) return;
    const y = b.y / scale, h = Math.max(0, top(i + 1) - (top(i) + y - start));
    start = y;
    const kind = b.node ? "line" : b.unit.tagName === "TR" ? "row" : "block";
    // As many columns as the table has: one more would squeeze the others.
    const across = kind === "row" ? [...b.unit.children].reduce((s, c) => s + ((c as HTMLTableCellElement).colSpan || 1), 0) : 1;
    if (b.unit.closest(".chip-block")) {
      inAnswers.push(() => { const r = document.createRange(); if (b.node) r.setStart(b.node, b.offset!); else r.setStartBefore(b.unit); r.collapse(true); r.insertNode(spacer(kind, h, across)); });
      return;
    }
    // Nodes the editor draws itself sit in a wrapper of their own.
    let unit = b.unit;
    while (unit.parentElement && unit.parentElement !== dom && !/^(TBODY|UL|OL)$/.test(unit.parentElement.tagName)) unit = unit.parentElement;
    const pos = b.node ? view.posAtDOM(b.node, b.offset!) : view.posAtDOM(unit.parentNode!, Array.prototype.indexOf.call(unit.parentNode!.childNodes, unit));
    inText.push(Decoration.widget(pos, () => spacer(kind, h, across), { side: -1, key: `${kind}${h.toFixed(1)}`, ignoreSelection: true }));
  });
  inAnswers.reverse().forEach((put) => put());
  wrap.classList.remove("measuring");
  view.dispatch(view.state.tr.setMeta(pages, { breaks: inText, sheets }).setMeta("addToHistory", false));
  const { data } = live;
  return Math.max(breaks.filter((b) => !b.tail).length + 1, ...photosIn(view.state, data).map((p) => (p.place.free ? p.sheet + p.place.free.page + 1 : 0)));
}

export type Canvas = { editor: Editor | null; node: React.ReactNode };
/** An editor laid over real A4 sheets. The sheets and the PDF come from the same code. */
export function useCanvas({ data, links, content, onChange, onPick, onLayout, onPhoto }: { data: DocumentData; links: Links; content: DocContent; onChange: (c: DocContent) => void; onPick: (key: string) => void; onLayout: (l: Layout) => void; onPhoto?: (files: File[]) => void }): Canvas {
  // Made once; what it holds is kept up to date below.
  const [live] = useState(() => new Live(data, urlOf(links)));
  const box = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(1);
  const counted = useRef(1);
  const [words, setWords] = useState(0);
  const [over, setOver] = useState(false);
  const [fitting, setFitting] = useState(false);
  const [fit, setFit] = useState(1);
  const [zoom, setZoom] = useState<number | null>(null);
  const frame = useRef(0);
  const spec = useMemo(() => pageSpec(data.layout), [data.layout]);
  const specRef = useRef(spec);
  const cb = useRef({ onChange, onPick, onPhoto });
  useEffect(() => { cb.current = { onChange, onPick, onPhoto }; });

  const editor = useEditor({
    extensions: useMemo(() => extensions(live), [live]), content, immediatelyRender: false, shouldRerenderOnTransaction: false,
    editorProps: { attributes: { class: "doc-flow", role: "textbox", "aria-multiline": "true", "aria-label": "Text of the document", spellcheck: "true" },
      // Rows copied from a spreadsheet become a table even when only their text comes through.
      handlePaste: (view, e) => {
        const imgs = pictures(e.clipboardData?.files);
        // A copied table or page can carry a picture of itself. Its text is what was meant.
        if (imgs.length && cb.current.onPhoto && !e.clipboardData?.types.includes("text/html")) { cb.current.onPhoto(imgs); return true; }
        const rows = e.clipboardData?.types.includes("text/html") ? null : pastedTable(e.clipboardData?.getData("text/plain") ?? "");
        const { table, tableRow, tableCell, tableHeader, paragraph } = view.state.schema.nodes;
        if (!rows || view.state.selection.$from.depth > 1) return false;
        const heads = hasHeadings(rows);
        const made = table.create(null, rows.map((r, i) => tableRow.create(null, r.map((c) => (heads && !i ? tableHeader : tableCell).create(null, paragraph.create(null, c ? view.state.schema.text(c) : null))))));
        view.dispatch(view.state.tr.replaceSelectionWith(made).scrollIntoView());
        return true;
      } },
    onUpdate: ({ editor: e }) => { cb.current.onChange(plain(e.getJSON())); again(); },
  });
  const editorRef = useRef<Editor | null>(null);
  useEffect(() => { editorRef.current = editor; }, [editor]);

  /** Lay the pages out again, now. */
  const settle = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const e = editorRef.current;
    if (!e || e.isDestroyed || !wrap.current?.offsetWidth || e.view.composing) return;
    counted.current = paginate(e.view, wrap.current, live, specRef.current);
    setCount(counted.current);
    setWords(e.view.dom.innerText.match(/[\p{L}\p{N}][^\s]*/gu)?.length ?? 0);
  }, [live]);
  const again = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => settle());
  }, [settle]);

  useLayoutEffect(() => {
    live.show(data, urlOf(links), (k) => cb.current.onPick(k)); specRef.current = spec;
    again();
  }, [data, links, spec, live, again, editor]);
  useEffect(() => { void loadFont(data.layout.font).then(() => document.fonts.ready).then(again); }, [data.layout.font, again]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (!el.clientWidth) return; setFit(Math.min(1.05, (el.clientWidth - (el.clientWidth < 640 ? 24 : 72)) / (spec.w * MM))); again(); });
    ro.observe(el);
    const done = () => again(); // A picture that has just loaded changes how much fits.
    el.addEventListener("load", done, true); el.addEventListener("compositionend", done);
    return () => { ro.disconnect(); el.removeEventListener("load", done, true); el.removeEventListener("compositionend", done); };
  }, [spec.w, again]);

  /** Smaller type, closer lines and a smaller bottom margin, a step at a time, and only as far as it needs. */
  const onePage = async () => {
    const was = data.layout;
    let l = was;
    setFitting(true);
    for (let i = 0; i < 9 && counted.current > 1; i++) {
      const next: Layout = { ...l, size: Math.max(Math.min(10, was.size), l.size - 0.25), leading: Math.max(Math.min(1, was.leading), +(l.leading - 0.03).toFixed(2)), margins: { ...l.margins, bottom: Math.max(Math.min(14, was.margins.bottom), l.margins.bottom - 1) } };
      l = next; onLayout(l);
      await new Promise((r) => setTimeout(r, 90)); // Long enough to be laid out and counted again.
    }
    setFitting(false);
    if (counted.current > 1) { onLayout(was); toast("There's too much here for one page, even with smaller type."); }
    else toast("Fitted on one page", { action: { label: "Undo", onClick: () => onLayout(was) } });
  };
  const scale = zoom ?? fit;
  const step = (by: number) => setZoom(Math.min(2, Math.max(0.3, Math.round((scale + by) * 10) / 10)));
  const url = urlOf(links);
  const tall = count * (spec.h * MM + GAP) - GAP;
  const node = (
    <div className="relative min-h-0 flex-1"
      onDragOver={(e) => { if (onPhoto && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) setOver(false); }}
      onDrop={(e) => { setOver(false); if (!onPhoto || !e.dataTransfer.types.includes("Files")) return; e.preventDefault(); const imgs = pictures(e.dataTransfer.files); if (imgs.length) onPhoto(imgs); else toast.error("Only PNG, JPEG and WebP pictures can go on the page."); }}>
      {onPhoto && <PhotoBar editor={editor} data={data} settle={settle} />}
      {over && <div className="pointer-events-none absolute inset-4 z-30 grid place-items-center rounded-panel border-[3px] border-dashed border-ink bg-sand-soft/90 font-loud text-3xl">Drop your photographs</div>}
      <div ref={box} className="dots absolute inset-0 overflow-auto bg-sunk" onMouseDown={(e) => { if (e.target === e.currentTarget) editor?.commands.focus("end"); }}>
        <div className="mx-auto my-8 pb-16 max-sm:my-4" style={{ width: spec.w * MM * scale + 9, height: tall * scale + 64 }}>
          <div ref={wrap} className="doc relative origin-top-left" style={{ width: `${spec.w}mm`, height: tall, transform: `scale(${scale})` }}>
            {Array.from({ length: count }, (_, i) => (
              <div key={i} aria-hidden className="doc-page !absolute left-0 shadow-page outline-2 outline-ink" style={{ ...cssVars(data), top: i * (spec.h * MM + GAP), width: `${spec.w}mm`, height: `${spec.h}mm` }} dangerouslySetInnerHTML={{ __html: chromeHtml(data.layout, data, url, i, count) }} />
            ))}
            <EditorContent editor={editor} className="absolute [&>.ProseMirror]:block" style={{ ...cssVars(data), top: `${spec.first.top}mm`, left: `${spec.left}mm`, width: `${spec.w - spec.left - spec.right}mm` }} />
            <LogoHandles layout={data.layout} context={data.context} scale={scale} onLayout={onLayout} />
            {onPhoto && <PhotoHandles editor={editor} data={data} scale={scale} sheets={count} settle={settle} />}
          </div>
        </div>
      </div>
      <div className="absolute bottom-4 right-5 flex items-center rounded-control border-2 border-ink bg-surface p-0.5 text-sm font-semibold shadow-float max-lg:hidden">
        {count === 2 && !data.content.content.some((n) => n.type === "photo") && <button onClick={() => void onePage()} disabled={fitting} className="mr-1 flex h-8 items-center gap-1.5 rounded-lg bg-sand px-2.5 text-[13px] font-bold disabled:opacity-60"><Minimize2 className="size-3.5" />Fit to one page</button>}
        <button aria-label="Zoom out" onClick={() => step(-0.1)} className="grid size-8 place-items-center rounded-lg hover:bg-sand-soft"><Minus className="size-4" /></button>
        <button onClick={() => setZoom(null)} title="Fit to the window" className="tnum h-8 w-13 rounded-lg hover:bg-sand-soft">{Math.round(scale * 100)}%</button>
        <button aria-label="Zoom in" onClick={() => step(0.1)} className="grid size-8 place-items-center rounded-lg hover:bg-sand-soft"><Plus className="size-4" /></button>
        <span className="tnum border-l border-line px-3 text-mute">{words} {words === 1 ? "word" : "words"}, {count} {count === 1 ? "page" : "pages"}</span>
      </div>
    </div>
  );
  return { editor, node };
}
const cssVars = (d: DocumentData) => Object.fromEntries(docVars(d.layout).split(";").map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; })) as React.CSSProperties;
