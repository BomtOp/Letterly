import { FONTS, pageSize, placeMarks, textHeight, textTop } from "./layout";
import { resolveField } from "./fields";
import { parseMarkup } from "./markup";
import { evaluateTableFormulas } from "./formulas";
import { qrSvg } from "./qr";
import { caption, photoStyle, placePhotos } from "./photos";
import type { DocumentData, Layout, Node } from "./types";

export type AssetUrl = (path: string) => string;

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const TAG = { bold: "strong", italic: "em", underline: "u", strike: "s" } as const;
const ALIGN = new Set(["left", "center", "right", "justify"]);
const alignStyle = (n: Node) => (ALIGN.has(n.attrs?.textAlign as string) ? ` style="text-align:${n.attrs!.textAlign}"` : "");
const span = (n: Node, k: string) => {
  const v = Number(n.attrs?.[k]);
  return Number.isInteger(v) && v > 1 && v < 30 ? ` ${k.toLowerCase()}="${v}"` : "";
};

const CLOSING = /^\W*(yours|sincerely|faithfully|respectfully|thank|regards|(with|warm|best|kind)\b.*\bregards)/i;
const plain = (s: string) => s.replace(/[\s.]+/g, " ").trim().toLowerCase();
/** A name somebody typed instead of using the blank: alone on its line, below "Yours sincerely" or the like. */
function typedName(blocks: Node[], name: string): Node | null {
  if (!plain(name)) return null;
  let closed = false, spot: Node | null = null;
  for (const n of blocks) {
    if (n.type !== "paragraph") continue;
    const lines: Node[][] = [[]];
    for (const c of n.content ?? []) c.type === "hardBreak" ? lines.push([]) : lines.at(-1)!.push(c);
    for (const line of lines) {
      if (!line.length || line.some((c) => c.type !== "text")) continue;
      const text = line.map((c) => c.text ?? "").join("");
      if (closed && plain(text.replace(/^[\s(]+|[\s),]+$/g, "")) === plain(name)) spot = line[0];
      else if (CLOSING.test(text)) closed = true;
    }
  }
  return spot;
}

/** Where the writer's signature goes: their name in the closing lines, the last one that starts a line of its own. */
export function signSpot(d: DocumentData): Node | null {
  if (!d.layout.sign || !d.signed?.sender) return null;
  const blocks = d.content.content;
  // A letter with a space for the writer among its signatures is signed there instead.
  if (blocks.some((n) => n.type === "signatures") && d.context.signatories?.some((s) => s.person_id === "sender")) return null;
  for (const n of [...blocks].reverse()) {
    if (n.type !== "paragraph") continue;
    const at = (n.content ?? []).findLastIndex((c, i, all) => c.type === "field" && c.attrs?.key === "sender.name" && (!i || all[i - 1].type === "hardBreak"));
    if (at >= 0) return n.content![at];
  }
  return typedName(blocks, d.context.sender?.name ?? "");
}
export const mineHtml = (mark: { image?: string; name?: string }) =>
  `<span class="doc-mine" contenteditable="false">${mark.image ? `<img src="${esc(mark.image)}" alt="Signature">` : `<small>Signed by ${esc(mark.name)}</small>`}</span>`;

/** An address line such as the recipient's department disappears when there is nothing to put in it. */
export function dropEmptyLines(nodes: Node[], d: DocumentData): Node[] {
  if (!nodes.some((n) => n.type === "field")) return nodes;
  const lines: Node[][] = [[]];
  for (const n of nodes) n.type === "hardBreak" ? lines.push([]) : lines.at(-1)!.push(n);
  const kept = lines.filter((line) => {
    const fields = line.filter((n) => n.type === "field");
    if (!fields.length || line.some((n) => n.type === "text" && n.text?.trim())) return true;
    return !fields.every((n) => {
      const r = resolveField(String(n.attrs?.key ?? ""), d);
      return r.builtIn && !r.text;
    });
  });
  return kept.flatMap((line, i) => (i ? [{ type: "hardBreak" }, ...line] : line));
}

