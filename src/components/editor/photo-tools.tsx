"use client";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Selection } from "@tiptap/pm/state";
import { AlignCenter, AlignLeft, AlignRight, ArrowLeft, ArrowRight, Check, ChevronDown, Crop, LayoutGrid, Move, Trash2, WrapText } from "lucide-react";
import { pageSize, textTop } from "@/engine/layout";
import { arrange, halfWidth, PHOTO_GAP, PHOTO_LEAST, type PhotoAlign, spotOf, textWidth, widest } from "@/engine/photos";
import type { DocumentData, Layout } from "@/engine/types";
import { cn } from "@/lib/utils";
import { MM, SHEET_GAP } from "../doc/page-view";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { B, drop, Line } from "./toolbar";
import { pages, photosIn, setPhotos, tryPhoto } from "./nodes";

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

/** Where a photograph stands: its sheet, counted from the first, and its corner and size on it in millimetres. */
type Frame = { page: number; x: number; y: number; w: number; h: number };
type Change = { pos: number; attrs: Record<string, unknown> };
type Lifted = { one: Photo; from: Frame; rest: Change[]; others: Frame[]; z: number };

const tenth = (x: number) => Math.round(x * 10) / 10;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), x));
const isBlank = (n: PMNode) => n.type.name === "pageBreak" || (n.type.name === "paragraph" && !n.childCount);
/** Where the words end. Photographs from here on belong to no line of the text. */
function wordsEnd(doc: PMNode) {
  let end = 0;
  doc.forEach((n, at) => { if (n.type.name !== "photo" && !isBlank(n)) end = at + n.nodeSize; });
  return end;
}
/** The sheets behind the text, how far apart they start, and how to turn a point on screen into millimetres. */
function paper(editor: Editor, l: Layout) {
  const r = editor.view.dom.closest<HTMLElement>(".doc")!.getBoundingClientRect(), size = pageSize(l), mm = r.width / size.w;
  return { ...size, mm, stride: size.h + SHEET_GAP / MM, at: (x: number, y: number) => ({ x: (x - r.left) / mm, y: (y - r.top) / mm }) };
}
function measure(editor: Editor, l: Layout, p: Photo): Frame | null {
  const r = (editor.view.nodeDOM(p.pos) as HTMLElement | null)?.querySelector("img")?.getBoundingClientRect(), on = paper(editor, l);
  if (!r?.width) return null;
  const { x, y } = on.at(r.left, r.top), h = r.height / on.mm, page = Math.max(0, Math.floor((y + h / 2) / on.stride));
  return { page, x, y: y - page * on.stride, w: r.width / on.mm, h };
}
/** What a photograph has to say about itself to stand exactly there. */
function saying(p: Photo, f: Frame, l: Layout, z: number, page: number) {
  const own = p.file.w / p.file.h, ratio = f.w / f.h;
  return { at: { page, x: tenth(f.x), y: tenth(f.y), z }, width: tenth((f.w / textWidth(l)) * 100), ratio: Math.abs(ratio / own - 1) < 0.012 ? null : +ratio.toFixed(3) };
}
/**
 * Takes a photograph out of the lines, still standing where it was. The ones that share the end of the document with it are
 * held where they are too, so moving one never moves another.
 */
