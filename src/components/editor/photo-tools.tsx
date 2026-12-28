"use client";
import { useEffect, useReducer, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { NodeSelection } from "@tiptap/pm/state";
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, ArrowRight, Check, ChevronDown, Crop, LayoutGrid, Trash2 } from "lucide-react";
import { arrange, halfWidth, type PhotoAlign, textWidth, widest } from "@/engine/photos";
import type { DocumentData } from "@/engine/types";
import { cn } from "@/lib/utils";
import { MM } from "../doc/page-view";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { B, drop, Line } from "./toolbar";
import { photosIn, setPhotos, tryPhoto } from "./nodes";

type Photo = ReturnType<typeof photosIn>[number];

/** The photograph that is chosen, if one is, and every photograph on the page. Keeps up with the editor. */
function usePhotos(editor: Editor | null, data: DocumentData) {
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEffect(() => { if (!editor) return; editor.on("transaction", redraw); return () => void editor.off("transaction", redraw); }, [editor]);
  if (!editor || editor.isDestroyed) return { all: [], one: undefined };
  const { selection: s } = editor.state;
  if (!(s instanceof NodeSelection) || s.node.type.name !== "photo") return { all: [], one: undefined };
  const all = photosIn(editor.state, data);
  return { all, one: all.find((p) => p.pos === s.from) };
}

/** Line up a photograph, and whatever shares its row. */
export function alignPhoto(editor: Editor, data: DocumentData, align: PhotoAlign) {
  const all = photosIn(editor.state, data), one = all.find((p) => p.pos === editor.state.selection.from);
  if (one) setPhotos(editor.view, all.filter((p) => p.place.row === one.place.row).map((p) => ({ pos: p.pos, attrs: { align } })));
}

const EDGES = ["nw", "ne", "sw", "se", "n", "s"] as const;
type Edge = (typeof EDGES)[number];