/** True when every blank in here is a question that may be skipped, and was. */
function skipped(n: Node, d: DocumentData): boolean {
  let some = false, all = true;
  const walk = (x: Node) => {
    if (x.type === "field") {
      const f = d.fields.find((y) => y.key === x.attrs?.key);
      if (f) { some = true; if (f.required || (d.values[f.key] ?? "").trim()) all = false; }
    }
    x.content?.forEach(walk);
  };
  walk(n);
  return some && all;
}
/** What the page leaves out because nobody answered it: the sentence or table row, and a heading with nothing left under it. */
export function leftOut(nodes: Node[], d: DocumentData): Set<Node> {
  const out = new Set<Node>();
  nodes.forEach((n, i) => {
    if (n.type === "table") { n.content?.forEach((r) => { if (skipped(r, d)) out.add(r); }); return; }
    if (n.type !== "paragraph" || !skipped(n, d)) return;
    out.add(n);
    const after = nodes[i + 1], head = nodes[i - 1];
    const leads = head?.type === "heading" && head.content?.at(-1)?.text?.trimEnd().endsWith(":"); // "The students are:" says nothing alone.
    if (head?.type === "heading" && (leads || !after || ["heading", "table", "horizontalRule", "pageBreak", "signatures"].includes(after.type))) out.add(head);
  });
  return out;
}

/** A paragraph holding one long answer becomes as many paragraphs and lists as the writer typed. */
export function expand(nodes: Node[], d: DocumentData): Node[] {
  const gone = leftOut(nodes, d);
  return nodes.flatMap((n) => {
    if (gone.has(n)) return [];
    if (n.type === "table") {
      const content = n.content?.filter((r) => !gone.has(r)) ?? [];
      return content.length ? [evaluateTableFormulas({ ...n, content })] : [];
    }
    const only = n.type === "paragraph" && n.content?.length === 1 && n.content[0].type === "field" ? n.content[0] : null;
    const f = only && d.fields.find((x) => x.key === only.attrs?.key && x.type === "textarea");
    if (!f) return [n];
    const value = (d.values[f.key] ?? "").trim();
    if (!value) return [n]; // A blank to fill in by hand.
    return parseMarkup(value.replace(/\{\{|\}\}/g, ""), [], true).content.filter((b) => ["paragraph", "bulletList", "orderedList", "heading", "table"].includes(b.type));
  });
}

/** Only the node types below can ever reach a page: stored content is data, never markup. */
/** How wide each column is, as shares of the table, once somebody has dragged one. A column nobody touched splits what is left. */
export function colShares(table: Node, l: Layout): number[] | null {
  const cols = (table.content?.[0]?.content ?? []).flatMap((c) => {
    const span = Number(c.attrs?.colspan) || 1, w = c.attrs?.colwidth;
    return Array.from({ length: span }, (_, i) => (Array.isArray(w) && Number(w[i]) > 0 ? Number(w[i]) : 0));
  });
  if (!cols.some(Boolean)) return null;
  const free = cols.filter((w) => !w).length, set = cols.reduce((s, w) => s + w, 0);
  const text = ((pageSize(l).w - l.margins.left - l.margins.right) * 96) / 25.4;
  const each = free ? Math.max(40, (text - set) / free) : 0;
  return cols.map((w) => (w || each) / (set + each * free));
}

function render(n: Node, d: DocumentData, url: AssetUrl): string {
  const kids = () => (n.content ?? []).map((c) => render(c, d, url)).join("");
  switch (n.type) {
    case "text": {
      const text = (n.marks ?? []).reduce((s, m) => (Object.hasOwn(TAG, m.type) ? `<${TAG[m.type]}>${s}</${TAG[m.type]}>` : s), esc(n.text));
      return n === signSpot(d) ? mineHtml(d.signed!.sender) + text : text;
    }
    case "field": {
      const r = resolveField(String(n.attrs?.key ?? ""), d);
      const html = r.text ? esc(r.text).replace(/\n/g, "<br>") : `<span class="doc-blank">${"_".repeat(16)}</span>`;
      const text = (n.marks ?? []).reduce((s, m) => (Object.hasOwn(TAG, m.type) ? `<${TAG[m.type]}>${s}</${TAG[m.type]}>` : s), html);
      return n.attrs?.key === "sender.name" && n === signSpot(d) ? mineHtml(d.signed!.sender) + text : text;
    }
    case "hardBreak": return "<br>";
    case "paragraph": return `<p${alignStyle(n)}>${dropEmptyLines(n.content ?? [], d).map((c) => render(c, d, url)).join("")}</p>`;
    case "heading": { const l = n.attrs?.level === 1 ? 1 : 2; return `<h${l}${alignStyle(n)}>${kids()}</h${l}>`; }
    case "bulletList": return `<ul>${kids()}</ul>`;
    case "orderedList": return `<ol>${kids()}</ol>`;
    case "listItem": return `<li>${kids()}</li>`;
    case "table": {
      const shares = colShares(n, d.layout);
      const colgroup = shares ? `<colgroup>${shares.map((w) => `<col style="width:${(w * 100).toFixed(2)}%">`).join("")}</colgroup>` : "";
      return `<table>${colgroup}<tbody>${kids()}</tbody></table>`;
    }
    case "tableRow": return `<tr>${kids()}</tr>`;
    case "tableCell": return `<td${span(n, "colspan")}${span(n, "rowspan")}>${kids()}</td>`;
    case "tableHeader": return `<th${span(n, "colspan")}${span(n, "rowspan")}>${kids()}</th>`;
    case "horizontalRule": return "<hr>";
    case "pageBreak": return `<div class="doc-break"></div>`;
    case "signatures": return signaturesHtml(d, String(n.attrs?.align ?? "left"));
    default: return "";
  }
}