function lift(editor: Editor, data: DocumentData, pos: number, settle: () => void): Lifted | null {
  const l = data.layout, all = photosIn(editor.state, data), end = wordsEnd(editor.state.doc);
  const frames = new Map(all.map((p) => [p.pos, measure(editor, l, p)]));
  const one = all.find((p) => p.pos === pos), from = frames.get(pos);
  if (!one || !from) return null;
  const held = all.filter((p) => !p.place.free && frames.get(p.pos) && (p === one || (pos >= end && p.pos >= end)));
  const z = Math.min(900, Math.max(0, ...all.map((p) => p.place.free?.z ?? 0)) + (all.length > 1 ? 1 : 0));
  const pins = (sheet: (p: Photo) => number) => held.map((p) => { const f = frames.get(p.pos)!; return { pos: p.pos, attrs: saying(p, f, l, p === one ? z : 0, f.page - sheet(p)) }; });
  if (held.length) {
    // The text closes up behind them, which can change the page their own places in it are on.
    tryPhoto(editor.view, pins((p) => p.sheet)); settle();
    const now = new Map(photosIn(editor.state, data).map((p) => [p.pos, p.sheet]));
    tryPhoto(editor.view, pins((p) => now.get(p.pos) ?? 0)); settle();
    return { one: { ...one, sheet: now.get(pos) ?? 0 }, from, z, rest: pins((p) => now.get(p.pos) ?? 0).filter((p) => p.pos !== pos), others: all.filter((p) => p !== one).flatMap((p) => frames.get(p.pos) ?? []) };
  }
  return { one, from, z: one.place.free && one.place.free.z >= z - 1 ? one.place.free.z : z, rest: [], others: all.filter((p) => p !== one).flatMap((p) => frames.get(p.pos) ?? []) };
}
const showAt = (editor: Editor, l: Layout, it: Lifted, f: Frame) => tryPhoto(editor.view, [...it.rest, { pos: it.one.pos, attrs: saying(it.one, f, l, it.z, f.page - it.one.sheet) }], it.one.pos);
/** Leaves it there, as one step to undo. Its place in the text moves to the page it stands on, so it stays with those words. */
function leaveAt(editor: Editor, l: Layout, it: Lifted, f: Frame, settle: () => void) {
  const { state } = editor.view, { pos } = it.one, sheets = pages.getState(state)!.sheets, end = wordsEnd(state.doc);
  let to = pos, sheet = it.one.sheet;
  if (sheet !== f.page) {
    let near = -1, last = 0;
    state.doc.forEach((n, at) => { if (n.type.name === "photo" || n.type.name === "pageBreak") return; if (sheets.get(at) === f.page) near = at + n.nodeSize; if (at + n.nodeSize <= end) last = sheets.get(at) ?? last; });
    if (near >= 0) { to = near; sheet = f.page; } else if (pos < end) { to = end; sheet = last; }
  }
  const tr = state.tr.setMeta("tryPhoto", null);
  for (const p of [...it.rest, { pos, attrs: saying(it.one, f, l, it.z, f.page - sheet) }]) for (const [k, v] of Object.entries(p.attrs)) tr.setNodeAttribute(p.pos, k, v);
  let now = pos;
  if (to !== pos && to !== pos + 1) {
    const node = tr.doc.nodeAt(pos)!;
    tr.delete(pos, pos + 1);
    now = to > pos ? to - 1 : to;
    tr.insert(now, node);
  }
  editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, now)));
  settle();
}

/** Line up a photograph, and whatever shares its row. One placed by hand goes to that side of its page. */
export function alignPhoto(editor: Editor, data: DocumentData, align: PhotoAlign) {
  const all = photosIn(editor.state, data), one = all.find((p) => p.pos === editor.state.selection.from);
  if (one?.place.free) setPhotos(editor.view, [{ pos: one.pos, attrs: { at: { ...one.place.free, x: sideX(data.layout, one.place.w, align) } } }]);
  else if (one) setPhotos(editor.view, all.filter((p) => !p.place.free && p.place.row === one.place.row).map((p) => ({ pos: p.pos, attrs: { align } })));
}
const sideX = (l: Layout, w: number, align: PhotoAlign) => {
  const page = pageSize(l).w, text = textWidth(l);
  return tenth(w > text || align === "center" ? (w > text ? (page - w) / 2 : l.margins.left + (text - w) / 2) : align === "left" ? l.margins.left : page - l.margins.right - w);
};

const EDGES = ["nw", "ne", "sw", "se", "n", "s", "e", "w"] as const;
type Edge = (typeof EDGES)[number];
const CURSOR: Record<Edge, string> = { nw: "cursor-nwse-resize", se: "cursor-nwse-resize", ne: "cursor-nesw-resize", sw: "cursor-nesw-resize", n: "cursor-ns-resize", s: "cursor-ns-resize", e: "cursor-ew-resize", w: "cursor-ew-resize" };
type Guide = { x?: number; y?: number; page: number };

