import type { AssetRef, Context, Layout, LogoMark } from "./types";

/** Measured from a real letter the college sends: banner across the top, logos beside the date, thin page border. */
export const DEFAULT_LAYOUT: Layout = {
  orientation: "portrait",
  margins: { top: 39, right: 22.5, bottom: 20, left: 20.5 },
  font: "tinos",
  size: 12,
  leading: 1.15,
  header: { mode: "banner", firstPageOnly: true, top: 12.7, left: 13.8, width: 182.4 },
  marks: [{ slot: "club" }, { slot: "department" }],
  marksBox: { show: true, side: "right", top: 34.5, edge: 12.5, height: 26, gap: 3 },
  frame: { show: true, inset: { top: 11.4, right: 11, bottom: 8.4, left: 11 } },
  footer: { show: true, text: "", pageNumbers: false, align: "left", bottom: 9 },
  sign: true,
  watermark: false, // Letters are often printed as drafts and signed by hand.
  signatures: [],
};

export const FONTS = {
  tinos: { label: "Times", css: `Tinos, "Times New Roman", serif`, word: "Times New Roman" },
  arimo: { label: "Arial", css: `Arimo, Arial, sans-serif`, word: "Arial" },
  source: { label: "Source Serif", css: `"Source Serif 4", Georgia, serif`, word: "Georgia" },
  figtree: { label: "Figtree", css: `Figtree, "Helvetica Neue", sans-serif`, word: "Calibri" },
} as const;

export const MARK_MIN = 8, MARK_MAX = 90;

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown, fallback: number, min: number, max: number) =>
  typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback;
const oneOf = <T extends string>(x: unknown, all: readonly T[], fallback: T): T => (all.includes(x as T) ? (x as T) : fallback);

/** Lay partial settings over full ones. Everything is checked, because layouts are stored as JSON and read back later. */
export function mergeLayout(...parts: unknown[]): Layout {
  let out: Layout = structuredClone(DEFAULT_LAYOUT);
  for (const p of parts) {
    if (!isObject(p)) continue;
    const m = isObject(p.margins) ? p.margins : {};
    const h = isObject(p.header) ? p.header : {};
    const b = isObject(p.marksBox) ? p.marksBox : {};
    const f = isObject(p.frame) ? p.frame : {};
    const i = isObject(f.inset) ? f.inset : {};
    const t = isObject(p.footer) ? p.footer : {};
    out = {
      orientation: oneOf(p.orientation, ["portrait", "landscape"], out.orientation),
      margins: {
        top: num(m.top, out.margins.top, 5, 120), right: num(m.right, out.margins.right, 5, 60),
        bottom: num(m.bottom, out.margins.bottom, 5, 80), left: num(m.left, out.margins.left, 5, 60),
      },
      font: oneOf(p.font, ["tinos", "arimo", "source", "figtree"], out.font),
      size: num(p.size, out.size, 8, 24),
      leading: num(p.leading, out.leading, 1, 2.5),
      letterhead_asset_id: typeof p.letterhead_asset_id === "string" ? p.letterhead_asset_id || undefined : out.letterhead_asset_id,
      header: {
        mode: oneOf(h.mode, ["banner", "composed", "none"], out.header.mode),
        firstPageOnly: typeof h.firstPageOnly === "boolean" ? h.firstPageOnly : out.header.firstPageOnly,
        top: num(h.top, out.header.top, 0, 60), left: num(h.left, out.header.left, 0, 60), width: num(h.width, out.header.width, 40, 297),
      },
      marks: Array.isArray(p.marks)
        ? p.marks.filter(isObject).slice(0, 6).map((x) => ({
            slot: oneOf(x.slot, ["club", "club2", "department", "college", "asset"], "asset"),
            ...(typeof x.asset_id === "string" ? { asset_id: x.asset_id } : {}),
            ...(isObject(x.at) ? { at: { x: num(x.at.x, 0, 0, 297), y: num(x.at.y, 0, 0, 297) } } : {}),
            ...(typeof x.size === "number" ? { size: num(x.size, out.marksBox.height, MARK_MIN, MARK_MAX) } : {}),
          }))
        : out.marks,
      marksBox: {
        show: typeof b.show === "boolean" ? b.show : out.marksBox.show,
        side: oneOf(b.side, ["left", "right"], out.marksBox.side),
        top: num(b.top, out.marksBox.top, 0, 120), edge: num(b.edge, out.marksBox.edge, 0, 60),
        height: num(b.height, out.marksBox.height, 8, 60), gap: num(b.gap, out.marksBox.gap, 0, 20),
      },
      frame: {
        show: typeof f.show === "boolean" ? f.show : out.frame.show,
        inset: {
          top: num(i.top, out.frame.inset.top, 0, 40), right: num(i.right, out.frame.inset.right, 0, 40),
          bottom: num(i.bottom, out.frame.inset.bottom, 0, 40), left: num(i.left, out.frame.inset.left, 0, 40),
        },
      },
      footer: {
        show: typeof t.show === "boolean" ? t.show : out.footer.show,
        text: typeof t.text === "string" ? t.text.slice(0, 200) : out.footer.text,
        pageNumbers: typeof t.pageNumbers === "boolean" ? t.pageNumbers : out.footer.pageNumbers,
        align: oneOf(t.align, ["left", "center", "right"], out.footer.align),
        bottom: num(t.bottom, out.footer.bottom, 0, 40),
      },
      sign: typeof p.sign === "boolean" ? p.sign : out.sign,
      watermark: typeof p.watermark === "boolean" ? p.watermark : out.watermark,
      signatures: Array.isArray(p.signatures)
        ? p.signatures.filter(isObject).slice(0, 6).flatMap((s): Layout["signatures"] =>
            typeof s.person_id === "string" && s.person_id ? [{ person_id: s.person_id }]
            : typeof s.role === "string" && s.role ? [{ role: s.role, label: String(s.label ?? "").slice(0, 80) }] : [])
        : out.signatures,
    };
  }
  return out;
}