export function signaturesHtml(d: Pick<DocumentData, "context" | "signed" | "layout">, align: string): string {
  const all = d.context.signatories ?? [];
  if (!all.length) return "";
  return `<div class="doc-signs" data-align="${esc(align)}">${all.map((s) => {
    const own = s.person_id === "sender", mark = own && !d.layout.sign ? undefined : d.signed?.[s.person_id];
    const space = mark?.image ? `<img src="${esc(mark.image)}" alt="Signature">` : mark ? own ? `<small>Signed by ${esc(s.name)}</small>` : `<small>Approved by ${esc(s.name || mark.name)}<br>${esc(mark.on)}</small>` : "";
    return `<div class="doc-sign"><div class="doc-sign-space">${space}</div>${s.name ? `<b>${esc(s.name)}</b>${esc(s.line)}` : `<b>${esc(s.line)}</b>`}</div>`;
  }).join("")}</div>`;
}

/** The logos themselves. Where they stand is worked out once, for the page, the PDF and the Word file alike. */
const marksHtml = (l: Layout, d: Pick<DocumentData, "context">, url: AssetUrl) =>
  placeMarks(l, d.context).map((m) => `<img class="doc-mark" src="${esc(url(m.path))}" alt="${esc(m.name)}" style="left:${m.x}mm;top:${m.y}mm;width:${m.box.w}mm;height:${m.box.h}mm">`).join("");

/** Empty floats, shaped like the room the logos take, so the text runs round them wherever they stand. */
export function marksSpace(l: Layout, d: Pick<DocumentData, "context">): string {
  const page = pageSize(l).w, left = l.margins.left, right = page - l.margins.right, width = right - left, tall = textHeight(l, 0);
  const rooms = placeMarks(l, d.context).filter((m) => m.wrap && m.band.bottom > l.margins.top + 0.05) // One that ends where the text begins is in nobody's way.
    .map((m) => ({ x1: Math.max(0, m.x - 4 - left), x2: Math.min(width, m.x + m.box.w + 4 - left), y1: Math.max(0, m.band.top - l.margins.top), y2: Math.min(tall, m.band.bottom + 2 - l.margins.top) }))
    .filter((r) => r.y2 > r.y1 && r.x2 > r.x1);
  if (!rooms.length) return "";
  let onLeft = rooms.filter((r) => (r.x1 + r.x2) / 2 < width / 2), onRight = rooms.filter((r) => !onLeft.includes(r));
  // Two floats that don't fit side by side would stack, so one shape has to do for all.
  if (Math.max(0, ...onLeft.map((r) => r.x2)) > Math.min(width, ...onRight.map((r) => r.x1))) { onRight = rooms; onLeft = []; }
  const float = (list: typeof rooms, side: "left" | "right") => {
    if (!list.length) return "";
    const w = side === "right" ? width - Math.min(...list.map((r) => r.x1)) : Math.max(...list.map((r) => r.x2));
    const h = Math.max(...list.map((r) => r.y2));
    const outer = side === "right" ? w : 0;
    const edges = [...new Set([0, h, ...list.flatMap((r) => [r.y1, r.y2])])].sort((a, b) => a - b);
    const points = [[outer, 0]];
    edges.slice(1).forEach((y, i) => {
      const here = list.filter((r) => r.y1 < y && r.y2 > edges[i]);
      const x = !here.length ? outer : side === "right" ? Math.min(...here.map((r) => r.x1)) - (width - w) : Math.max(...here.map((r) => r.x2));
      points.push([x, edges[i]], [x, y]);
    });
    points.push([outer, h]);
    return `<div class="doc-marks" contenteditable="false" style="float:${side};width:${w.toFixed(2)}mm;height:${h.toFixed(2)}mm;shape-outside:polygon(${points.map((p) => p.map((n) => `${n.toFixed(2)}mm`).join(" ")).join(",")})"></div>`;
  };
  return float(onLeft, "left") + float(onRight, "right");
}

/** Some blocks on their own, for the editor. */
export const blocksHtml = (nodes: Node[], d: DocumentData, url: AssetUrl) => nodes.map((n) => render(n, d, url)).join("");