/** Lines worth stopping at: the middle and margins of the page, and the sides of the other photographs on it. */
function stops(l: Layout, others: Frame[], page: number) {
  const { w, h } = pageSize(l), near = others.filter((o) => o.page === page);
  return {
    x: [l.margins.left, w / 2, w - l.margins.right, ...near.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w, o.x - PHOTO_GAP, o.x + o.w + PHOTO_GAP])],
    y: [textTop(l, page), h / 2, h - l.margins.bottom, ...near.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h, o.y - PHOTO_GAP, o.y + o.h + PHOTO_GAP])],
  };
}
/** The nearest stop to any of these points, as how far to go and where the line is. */
function catchOn(points: number[], lines: number[], within: number) {
  let best: { by: number; line: number } | null = null;
  for (const p of points) for (const line of lines) if (Math.abs(line - p) < (best ? Math.abs(best.by) : within)) best = { by: line - p, line };
  return best;
}
/** Corners keep the shape, sides trim it. The opposite corner or side stays put. */
function stretched(f: Frame, edge: Edge, dx: number, dy: number, l: Layout, lines?: { x: number[]; y: number[] }, within = 0): { frame: Frame; guide: Guide } {
  const size = pageSize(l), west = edge.includes("w"), north = edge.includes("n"), right = f.x + f.w, bottom = f.y + f.h, guide: Guide = { page: f.page };
  let { w, h } = f;
  const roomX = west ? right : size.w - f.x, roomY = north ? bottom : size.h - f.y;
  const side = (len: number) => (west ? right - len : f.x + len), foot = (len: number) => (north ? bottom - len : f.y + len);
  if (edge.length === 2) {
    const shape = f.w / f.h, by = ((west ? -dx : dx) * f.w + (north ? -dy : dy) * f.h) / (f.w ** 2 + f.h ** 2);
    w = f.w * (1 + by);
    const c = lines && catchOn([side(w)], lines.x, within), r = lines && !c ? catchOn([foot(w / shape)], lines.y, within) : null;
    if (c) { w = Math.abs(c.line - (west ? right : f.x)); guide.x = c.line; } else if (r) { w = Math.abs(r.line - (north ? bottom : f.y)) * shape; guide.y = r.line; }
    w = clamp(w, PHOTO_LEAST * Math.max(1, shape), Math.min(roomX, roomY * shape));
    h = w / shape;
  } else if (edge === "e" || edge === "w") {
    w = f.w + (west ? -dx : dx);
    const c = lines && catchOn([side(w)], lines.x, within);
    if (c) { w = Math.abs(c.line - (west ? right : f.x)); guide.x = c.line; }
    w = clamp(w, PHOTO_LEAST, roomX);
  } else {
    h = f.h + (north ? -dy : dy);
    const c = lines && catchOn([foot(h)], lines.y, within);
    if (c) { h = Math.abs(c.line - (north ? bottom : f.y)); guide.y = c.line; }
    h = clamp(h, PHOTO_LEAST, roomY);
  }
  return { frame: { page: f.page, w, h, x: west ? right - w : f.x, y: north ? bottom - h : f.y }, guide };
}

