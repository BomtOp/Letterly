"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { Decoration, type EditorView } from "@tiptap/pm/view";
import { Minimize2, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { extensions, Live, pages } from "./nodes";
import { loadFont, MM, urlOf, type Links } from "../doc/page-view";
import { chromeHtml, docVars, pageSpec, type PageSpec } from "@/engine/render";
import { LogoHandles } from "./logo-handles";
import { findBreaks } from "@/engine/paginate";
import { plain } from "@/engine/clean";
import type { DocContent, DocumentData, Layout } from "@/engine/types";

const GAP = 30;
const spacer = (kind: "block" | "line" | "row", h: number) => {
  const el = document.createElement(kind === "row" ? "tr" : kind === "line" ? "span" : "div");
  el.className = "doc-spacer";
  el.contentEditable = "false";
  if (kind === "row") el.innerHTML = `<td colspan="30" style="height:${h}px"></td>`;
  else el.style.cssText = `display:block;height:${h}px`;
  return el;
};

/** Find where pages end, then push what follows down to the next sheet. Returns the number of pages. */
function paginate(view: EditorView, wrap: HTMLElement, live: Live, spec: PageSpec): number {
  const dom = view.dom;
  wrap.classList.add("measuring");
  live.redraw();
  const breaks = findBreaks(dom, spec);
  const scale = dom.getBoundingClientRect().width / dom.offsetWidth;
  const top = (i: number) => i * (spec.h * MM + GAP) + (i ? spec.rest.top : spec.first.top) * MM;
  let start = 0;
  const inText: Decoration[] = [];
  const inAnswers: (() => void)[] = [];
  breaks.forEach((b, i) => {
    const y = b.y / scale, h = Math.max(0, top(i + 1) - (top(i) + y - start));
    start = y;
    const kind = b.node ? "line" : b.unit.tagName === "TR" ? "row" : "block";
    if (b.unit.closest(".chip-block")) {
      inAnswers.push(() => { const r = document.createRange(); if (b.node) r.setStart(b.node, b.offset!); else r.setStartBefore(b.unit); r.collapse(true); r.insertNode(spacer(kind, h)); });
      return;
    }
    // Nodes the editor draws itself sit in a wrapper of their own.
    let unit = b.unit;
    while (unit.parentElement && unit.parentElement !== dom && !/^(TBODY|UL|OL)$/.test(unit.parentElement.tagName)) unit = unit.parentElement;
    const pos = b.node ? view.posAtDOM(b.node, b.offset!) : view.posAtDOM(unit.parentNode!, Array.prototype.indexOf.call(unit.parentNode!.childNodes, unit));
    inText.push(Decoration.widget(pos, () => spacer(kind, h), { side: -1, key: `${kind}${h.toFixed(1)}`, ignoreSelection: true }));
  });
  inAnswers.reverse().forEach((put) => put());
  wrap.classList.remove("measuring");
  view.dispatch(view.state.tr.setMeta(pages, inText).setMeta("addToHistory", false));
  return breaks.length + 1;
}

export type Canvas = { editor: Editor | null; node: React.ReactNode; pages: number; fitOnePage: () => void };
/** An editor laid over real A4 sheets. The sheets and the PDF come from the same code. */
export function useCanvas({ data, links, content, onChange, onPick, onLayout, onPhoto }: {
  data: DocumentData; links: Links; content: DocContent; onChange: (c: DocContent) => void;
  onPick: (key: string, rect?: DOMRect) => void; onLayout: (l: Layout) => void; onPhoto?: (files: File[]) => void;
}): Canvas {
  // Made once; what it holds is kept up to date below.
  const [live] = useState(() => new Live(data, urlOf(links)));
  const box = useRef<HTMLDivElement>(null), wrap = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(1);
  const [words, setWords] = useState(0);
  const [fit, setFit] = useState(1);
  const [zoom, setZoom] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const frame = useRef(0);
  const spec = useMemo(() => pageSpec(data.layout), [data.layout]);
  const specRef = useRef(spec);
  const cb = useRef({ onChange, onPick, onPhoto });
  useEffect(() => { cb.current = { onChange, onPick, onPhoto }; });

  const imageFiles = (list: FileList | null | undefined) =>
    [...(list ?? [])].filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type));

  const editor = useEditor({
    extensions: useMemo(() => extensions(live), [live]), content, immediatelyRender: false, shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { class: "doc-flow", role: "textbox", "aria-multiline": "true", "aria-label": "Text of the document", spellcheck: "true" },
      handleDrop(_view, event) {
        const imgs = imageFiles(event.dataTransfer?.files);
        if (!imgs.length || !cb.current.onPhoto) return false;
        event.preventDefault();
        cb.current.onPhoto(imgs);
        return true;
      },
      handlePaste(_view, event) {
        const imgs = imageFiles(event.clipboardData?.files);
        if (!imgs.length || !cb.current.onPhoto) return false;
        event.preventDefault();
        cb.current.onPhoto(imgs);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => { cb.current.onChange(plain(e.getJSON())); again(); },
  });
  const editorRef = useRef<Editor | null>(null);
  useEffect(() => { editorRef.current = editor; }, [editor]);

  const again = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const e = editorRef.current;
      if (!e || e.isDestroyed || !wrap.current?.offsetWidth || e.view.composing) return;
      setCount(paginate(e.view, wrap.current, live, specRef.current));
      const t = e.view.dom.innerText.trim();
      setWords(t ? t.split(/\s+/).length : 0);
    });
  }, [live]);

  useLayoutEffect(() => {
    live.show(data, urlOf(links), (k, r) => cb.current.onPick(k, r)); specRef.current = spec;
    again();
  }, [data, links, spec, live, again, editor]);
  useEffect(() => { void loadFont(data.layout.font).then(() => document.fonts.ready).then(again); }, [data.layout.font, again]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (!el.clientWidth) return; setFit(Math.min(1.05, (el.clientWidth - (el.clientWidth < 640 ? 24 : 72)) / (spec.w * MM))); again(); });
    ro.observe(el);
    const done = () => again(); // A picture that has just loaded changes how much fits.
    const wheel = (ev: WheelEvent) => {
      if (!(ev.ctrlKey || ev.metaKey)) return;
      ev.preventDefault();
      setZoom((prev) => Math.min(2, Math.max(0.3, Math.round(((prev ?? fit) + (ev.deltaY < 0 ? 0.1 : -0.1)) * 10) / 10)));
    };
    el.addEventListener("load", done, true); el.addEventListener("compositionend", done); el.addEventListener("wheel", wheel, { passive: false });
    return () => { ro.disconnect(); el.removeEventListener("load", done, true); el.removeEventListener("compositionend", done); el.removeEventListener("wheel", wheel); };
  }, [spec.w, again, fit]);

  const fitOnePage = useCallback(() => {
    const l = data.layout;
    const prev = structuredClone(l);
    const next: Layout = {
      ...l,
      size: Math.max(10, +(l.size - 0.5).toFixed(1)),
      leading: Math.max(1.05, +(l.leading - 0.05).toFixed(2)),
      margins: { ...l.margins, bottom: Math.max(12, l.margins.bottom - 3), top: Math.max(32, l.margins.top - 2) },
    };
    if (next.size === l.size && next.leading === l.leading && next.margins.bottom === l.margins.bottom) {
      toast("Already as tight as readable.");
      return;
    }
    onLayout(next);
    toast("Tightened spacing to fit one page", { action: { label: "Undo", onClick: () => onLayout(prev) } });
  }, [data.layout, onLayout]);

  const scale = zoom ?? fit;
  const step = (by: number) => setZoom(Math.min(2, Math.max(0.3, Math.round((scale + by) * 10) / 10)));
  const url = urlOf(links);
  const tall = count * (spec.h * MM + GAP) - GAP;
  const node = (
    <div
      className="relative min-h-0 flex-1"
      onDragOver={(e) => { if (onPhoto && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={(e) => {
        setDragging(false);
        const imgs = imageFiles(e.dataTransfer?.files);
        if (imgs.length && onPhoto) { e.preventDefault(); onPhoto(imgs); }
      }}
    >
      {dragging && <div className="pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-panel border-2 border-dashed border-ink bg-sand-soft/85 text-base font-bold">Drop photographs to add them to the document</div>}
      <div ref={box} className="dots absolute inset-0 overflow-auto bg-sunk" onMouseDown={(e) => { if (e.target === e.currentTarget) editor?.commands.focus("end"); }}>
        <div className="mx-auto my-8 pb-16 max-sm:my-4" style={{ width: spec.w * MM * scale + 9, height: tall * scale + 64 }}>
          <div ref={wrap} className="doc relative origin-top-left" style={{ width: `${spec.w}mm`, height: tall, transform: `scale(${scale})` }}>
            {Array.from({ length: count }, (_, i) => (
              <div key={i} aria-hidden className="doc-page !absolute left-0 shadow-page outline-2 outline-ink" style={{ ...cssVars(data), top: i * (spec.h * MM + GAP), width: `${spec.w}mm`, height: `${spec.h}mm` }} dangerouslySetInnerHTML={{ __html: chromeHtml(data.layout, data, url, i, count) }} />
            ))}
            <EditorContent editor={editor} className="absolute [&>.ProseMirror]:block" style={{ ...cssVars(data), top: `${spec.first.top}mm`, left: `${spec.left}mm`, width: `${spec.w - spec.left - spec.right}mm` }} />
            <LogoHandles layout={data.layout} context={data.context} scale={scale} onLayout={onLayout} />
          </div>
        </div>
      </div>
      <div className="absolute bottom-4 right-5 flex items-center rounded-control border border-line bg-surface p-0.5 text-sm font-semibold shadow-float max-lg:hidden">
        {count > 1 && <button onClick={fitOnePage} title="Tighten spacing to fit on one page" className="mr-1 flex h-8 items-center gap-1.5 rounded-lg bg-sand-soft px-2.5 text-xs font-bold text-ink hover:bg-sand"><Minimize2 className="size-3.5" />Fit to 1 page</button>}
        <button aria-label="Zoom out" onClick={() => step(-0.1)} className="grid size-8 place-items-center rounded-lg hover:bg-sunk"><Minus className="size-4" /></button>
        <button onClick={() => setZoom(null)} title="Fit to the window" className="tnum h-8 w-13 rounded-lg hover:bg-sunk">{Math.round(scale * 100)}%</button>
        <button aria-label="Zoom in" onClick={() => step(0.1)} className="grid size-8 place-items-center rounded-lg hover:bg-sunk"><Plus className="size-4" /></button>
        <span className="tnum border-l border-line px-3 text-mute">{words} {words === 1 ? "word" : "words"} · {count} {count === 1 ? "page" : "pages"}</span>
      </div>
    </div>
  );
  return { editor, node, pages: count, fitOnePage };
}
const cssVars = (d: DocumentData) => Object.fromEntries(docVars(d.layout).split(";").map((x) => { const i = x.indexOf(":"); return [x.slice(0, i), x.slice(i + 1)]; })) as React.CSSProperties;