export const pageSize = (l: Layout) => (l.orientation === "landscape" ? { w: 297, h: 210 } : { w: 210, h: 297 });

/** Where the text starts on a page. Later pages don't leave room for a letterhead that isn't there. */
export function textTop(l: Layout, page: number): number {
  if (page === 0 || !l.header.firstPageOnly || l.header.mode === "none") return l.margins.top;
  return Math.min(l.margins.top, (l.frame.show ? l.frame.inset.top : 8) + 9);
}
export const textHeight = (l: Layout, page: number) => pageSize(l).h - textTop(l, page) - l.margins.bottom;

/** Logos come in every shape, so each gets the same area rather than the same height: a wide lockup is no louder than a round seal. */
export function markSize(a: Pick<AssetRef, "w" | "h">, box: number): { w: number; h: number } {
  const ratio = a.w / a.h;
  let h = Math.sqrt((0.93 * box) ** 2 / ratio);
  let w = h * ratio;
  const k = Math.min(1, box / h, (box * 1.75) / w);
  h *= k; w *= k;
  return { w: +w.toFixed(2), h: +h.toFixed(2) };
}

/** A logo and where it stands on the first page. `index` is its place in the layout's list, `band` the height it keeps clear of text. */
export type PlacedMark = AssetRef & { index: number; x: number; y: number; box: { w: number; h: number }; size: number; band: { top: number; bottom: number }; wrap: boolean };

/** Text moves aside for logos beside the opening lines. Further down there are tables and signatures, which can't, so a logo there lies on the page like a stamp. */
const WRAP_DEPTH = 60;

const markAsset = (m: LogoMark, c: Context) =>
  m.slot === "club" ? c.club?.logo : m.slot === "club2" ? c.club2?.logo : m.slot === "department" ? c.department?.logo : m.slot === "college" ? c.college_logo : c.assets?.[m.asset_id ?? ""];

export function placeMarks(l: Layout, c: Context): PlacedMark[] {
  if (!l.marksBox.show) return [];
  const { w, h } = pageSize(l), b = l.marksBox;
  const seen = new Set<string>();
  const all = l.marks.flatMap((m, index) => {
    const a = markAsset(m, c);
    if (!a || seen.has(a.id)) return [];
    seen.add(a.id);
    const size = m.size ?? b.height;
    return [{ a, index, at: m.at, size, box: markSize(a, size) }];
  });
  const row = all.filter((m) => !m.at);
  const total = row.reduce((s, m) => s + m.box.w, 0) + Math.max(0, row.length - 1) * b.gap;
  let next = b.side === "right" ? w - b.edge - total : b.edge;
  return all.map(({ a, index, at, size, box }) => {
    const x = at ? Math.max(0, Math.min(at.x, w - box.w)) : next;
    const y = at ? Math.max(0, Math.min(at.y, h - box.h)) : b.top + (b.height - box.h) / 2;
    if (!at) next += box.w + b.gap;
    const band = at ? { top: y, bottom: y + box.h } : { top: b.top, bottom: b.top + b.height };
    return { ...a, index, x: +x.toFixed(2), y: +y.toFixed(2), box, size, band, wrap: band.top < l.margins.top + WRAP_DEPTH };
  });
}

/** An example always shows a club's logo beside the department's, even where the letter itself would leave them off. */
export const exampleLayout = (l: Layout): Layout => ({ ...l, marksBox: { ...l.marksBox, show: true }, marks: [{ slot: "club" }, { slot: "department" }] });

/** Fix every logo where it stands now, so that moving one doesn't shift the others. */
export function pinMarks(l: Layout, c: Context): LogoMark[] {
  const now = placeMarks(l, c);
  return l.marks.map((m, i) => {
    const p = now.find((x) => x.index === i);
    return p ? { ...m, at: { x: p.x, y: p.y }, size: p.size } : m;
  });
}

/** Put the logos back in their row. */
export const unpinMarks = (marks: LogoMark[]): LogoMark[] => marks.map(({ slot, asset_id }) => (asset_id ? { slot, asset_id } : { slot }));

/** Add a logo. If the others have been moved by hand it goes beside them instead of on top of them. */
export function addMark(l: Layout, c: Context, mark: LogoMark, index = l.marks.length): LogoMark[] {
  const put = (m: LogoMark) => [...l.marks.slice(0, index), m, ...l.marks.slice(index)];
  const now = placeMarks(l, c), a = markAsset(mark, c);
  if (!a || !now.length || !l.marks.some((m) => m.at)) return put(mark);
  const first = now.reduce((p, q) => (q.x < p.x ? q : p));
  const box = markSize(a, first.size), gap = l.marksBox.gap;
  const x = first.x - gap - box.w;
  const at = x >= 5 ? { x, y: first.y + (first.box.h - box.h) / 2 } : { x: first.x, y: Math.max(...now.map((m) => m.y + m.box.h)) + gap };
  return put({ ...mark, at: { x: +at.x.toFixed(2), y: +Math.max(0, at.y).toFixed(2) }, size: first.size });
}
