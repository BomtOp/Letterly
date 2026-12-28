import { pageSize, textHeight, textTop } from "./layout";
import type { DocumentData, Layout, Node } from "./types";

/** Millimetres between two photographs side by side, and below each row of them. */
export const PHOTO_GAP = 2, PHOTO_BELOW = 4;
const CAPTION = 8, LEAST = 2;
/** The smallest a photograph can be made, in millimetres. */
export const PHOTO_LEAST = 5;
/** Where somebody put a photograph by hand: its top left corner on the page, in millimetres. `page` counts from the page its place in the text is on, so it moves along when the text before it grows. */
export type Spot = { page: number; x: number; y: number; z: number };
export type PhotoAlign = "left" | "center" | "right";
/** Where a photograph stands: its size, and the room to its left and right, in millimetres. `beside` is true when it shares its row. */
export type PlacedPhoto = { w: number; h: number; left: number; right: number; at: string; align: PhotoAlign; cropped: boolean; /** Height its caption took from it. */ words: number; row: number; beside: boolean; free?: Spot };

const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : 0);
export const caption = (a?: Record<string, unknown>) => (typeof a?.caption === "string" ? a.caption.trim() : "");
export const textWidth = (l: Layout) => pageSize(l).w - l.margins.left - l.margins.right;
/** The page border is as far as a photograph can go, which is wider than the text. */
function reach(l: Layout) {
  const { left, right } = l.frame.show ? l.frame.inset : { left: 6, right: 6 }, page = pageSize(l).w;
  const from = Math.min(left + 0.7, l.margins.left), to = Math.max(page - right - 0.7, page - l.margins.right);
  return { from: from - l.margins.left, w: to - from };
}
/** Widths are kept as a share of the text, so 100 is as wide as the text and `widest` meets the border. */
export const widest = (l: Layout) => Math.floor((reach(l).w / textWidth(l)) * 1000) / 10;
export const halfWidth = (l: Layout, across = 100) => Math.floor(((across - (PHOTO_GAP / textWidth(l)) * 100) / 2) * 10) / 10;

export function photoSize(a: Record<string, unknown> | undefined, f: { w: number; h: number }, l: Layout) {
  const own = f.w / f.h, ratio = n(a?.ratio) || own, text = textWidth(l);
  // Photographs from before they could be resized have no width of their own.
  const w = n(a?.width) ? Math.min(reach(l).w, (n(a?.width) / 100) * text) : a?.size === "half" ? Math.min(text / 2 - 2.2, 86 * ratio) : Math.min(text, 116 * ratio);
  const words = caption(a) ? CAPTION : 0, most = textHeight(l, 1) - 1;
  // A trimmed photograph gives its caption room out of its own height, so a page that was full stays full.
  if (n(a?.ratio)) { const all = Math.min(most, w / ratio), h = Math.max(10, all - words); return { w: all * ratio, h, words, cropped: Math.abs((all * ratio) / h / own - 1) > 0.01 }; }
  const h = Math.min(most - words, w / ratio);
  return { w: h * ratio, h, words: 0, cropped: false };
}

export const spotOf = (a?: Record<string, unknown>): Spot | null => {
  const s = a?.at as Partial<Spot> | null | undefined;
  return s && typeof s === "object" ? { page: Math.round(n(s.page)), x: n(s.x), y: n(s.y), z: n(s.z) } : null;
};
/** A photograph that was put somewhere by hand keeps its size and place whatever else is on the page, and always stays on the paper. */
function placeFree(a: Record<string, unknown>, f: { w: number; h: number }, l: Layout, spot: Spot): PlacedPhoto {
  const page = pageSize(l), own = f.w / f.h, ratio = n(a.ratio) || own;
  const w = Math.min(page.w, page.h * ratio, n(a.width) ? (n(a.width) / 100) * textWidth(l) : photoSize(a, f, l).w), h = w / ratio, focus = n(a.focus) || 50;
  const free = { ...spot, x: Math.max(0, Math.min(spot.x, page.w - w)), y: Math.max(0, Math.min(spot.y, page.h - h)) };
  return { w, h, left: 0, right: 0, at: `${focus}% ${focus}%`, align: "center", cropped: Math.abs(ratio / own - 1) > 0.01, words: 0, row: -1, beside: false, free };
}
/** Where new photographs go once others have been placed by hand: two to a page, on pages after theirs, so nothing is covered. */
export function nextSpots(list: { w: number; h: number }[], after: number, l: Layout): Record<string, unknown>[] {
  const text = textWidth(l), half = textHeight(l, 1) / 2, top = textTop(l, 1);
  return list.map((f, i) => {
    const w = Math.min(text, (half - 10) * (f.w / f.h));
    return { width: +((w / text) * 100).toFixed(1), ratio: null, at: { page: after + 1 + Math.floor(i / 2), x: +(l.margins.left + (text - w) / 2).toFixed(1), y: +(top + (i % 2) * half).toFixed(1), z: 0 } };
  });
}