/** The chosen photograph can be dragged anywhere, and its grips change its size. Dragging one that isn't chosen chooses it. */
export function PhotoHandles({ editor, data, scale, sheets, settle }: { editor: Editor | null; data: DocumentData; scale: number; sheets: number; settle: () => void }) {
  const { one } = usePhotos(editor, data);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [busy, setBusy] = useState(false);
  const spot = useRef<HTMLDivElement>(null);
  const stop = useRef<((keep: boolean) => void) | null>(null);
  const now = useRef({ data, sheets, settle });
  useEffect(() => { now.current = { data, sheets, settle }; });
  useEffect(() => {
    const img = one && (editor!.view.nodeDOM(one.pos) as HTMLElement | null)?.querySelector("img"), root = spot.current?.parentElement;
    const r = img?.getBoundingClientRect(), o = root?.getBoundingClientRect();
    const to = r && o && r.width ? { x: (r.left - o.left) / scale, y: (r.top - o.top) / scale, w: r.width / scale, h: r.height / scale } : null;
    setBox((was) => (was && to && Math.abs(was.x - to.x) + Math.abs(was.y - to.y) + Math.abs(was.w - to.w) + Math.abs(was.h - to.h) < 0.2) || was === to ? was : to);
  }, [one, editor, scale]);
  const text = textWidth(data.layout), width = (p: Photo) => tenth((p.place.w / text) * 100);
  const most = widest(data.layout);

  // A photograph in the middle of the words is resized in its line, so it never covers them.
  const sized = (from: Photo, mm: number, free: boolean) => {
    let w = Math.max(10, Math.min(most, (mm / text) * 100));
    if (!free) for (const at of [100 / 3, halfWidth(data.layout), 100, most]) if (Math.abs(at - w) < 1.6) w = at;
    return { width: tenth(w), ratio: from.attrs.ratio };
  };
  const trimmed = (from: Photo, mm: number) => {
    const own = from.file.w / from.file.h, ratio = from.place.w / Math.max(12, mm + from.place.words);
    return { width: width(from), ratio: Math.abs(ratio / own - 1) < 0.03 ? null : Math.min(6, Math.max(0.25, +ratio.toFixed(3))) };
  };
  const inLine = (p: Photo) => !p.place.free && p.pos < wordsEnd(editor!.state.doc);
  const inLineTo = (p: Photo, edge: Edge, dx: number, dy: number, free: boolean) => {
    const both = p.place.align === "center" && !p.place.beside ? 2 : 1; // Grows both ways when it stands in the middle.
    return edge === "n" || edge === "s" ? trimmed(p, p.place.h + (edge === "s" ? dy : -dy)) : sized(p, p.place.w + both * (edge.includes("e") ? dx : -dx), free);
  };

  /** Follows the pointer until it is let go, wherever it goes. */
  const follow = useCallback((e: { clientX: number; clientY: number; pointerId: number }, kind: "move" | Edge, photo: Photo, plain?: (dx: number, dy: number, free: boolean) => Record<string, unknown>) => {
    if (!editor) return;
    stop.current?.(false);
    const first = { x: e.clientX, y: e.clientY }, view = editor.view, l = now.current.data.layout, scroller = view.dom.closest<HTMLElement>(".dots");
    let last = { ...first, alt: false }, it: Lifted | null = null, to: Frame | null = null, line: Record<string, unknown> | null = null, began = false, frame = 0, start = { x: 0, y: 0 };
    const place = () => {
      const on = paper(editor, l), p = on.at(last.x, last.y), dx = p.x - start.x, dy = p.y - start.y, within = last.alt ? 0 : 6 / on.mm;
      if (plain) { line = plain(dx, dy, last.alt); return tryPhoto(view, [{ pos: photo.pos, attrs: line }], photo.pos); }
      if (!it) return;
      if (kind !== "move") { const got = stretched(it.from, kind, dx, dy, l, stops(l, it.others, it.from.page), within); to = got.frame; setGuide(got.guide); return showAt(editor, l, it, to); }
      const { w, h } = it.from;
      let x = clamp(it.from.x + dx, 0, on.w - w);
      const top = it.from.page * on.stride + it.from.y + dy, page = clamp(Math.floor((top + h / 2) / on.stride), 0, now.current.sheets - 1);
      let y = clamp(top - page * on.stride, 0, on.h - h);
      const s = stops(l, it.others, page), cx = catchOn([x, x + w / 2, x + w], s.x, within), cy = catchOn([y, y + h / 2, y + h], s.y, within);
      if (cx) x = clamp(x + cx.by, 0, on.w - w);
      if (cy) y = clamp(y + cy.by, 0, on.h - h);
      to = { page, x, y, w, h };
      setGuide({ page, x: cx?.line, y: cy?.line });
      showAt(editor, l, it, to);
    };
    // Holding it near the top or bottom of the window brings the next page.
    const roll = () => {
      frame = requestAnimationFrame(roll);
      if (!scroller || !began) return;
      const r = scroller.getBoundingClientRect(), up = r.top + 56 - last.y, down = last.y - (r.bottom - 56), by = up > 0 ? -Math.min(20, up / 3) : down > 0 ? Math.min(20, down / 3) : 0, was = scroller.scrollTop;
      if (by) { scroller.scrollTop += by; if (scroller.scrollTop !== was) place(); }
    };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      last = { x: m.clientX, y: m.clientY, alt: m.altKey };
      if (!began) {
        if (Math.hypot(last.x - first.x, last.y - first.y) < 4) return;
        start = paper(editor, l).at(first.x, first.y);
        if (!plain && !(it = lift(editor, now.current.data, photo.pos, now.current.settle))) return;
        began = true; setBusy(true);
        frame = requestAnimationFrame(roll);
      }
      place();
    };
    const end = (keep: boolean) => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", off); window.removeEventListener("keydown", key, true);
      stop.current = null;
      if (!began || editor.isDestroyed) return;
      setBusy(false); setGuide(null);
      if (keep && line) setPhotos(view, [{ pos: photo.pos, attrs: line }]);
      else if (keep && it && to) leaveAt(editor, l, it, to, now.current.settle);
      else { tryPhoto(view, null); now.current.settle(); }
    };
    const up = (m: PointerEvent) => { if (m.pointerId === e.pointerId) end(true); }, off = (m: PointerEvent) => { if (m.pointerId === e.pointerId) end(false); };
    const key = (k: KeyboardEvent) => { k.preventDefault(); k.stopPropagation(); if (k.key === "Escape") end(false); }; // Typing halfway through would pull the page from under it.
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", off); window.addEventListener("keydown", key, true);
    stop.current = end;
  }, [editor]);
  useEffect(() => () => stop.current?.(false), []);

  // With a mouse, one press both chooses a photograph and picks it up. A finger scrolls the page until one has been chosen.
  useEffect(() => {
    const root = spot.current?.parentElement;
    if (!editor || !root) return;
    const onPhoto = (e: Event) => { const el = (e.target as HTMLElement).closest?.(".doc-photo"); return el && e.target instanceof HTMLImageElement && editor.view.dom.contains(el) ? el : null; };
    const choose = (el: Element) => {
      const photo = photosIn(editor.state, now.current.data).find((p) => { const d = editor.view.nodeDOM(p.pos); return d instanceof HTMLElement && (d === el || d.contains(el)); });
      if (photo) editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, photo.pos)));
      return photo;
    };
    const press = (e: PointerEvent) => {
      const el = e.pointerType !== "touch" && !e.button && !e.shiftKey ? onPhoto(e) : null;
      if (!el) return;
      editor.view.focus();
      const photo = choose(el);
      if (photo) follow(e, "move", photo);
    };
    const tap = (e: Event) => { const el = (e as PointerEvent).pointerType === "touch" && onPhoto(e); if (el) choose(el); }; // Without the keyboard coming up.
    const hold = (e: Event) => { if (onPhoto(e)) e.preventDefault(); };
    const keys = (e: KeyboardEvent) => {
      const s = editor.state.selection;
      if (!(s instanceof NodeSelection) || s.node.type.name !== "photo" || !editor.view.dom.contains(e.target as globalThis.Node) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") { e.preventDefault(); return editor.view.dispatch(editor.state.tr.setSelection(Selection.near(editor.state.doc.resolve(wordsEnd(editor.state.doc)), -1))); }
      const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key] ?? [0, 0];
      if (!spotOf(s.node.attrs) || (!dx && !dy)) return;
      e.preventDefault(); e.stopPropagation();
      const { data: d, settle: lay } = now.current, it = lift(editor, d, s.from, lay), by = e.shiftKey ? 10 : 1, size = pageSize(d.layout);
      if (it) leaveAt(editor, d.layout, it, { ...it.from, x: clamp(it.from.x + dx * by, 0, size.w - it.from.w), y: clamp(it.from.y + dy * by, 0, size.h - it.from.h) }, lay);
    };
    root.addEventListener("pointerdown", press, true); root.addEventListener("click", tap, true); root.addEventListener("mousedown", hold, true); root.addEventListener("dragstart", hold, true); root.addEventListener("keydown", keys, true);
    return () => { root.removeEventListener("pointerdown", press, true); root.removeEventListener("click", tap, true); root.removeEventListener("mousedown", hold, true); root.removeEventListener("dragstart", hold, true); root.removeEventListener("keydown", keys, true); };
  }, [editor, follow]);

  const grab = (e: React.PointerEvent<HTMLElement>) => {
    const kind = e.currentTarget.dataset.grip as "move" | Edge;
        if (e.button || !one) return;
    e.preventDefault(); e.stopPropagation();
    if (kind === "move" && e.pointerType !== "touch") editor!.view.focus();
    follow(e, kind, one, kind !== "move" && inLine(one) ? (dx, dy, free) => inLineTo(one, kind, dx, dy, free) : undefined);
  };
  const keys = (edge: Edge) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (!by || !one) return;
    e.preventDefault();
    const n = by * (e.shiftKey ? 10 : 2), dx = edge.includes("w") ? -n : n, dy = edge.includes("n") ? -n : n;
    if (inLine(one)) return setPhotos(editor!.view, [{ pos: one.pos, attrs: inLineTo(one, edge, dx, dy, true) }]);
    const it = lift(editor!, data, one.pos, settle);
    if (it) leaveAt(editor!, data.layout, it, stretched(it.from, edge, dx, dy, data.layout).frame, settle);
  };
  const s = 1 / scale, line = one && inLine(one); // Grips stay the same size however far the page is zoomed.
  const small = box && Math.min(box.w, box.h) * scale < 76;
  const shown = one && EDGES.filter((x) => (x.length === 2 ? !line || one.place.beside || one.place.align === "center" || x.includes(one.place.align === "left" ? "e" : "w") : !small && (!line || x === "n" || x === "s")));
  const page = pageSize(data.layout), top = guide ? guide.page * (page.h * MM + SHEET_GAP) : 0;
  return (
    <div ref={spot} className="contents">
      {guide?.x !== undefined && <div aria-hidden className="pointer-events-none absolute z-10 bg-[#ff4f9f]" style={{ left: guide.x * MM - s, top, width: 2 * s, height: page.h * MM }} />}
      {guide?.y !== undefined && <div aria-hidden className="pointer-events-none absolute z-10 bg-[#ff4f9f]" style={{ left: 0, top: top + guide.y * MM - s, width: page.w * MM, height: 2 * s }} />}
      {box && one && (
        <div data-grip="move" onPointerDown={grab} title="Drag to move" className={cn("absolute z-10 touch-none select-none", busy ? "cursor-grabbing" : "cursor-grab")} style={{ left: box.x, top: box.y, width: box.w, height: box.h, outline: `${2.5 * s}px solid var(--ink)` }}>
          {shown!.map((x) => (
            <button key={x} type="button" data-grip={x} onPointerDown={grab} onKeyDown={keys(x)}
              aria-label={x.length === 1 ? "Trim the photograph. Drag, or use the arrow keys." : "Resize the photograph. Drag, or use the arrow keys."} title={x.length === 1 ? "Drag to trim" : "Drag to resize"}
              className={cn("absolute grid size-8 touch-none place-items-center", CURSOR[x], busy && "opacity-0")}
              style={{ left: x.includes("w") ? 0 : x.includes("e") ? "100%" : "50%", top: x.includes("n") ? 0 : x.includes("s") ? "100%" : "50%", transform: `translate(-50%, -50%) scale(${s})` }}>
              <span className={cn("rounded-full border-[2.5px] border-ink bg-sand", x.length === 2 ? "size-4" : x === "n" || x === "s" ? "h-3 w-7" : "h-7 w-3")} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
const SHAPES = [["As it was taken", null], ["Wide", 1.5], ["Landscape", 4 / 3], ["Square", 1], ["Portrait", 3 / 4]] as const;

/** What can be done with the chosen photograph, in a bar over the page. */
export function PhotoBar({ editor, data, settle }: { editor: Editor | null; data: DocumentData; settle: () => void }) {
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
    const { doc, tr } = editor.state, end = wordsEnd(doc), back = all.filter((p) => p.place.free && p.pos < end), order = [...all.filter((p) => !back.includes(p)), ...back];
    const sizes = arrange(order.map((p) => ({ f: p.file })), l, across, down);
    order.forEach((p, k) => { for (const [key, v] of Object.entries({ at: null, ...sizes[k] })) tr.setNodeAttribute(p.pos, key, v); });
    // The ones placed among the words by hand go back to the others, after the text.
    const nodes = back.map((p) => tr.doc.nodeAt(p.pos)!), chosen = order.indexOf(one);
    [...back].reverse().forEach((p) => tr.delete(p.pos, p.pos + 1));
    let last = 0;
    tr.doc.forEach((n, at) => { if (n.type.name === "photo" || !isBlank(n)) last = at + n.nodeSize; });
    if (nodes.length) tr.insert(last, nodes);
    // An empty line between two photographs would keep them apart.
    const at: number[] = [], empty: number[] = [];
    tr.doc.forEach((n, p) => { if (n.type.name === "photo") at.push(p); });
    tr.doc.forEach((n, p, k) => { if (n.type.name === "paragraph" && !n.childCount && k && tr.doc.child(k - 1).type.name === "photo" && p < at.at(-1)!) empty.push(p); });
    empty.reverse().forEach((p) => tr.delete(p, p + 2));
    const spots: number[] = [];
    tr.doc.forEach((n, p) => { if (n.type.name === "photo") spots.push(p); });
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, spots[chosen] ?? spots[0])));
    settle();
  };
  const free = place.free, side = (v: PhotoAlign) => (free ? Math.abs(free.x - sideX(l, place.w, v)) < 0.3 : place.align === v);
  const wide = (w: number) => { const mm = (w / 100) * text; put({ width: w, ...(free && mm > text - 1 ? { at: { ...free, x: tenth((pageSize(l).w - mm) / 2) } } : {}) }); };
  const loosen = () => { const it = lift(editor, data, pos, settle); if (it) leaveAt(editor, l, it, it.from, settle); };
  const tick = (on: boolean) => <Check className={cn("ml-auto", !on && "invisible")} />;
  const near = (a: number, b: number) => Math.abs(a - b) < 0.8;
  const now = (place.w / text) * 100;
  return (
    <div role="toolbar" aria-label="Photograph" className="absolute left-1/2 top-3 z-20 flex h-12 max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-[14px] border-[2.5px] border-ink bg-surface px-1.5 shadow-float [scrollbar-width:none]">
      {([["left", "Left", AlignLeft], ["center", "Centre", AlignCenter], ["right", "Right", AlignRight]] as const).map(([v, label, I]) => <B key={v} label={label} on={side(v)} onClick={() => alignPhoto(editor, data, v)}><I /></B>)}
      <Line />
      <Menu align="start" trigger={<button className={cn(drop, "tnum")} aria-label={`Size, now ${share}% of the text width`}>{share}%<ChevronDown /></button>}>
        {([["A third", Math.floor((halfWidth(l) * 2 - 1.2) / 3 * 10) / 10], ["Half, two side by side", halfWidth(l)], ["Three quarters", 75], ["As wide as the text", 100], ["Out to the border", most]] as const).map(([label, w]) => <MenuItem key={label} onSelect={() => wide(w)}>{label}{tick(near(now, w))}</MenuItem>)}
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
          <MenuItem onSelect={() => setPhotos(editor.view, all.map((p) => ({ pos: p.pos, attrs: { width: tenth(now), ratio, ...(p.place.free ? {} : { align: attrs.align ?? null }) } })))}>Make the rest match this one</MenuItem>
        </Menu>
        <Line />
        <B label="Move earlier" disabled={i < 1} onClick={() => swap(-1)}><ArrowLeft /></B><B label="Move later" disabled={i === all.length - 1} onClick={() => swap(1)}><ArrowRight /></B>
      </>}
      <Line />
      {free ? <B label="Back in line with the text" onClick={() => { put({ at: null }); settle(); }}><WrapText /></B> : <B label="Place it by hand: then drag it, or use the arrow keys" onClick={() => { loosen(); editor.view.focus(); }}><Move /></B>}
      <input aria-label="Caption" value={typeof attrs.caption === "string" ? attrs.caption : ""} maxLength={200} placeholder="Write a caption" onChange={(e) => put({ caption: e.target.value })} className="h-8.5 w-44 shrink-0 rounded-[9px] border-2 border-ink px-2.5 text-sm outline-none placeholder:text-mute focus:bg-sand-soft" />
      <B label="Remove" onClick={() => editor.chain().focus().deleteSelection().run()}><Trash2 /></B>
    </div>
  );
}