/** The picture and its caption. Its size comes from the row it stands in. */
export function photoInside(a: Record<string, unknown> | undefined, d: Pick<DocumentData, "files">, url: AssetUrl): string {
  const f = d.files[String(a?.id)], cap = caption(a);
  return f ? `<img src="${esc(url(f.path))}" alt="${esc(a?.alt || cap || "Photograph")}">${cap ? `<span class="doc-photo-cap">${esc(cap)}</span>` : ""}` : "";
}
export function flowHtml(d: DocumentData, url: AssetUrl): string {
  const nodes = expand(d.content.content ?? [], d), photos = placePhotos(nodes, d);
  return marksSpace(d.layout, d) + nodes.map((n, i) => { const p = photos.get(i); return p ? `<div class="doc-photo${p.free ? " doc-free" : ""}"${p.free ? ` data-page="${p.free.page}"` : ""} style="${photoStyle(p)}">${photoInside(n.attrs, d, url)}</div>` : render(n, d, url); }).join("");
}

/** Everything on a page that isn't the text: letterhead, border, watermark, QR and footer. */
export function chromeHtml(l: Layout, d: Pick<DocumentData, "context" | "watermark" | "verifyUrl" | "ref">, url: AssetUrl, page: number, pages: number): string {
  const { context: c } = d;
  let out = "";
  if (l.frame.show) {
    const i = l.frame.inset;
    out += `<div class="doc-frame" style="top:${i.top}mm;right:${i.right}mm;bottom:${i.bottom}mm;left:${i.left}mm"></div>`;
  }
  if (d.watermark) {
    out += `<div class="doc-watermark" aria-hidden="true"><span>${esc(d.watermark)}</span></div>`;
  }
  if (page === 0 || !l.header.firstPageOnly) {
    const at = `top:${l.header.top}mm;left:${l.header.left}mm;width:${l.header.width}mm`;
    if (l.header.mode === "banner" && c.letterhead) {
      out += `<div class="doc-letterhead" style="${at}"><img src="${esc(url(c.letterhead.path))}" alt="${esc(c.institution?.name)}"></div>`;
    } else if (l.header.mode !== "none" && c.institution?.name) {
      const i = c.institution;
      const reach = [i.phone, i.email, i.website].filter(Boolean).join("   ");
      out += `<div class="doc-letterhead doc-composed" style="${at}">${c.college_logo ? `<img src="${esc(url(c.college_logo.path))}" alt="">` : ""}<div><b>${esc(i.name)}</b><span>${esc([i.address, i.city].filter(Boolean).join(", "))}</span><span>${esc(reach)}</span></div></div>`;
    }
  }
  if (page === 0) out += marksHtml(l, d, url);
  if (page === 0 && d.verifyUrl) {
    const right = l.frame.show ? l.frame.inset.right + 2 : l.margins.right;
    const bottom = l.footer.show ? l.footer.bottom + 5 : 10;
    out += `<div class="doc-qr" style="right:${right}mm;bottom:${bottom}mm">${qrSvg(d.verifyUrl)}<span>Scan to verify${d.ref ? `<br>${esc(d.ref)}` : ""}</span></div>`;
  }
  if (l.footer.show) {
    const text = l.footer.text || c.institution?.name || "";
    const side = l.frame.show ? Math.max(l.frame.inset.left, l.frame.inset.right) + 1.5 : l.margins.left;
    const justify = { left: "flex-start", center: "center", right: "flex-end" }[l.footer.align];
    out += `<div class="doc-foot" style="left:${side}mm;right:${side}mm;bottom:${l.footer.bottom}mm;justify-content:${l.footer.pageNumbers && text ? "space-between" : justify}"><span>${esc(text)}</span>${l.footer.pageNumbers ? `<span>Page ${pages ? page + 1 : "%PAGE%"} of ${pages || "%PAGES%"}</span>` : ""}</div>`;
  }
  return out;
}

export const docVars = (l: Layout) => `--doc-font:${FONTS[l.font].css};--doc-size:${l.size}pt;--doc-leading:${l.leading}`;

/** What the page splitter needs, as plain data, because it also runs inside the PDF browser. */
export type PageSpec = { w: number; h: number; left: number; right: number; first: { top: number; height: number }; rest: { top: number; height: number }; vars: string };
export function pageSpec(l: Layout): PageSpec {
  const { w, h } = pageSize(l);
  return {
    w, h, left: l.margins.left, right: l.margins.right, vars: docVars(l),
    first: { top: textTop(l, 0), height: textHeight(l, 0) },
    rest: { top: textTop(l, 1), height: textHeight(l, 1) },
  };
}