/** Neighbouring photographs share a row for as long as they fit. The page, the PDF and the Word file all use this. */
export function placePhotos(nodes: Node[], d: Pick<DocumentData, "files" | "layout">): Map<number, PlacedPhoto> {
  const out = new Map<number, PlacedPhoto>(), text = textWidth(d.layout), room = reach(d.layout);
  type One = { i: number; a: Record<string, unknown>; alone: boolean } & ReturnType<typeof photoSize>;
  let row: One[] = [], rows = 0;
  const total = (list: One[]) => list.reduce((s, p) => s + p.w, 0) + PHOTO_GAP * (list.length - 1);
  const close = () => {
    const all = total(row), align = (["left", "right"].includes(String(row[0]?.a.align)) ? row[0].a.align : "center") as PhotoAlign;
    const start = all > text ? room.from + (room.w - all) / 2 : align === "left" ? 0 : align === "right" ? text - all : (text - all) / 2;
    row.forEach((p, k) => {
      const focus = n(p.a.focus) || 50;
      out.set(p.i, { w: p.w, h: p.h, left: k ? PHOTO_GAP : start, right: k === row.length - 1 ? text - all - start - 0.05 : 0, at: `${focus}% ${focus}%`, align, cropped: p.cropped, words: p.words, row: rows, beside: row.length > 1 });
    });
    if (row.length) rows++;
    row = [];
  };
  nodes.forEach((x, i) => {
    const f = x.type === "photo" ? d.files[String(x.attrs?.id)] : undefined;
    if (!f) return void (x.type !== "photo" && close());
    const spot = spotOf(x.attrs);
    if (spot) return void out.set(i, placeFree(x.attrs!, f, d.layout, spot)); // It takes no room, so its neighbours stay as they are.
    const p: One = { i, a: x.attrs ?? {}, alone: !n(x.attrs?.width) && x.attrs?.size !== "half", ...photoSize(x.attrs, f, d.layout) };
    const next = [...row, p], all = total(next);
    if (row.length && (next.some((q) => q.alone) || (all > text + 0.2 && (all > room.w + 0.2 || next.some((q) => q.w > text * 0.7))))) close();
    row.push(p);
  });
  close();
  return out;
}
export const photoStyle = (p: PlacedPhoto) => `--w:${p.w.toFixed(2)}mm;--h:${p.h.toFixed(2)}mm;--l:${p.left.toFixed(2)}mm;--r:${p.right.toFixed(2)}mm;--at:${p.at}${p.free ? `;left:${p.free.x.toFixed(2)}mm;top:${p.free.y.toFixed(2)}mm;z-index:${1 + p.free.z}` : ""}`;

/** Sizes that fill each page the way the college's own reports do: so many across, so many down. */
export function arrange(list: { f: { w: number; h: number } }[], l: Layout, across: 1 | 2, down: number): Record<string, unknown>[] {
  const room = reach(l), text = textWidth(l);
  const h = (textHeight(l, 1) - 1 - PHOTO_BELOW * (down - 1)) / down;
  const put = (w: number) => ({ width: Math.floor((w / text) * 1000) / 10, ratio: +(w / h).toFixed(3), align: "center" });
  return list.map((p, i) => {
    const last = across === 2 && i === list.length - 1 && list.length % 2 === 1 && p.f.w > p.f.h; // One left over fills its row.
    return put(across === 1 || last ? room.w : (room.w - PHOTO_GAP) / 2);
  });
}

/** Keep only what a photograph may say about itself. */
export function cleanPhoto(a: Record<string, unknown>): Record<string, unknown> {
  const between = (x: unknown, lo: number, hi: number) => (n(x) ? Math.min(hi, Math.max(lo, n(x))) : 0);
  const width = between(a.width, a.at ? LEAST : 10, a.at ? 400 : 180), spot = spotOf(a), ratio = spot ? between(a.ratio, 0.03, 40) : between(a.ratio, 0.25, 6), focus = between(a.focus, 1, 100);
  const mm = (x: number) => +Math.min(297, Math.max(0, x)).toFixed(1);
  return {
    id: String(a.id ?? "").slice(0, 40), alt: String(a.alt ?? "").slice(0, 200),
    ...(a.size === "half" ? { size: "half" } : {}), ...(width ? { width: +width.toFixed(1) } : {}), ...(ratio ? { ratio: +ratio.toFixed(3) } : {}),
    ...(focus && focus !== 50 ? { focus: Math.round(focus) } : {}), ...(a.align === "left" || a.align === "right" ? { align: a.align } : {}),
    ...(spot ? { at: { page: Math.min(60, Math.max(-60, spot.page)), x: mm(spot.x), y: mm(spot.y), z: Math.min(900, Math.max(0, Math.round(spot.z))) } } : {}),
    ...(caption(a) ? { caption: caption(a).slice(0, 200) } : {}),
  };
}