/** Grips on the chosen photograph: corners change its size, the top and bottom trim it. */
export function PhotoHandles({ editor, data, scale }: { editor: Editor | null; data: DocumentData; scale: number }) {
  const { one } = usePhotos(editor, data);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const spot = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; from: Photo; next: Record<string, unknown> | null } | null>(null);
  useEffect(() => {
    const img = one && (editor!.view.nodeDOM(one.pos) as HTMLElement | null)?.querySelector("img"), root = spot.current?.parentElement;
    const r = img?.getBoundingClientRect(), o = root?.getBoundingClientRect();
    const to = r && o && r.width ? { x: (r.left - o.left) / scale, y: (r.top - o.top) / scale, w: r.width / scale, h: r.height / scale } : null;
    setBox((was) => (was && to && Math.abs(was.x - to.x) + Math.abs(was.y - to.y) + Math.abs(was.w - to.w) + Math.abs(was.h - to.h) < 0.2) || was === to ? was : to);
  }, [one, editor, scale]);
  const text = textWidth(data.layout), width = (p: Photo) => Math.round((p.place.w / text) * 1000) / 10;
  const most = widest(data.layout);

  const sized = (from: Photo, mm: number, free: boolean) => {
    let w = Math.max(10, Math.min(most, (mm / text) * 100));
    if (!free) for (const stop of [100 / 3, halfWidth(data.layout), 100, most]) if (Math.abs(stop - w) < 1.6) w = stop;
    return { width: Math.round(w * 10) / 10, ratio: from.attrs.ratio };
  };
  const trimmed = (from: Photo, mm: number) => {
    const own = from.file.w / from.file.h, ratio = from.place.w / Math.max(12, mm + from.place.words);
    return { width: width(from), ratio: Math.abs(ratio / own - 1) < 0.03 ? null : Math.min(6, Math.max(0.25, +ratio.toFixed(3))) };
  };
  const down = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button || !one) return;
    e.preventDefault(); e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, from: one, next: null };
  };
  const move = (edge: Edge) => (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.x) / (MM * scale), dy = (e.clientY - d.y) / (MM * scale), p = d.from.place;
    if (!d.next && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    const both = p.align === "center" && !p.beside ? 2 : 1; // Grows both ways when it stands in the middle.
    d.next = edge.length === 1 ? trimmed(d.from, p.h + (edge === "s" ? dy : -dy)) : sized(d.from, p.w + both * (edge.includes("e") ? dx : -dx), e.altKey);
    tryPhoto(editor!.view, { pos: d.from.pos, attrs: d.next });
  };
  const up = (keep: boolean) => () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.next || !editor) return;
    if (keep) setPhotos(editor.view, [{ pos: d.from.pos, attrs: d.next }]); else tryPhoto(editor.view, null);
  };
  const keys = (edge: Edge) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (!by || !one) return;
    e.preventDefault();
    const n = by * (e.shiftKey ? 10 : 2);
    setPhotos(editor!.view, [{ pos: one.pos, attrs: edge.length === 1 ? trimmed(one, one.place.h + n) : sized(one, one.place.w + n, true) }]);
  };
  const shown = one && EDGES.filter((x) => x.length === 1 || one.place.beside || one.place.align === "center" || x.includes(one.place.align === "left" ? "e" : "w"));
  const s = 1 / scale; // Grips stay the same size however far the page is zoomed.
  return (
    <div ref={spot} className="contents">
      {box && one && (
        <div className="pointer-events-none absolute z-10" style={{ left: box.x, top: box.y, width: box.w, height: box.h, outline: `${2.5 * s}px solid var(--ink)` }}>
          {shown!.map((x) => (
            <button key={x} type="button" onPointerDown={down} onPointerMove={move(x)} onPointerUp={up(true)} onPointerCancel={up(false)} onKeyDown={keys(x)}
              aria-label={x.length === 1 ? "Trim the photograph. Drag, or use the arrow keys." : "Resize the photograph. Drag, or use the arrow keys."} title={x.length === 1 ? "Drag to trim" : "Drag to resize"}
              className={cn("pointer-events-auto absolute grid size-8 touch-none place-items-center", x.length === 1 ? "cursor-ns-resize" : x === "nw" || x === "se" ? "cursor-nwse-resize" : "cursor-nesw-resize")}
              style={{ left: x.length === 1 ? "50%" : x.includes("w") ? 0 : "100%", top: x.includes("n") ? 0 : "100%", transform: `translate(-50%, -50%) scale(${s})` }}>
              <span className={cn("border-[2.5px] border-ink bg-sand", x.length === 1 ? "h-3 w-7 rounded-full" : "size-4 rounded-full")} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const SHAPES = [["As it was taken", null], ["Wide", 1.5], ["Landscape", 4 / 3], ["Square", 1], ["Portrait", 3 / 4]] as const;

/** What can be done with the chosen photograph, in a bar over the page. */
export function PhotoBar({ editor, data }: { editor: Editor | null; data: DocumentData }) {
  const { all, one } = usePhotos(editor, data);
  if (!editor || !one) return null;
  const { place, attrs, pos } = one, l = data.layout, i = all.indexOf(one), most = widest(l), text = textWidth(l), share = Math.round((place.w / text) * 100);
  const put = (a: Record<string, unknown>) => setPhotos(editor.view, [{ pos, attrs: a }]);
  const ratio = typeof attrs.ratio === "number" ? attrs.ratio : null, focus = typeof attrs.focus === "number" ? attrs.focus : 50, tall = one.file.w / one.file.h < place.w / place.h;
  // The two change places and the page keeps its shape.
  const swap = (by: 1 | -1) => {
    const other = all[i + by], who = (p: Photo) => ({ id: p.attrs.id, alt: p.attrs.alt, caption: p.attrs.caption ?? "", focus: p.attrs.focus ?? null });
    setPhotos(editor.view, [{ pos, attrs: who(other) }, { pos: other.pos, attrs: who(one) }]);
    editor.commands.setNodeSelection(other.pos);
  };
  const every = (across: 1 | 2, down: number) => {
    const sizes = arrange(all.map((p) => ({ f: p.file })), l, across, down);
    setPhotos(editor.view, all.map((p, k) => ({ pos: p.pos, attrs: sizes[k] })));
    // An empty line between two photographs would keep them apart.
    const { doc, tr } = editor.state, empty: number[] = [];
    doc.forEach((n, at, k) => { if (n.type.name === "paragraph" && !n.childCount && k && doc.child(k - 1).type.name === "photo" && all.some((p) => p.pos > at) && all.some((p) => p.pos < at)) empty.push(at); });
    empty.reverse().forEach((at) => tr.delete(at, at + 2));
    if (empty.length) editor.view.dispatch(tr);
  };
  const tick = (on: boolean) => <Check className={cn("ml-auto", !on && "invisible")} />;
  const near = (a: number, b: number) => Math.abs(a - b) < 0.8;
  const now = (place.w / text) * 100;
  return (
    <div role="toolbar" aria-label="Photograph" className="absolute left-1/2 top-3 z-20 flex h-12 max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-[14px] border-[2.5px] border-ink bg-surface px-1.5 shadow-float [scrollbar-width:none]">
      {([["left", "Left", AlignLeft], ["center", "Centre", AlignCenter], ["right", "Right", AlignRight]] as const).map(([v, label, I]) => <B key={v} label={label} on={place.align === v} onClick={() => alignPhoto(editor, data, v)}><I /></B>)}
      <Line />
      <Menu align="start" trigger={<button className={cn(drop, "tnum")} aria-label={`Size, now ${share}% of the text width`}>{share}%<ChevronDown /></button>}>
        {([["A third", Math.floor((halfWidth(l) * 2 - 1.2) / 3 * 10) / 10], ["Half, two side by side", halfWidth(l)], ["Three quarters", 75], ["As wide as the text", 100], ["Out to the border", most]] as const).map(([label, w]) => <MenuItem key={label} onSelect={() => put({ width: w })}>{label}{tick(near(now, w))}</MenuItem>)}
      </Menu>
      <Menu align="start" trigger={<button className={drop}><Crop />Trim<ChevronDown /></button>}>
        {SHAPES.map(([label, r]) => <MenuItem key={label} onSelect={() => put({ ratio: r && +r.toFixed(3), width: Math.round(now * 10) / 10 })}>{label}{tick(r === null ? !place.cropped : !!ratio && Math.abs(ratio - r) < 0.01)}</MenuItem>)}
        {place.cropped && <><MenuLine />{([[tall ? "Keep the top" : "Keep the left", 1], ["Keep the middle", 50], [tall ? "Keep the bottom" : "Keep the right", 100]] as const).map(([label, f]) => <MenuItem key={label} onSelect={() => put({ focus: f === 50 ? null : f })}>{label}{tick(focus === f)}</MenuItem>)}</>}
      </Menu>
      {all.length > 1 && <>
        <Menu align="start" trigger={<button className={drop}><LayoutGrid />All {all.length}<ChevronDown /></button>}>
          <MenuItem onSelect={() => every(1, 2)}>Two on each page</MenuItem>
          <MenuItem onSelect={() => every(2, 2)}>Four on each page</MenuItem>
          <MenuItem onSelect={() => every(2, 3)}>Six on each page</MenuItem>
          <MenuLine />
          <MenuItem onSelect={() => setPhotos(editor.view, all.map((p) => ({ pos: p.pos, attrs: { width: Math.round(now * 10) / 10, ratio, align: attrs.align ?? null } })))}>Make the rest match this one</MenuItem>
        </Menu>
        <Line />
        <B label="Move earlier" disabled={i < 1} onClick={() => swap(-1)}><ArrowLeft /></B><B label="Move later" disabled={i === all.length - 1} onClick={() => swap(1)}><ArrowRight /></B>
      </>}
      <Line />
      <input aria-label="Caption" value={typeof attrs.caption === "string" ? attrs.caption : ""} maxLength={200} placeholder="Write a caption" onChange={(e) => put({ caption: e.target.value })} className="h-8.5 w-44 shrink-0 rounded-[9px] border-2 border-ink px-2.5 text-sm outline-none placeholder:text-mute focus:bg-sand-soft" />
      <B label="Remove" onClick={() => editor.chain().focus().deleteSelection().run()}><Trash2 /></B>
    </div>
  );
}
