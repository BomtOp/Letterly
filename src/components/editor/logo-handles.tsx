"use client";
import { useRef, useState } from "react";
import { MARK_MAX, MARK_MIN, pageSize, pinMarks, placeMarks, type PlacedMark } from "@/engine/layout";
import type { Context, Layout } from "@/engine/types";
import { MM } from "../doc/page-view";

const SNAP = 1.3; // mm
const round = (n: number) => Math.round(n * 100) / 100;
type Drag = { index: number; resize: boolean; x: number; y: number; mark: PlacedMark; others: PlacedMark[]; layout: Layout; moving: boolean };

/** The nearest line worth lining up with, if one is close. */
function snap(edges: number[], lines: number[]): { by: number; line: number } | null {
  let best: { by: number; line: number } | null = null;
  for (const line of lines) for (const e of edges) if (Math.abs(line - e) <= SNAP && (!best || Math.abs(line - e) < Math.abs(best.by))) best = { by: line - e, line };
  return best;
}

/** Grips laid over the logos on the first page. The logos themselves are drawn with the page, so what moves is what prints. */
export function LogoHandles({ layout, context, scale, onLayout }: { layout: Layout; context: Context; scale: number; onLayout: (l: Layout) => void }) {
  const drag = useRef<Drag | null>(null);
  const [lines, setLines] = useState<{ x?: number; y?: number }>({});
  const page = pageSize(layout);
  const marks = placeMarks(layout, context);

  const put = (from: Layout, index: number, to: { x: number; y: number; size?: number }) =>
    onLayout({ ...from, marks: pinMarks(from, context).map((m, i) => (i === index ? { ...m, at: { x: round(to.x), y: round(to.y) }, size: round(to.size ?? m.size ?? from.marksBox.height) } : m)) });
  const sized = (m: PlacedMark, by: number) => {
    const most = Math.min(MARK_MAX, m.size * Math.min((page.w - m.x) / m.box.w, (page.h - m.y) / m.box.h));
    return Math.max(MARK_MIN, Math.min(most, m.size * (1 + by / m.box.w)));
  };

  const down = (m: PlacedMark, resize: boolean) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { index: m.index, resize, x: e.clientX, y: e.clientY, mark: m, others: marks.filter((o) => o.index !== m.index), layout, moving: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const px = [e.clientX - d.x, e.clientY - d.y];
    if (!d.moving && Math.hypot(...px) < 4) return; // A press isn't a move.
    d.moving = true;
    const [dx, dy] = px.map((n) => n / (MM * scale)), m = d.mark;
    if (d.resize) return put(d.layout, d.index, { x: m.x, y: m.y, size: sized(m, Math.max(dx, (dy * m.box.w) / m.box.h)) });
    let x = Math.max(0, Math.min(page.w - m.box.w, m.x + dx)), y = Math.max(0, Math.min(page.h - m.box.h, m.y + dy));
    const { margins: g } = layout, across = [0, m.box.w / 2, m.box.w], along = [0, m.box.h / 2, m.box.h];
    const sx = e.altKey ? null : snap([x + across[1]], [page.w / 2]) ?? snap([x, x + across[2]], [g.left, page.w - g.right, ...d.others.flatMap((o) => [o.x, o.x + o.box.w])]);
    const sy = e.altKey ? null : snap([y + along[1]], d.others.map((o) => o.y + o.box.h / 2)) ?? snap([y, y + along[2]], [g.top, ...d.others.flatMap((o) => [o.y, o.y + o.box.h])]);
    x += sx?.by ?? 0; y += sy?.by ?? 0;
    setLines({ x: sx?.line, y: sy?.line });
    put(d.layout, d.index, { x, y });
  };
  const up = () => { drag.current = null; setLines({}); };
  const keys = (m: PlacedMark, resize: boolean) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by) return;
    e.preventDefault();
    const n = e.shiftKey ? 5 : 1;
    if (resize) return put(layout, m.index, { x: m.x, y: m.y, size: sized(m, (by[0] || -by[1]) * n) });
    put(layout, m.index, { x: Math.max(0, Math.min(page.w - m.box.w, m.x + by[0] * n)), y: Math.max(0, Math.min(page.h - m.box.h, m.y + by[1] * n)) });
  };
  const on = (m: PlacedMark, resize: boolean) => ({ onPointerDown: down(m, resize), onPointerMove: move, onPointerUp: up, onPointerCancel: up, onKeyDown: keys(m, resize) });

  return (
    <>
      {marks.map((m) => (
        <div key={m.index} className="group absolute" style={{ left: `${m.x}mm`, top: `${m.y}mm`, width: `${m.box.w}mm`, height: `${m.box.h}mm` }}>
          <button type="button" {...on(m, false)} aria-label={`Move ${m.name} logo. Drag it, or use the arrow keys.`} title="Drag to move"
            className="absolute inset-0 cursor-grab touch-none rounded-[3px] outline-2 outline-offset-2 outline-transparent hover:outline-ink/35 focus-visible:outline-ink active:cursor-grabbing active:outline-ink" />
          <button type="button" {...on(m, true)} aria-label={`Resize ${m.name} logo. Drag it, or use the arrow keys.`} title="Drag to resize"
            className="absolute -bottom-3 -right-3 grid size-6 cursor-nwse-resize touch-none place-items-center opacity-0 transition-opacity duration-100 focus-visible:opacity-100 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
            <span className="size-3 rounded-full border-2 border-ink bg-white" />
          </button>
        </div>
      ))}
      {lines.x !== undefined && <div aria-hidden className="pointer-events-none absolute top-0 w-px bg-ink/50" style={{ left: `${lines.x}mm`, height: `${page.h}mm` }} />}
      {lines.y !== undefined && <div aria-hidden className="pointer-events-none absolute left-0 h-px bg-ink/50" style={{ top: `${lines.y}mm`, width: `${page.w}mm` }} />}
    </>
  );
}
