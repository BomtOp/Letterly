import { FONTS, pageSize, resolveMarks, textHeight, textTop } from "./layout";
import { resolveField } from "./fields";
import { parseMarkup } from "./markup";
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

/** A paragraph holding one long answer becomes as many paragraphs and lists as the writer typed. */
export function expand(nodes: Node[], d: DocumentData): Node[] {
  return nodes.flatMap((n) => {
    const only = n.type === "paragraph" && n.content?.length === 1 && n.content[0].type === "field" ? n.content[0] : null;
    const f = only && d.fields.find((x) => x.key === only.attrs?.key && x.type === "textarea");
    if (!f) return [n];
    const value = (d.values[f.key] ?? "").trim();
    // An optional answer left empty takes no room. A required one shows as a blank to fill in by hand.
    if (!value) return f.required ? [n] : [];
    return parseMarkup(value.replace(/\{\{|\}\}/g, ""), [], true).content.filter((b) => ["paragraph", "bulletList", "orderedList", "heading", "table"].includes(b.type));
  });
}

/** Only the node types below can ever reach a page: stored content is data, never markup. */
function render(n: Node, d: DocumentData, url: AssetUrl): string {
  const kids = () => (n.content ?? []).map((c) => render(c, d, url)).join("");
  switch (n.type) {
    case "text":
      return (n.marks ?? []).reduce((s, m) => (Object.hasOwn(TAG, m.type) ? `<${TAG[m.type]}>${s}</${TAG[m.type]}>` : s), esc(n.text));
    case "field": {
      const r = resolveField(String(n.attrs?.key ?? ""), d);
      const html = r.text ? esc(r.text).replace(/\n/g, "<br>") : `<span class="doc-blank">${"_".repeat(16)}</span>`;
      return (n.marks ?? []).reduce((s, m) => (Object.hasOwn(TAG, m.type) ? `<${TAG[m.type]}>${s}</${TAG[m.type]}>` : s), html);
    }
    case "hardBreak": return "<br>";
    case "paragraph": return `<p${alignStyle(n)}>${dropEmptyLines(n.content ?? [], d).map((c) => render(c, d, url)).join("")}</p>`;
    case "heading": { const l = n.attrs?.level === 1 ? 1 : 2; return `<h${l}${alignStyle(n)}>${kids()}</h${l}>`; }
    case "bulletList": return `<ul>${kids()}</ul>`;
    case "orderedList": return `<ol>${kids()}</ol>`;
    case "listItem": return `<li>${kids()}</li>`;
    case "table": return `<table><tbody>${kids()}</tbody></table>`;
    case "tableRow": return `<tr>${kids()}</tr>`;
    case "tableCell": return `<td${span(n, "colspan")}${span(n, "rowspan")}>${kids()}</td>`;
    case "tableHeader": return `<th${span(n, "colspan")}${span(n, "rowspan")}>${kids()}</th>`;
    case "horizontalRule": return "<hr>";
    case "pageBreak": return `<div class="doc-break"></div>`;
    case "signatures": return signaturesHtml(d, String(n.attrs?.align ?? "left"));
    case "photo": {
      const f = d.files[String(n.attrs?.id)];
      if (!f) return "";
      return `<div class="doc-photo"><img src="${esc(url(f.path))}" alt="${esc(n.attrs?.alt)}" width="${f.w}" height="${f.h}"></div>`;
    }
    default: return "";
  }
}

export function signaturesHtml(d: Pick<DocumentData, "context" | "signed">, align: string): string {
  const all = d.context.signatories ?? [];
  if (!all.length) return "";
  return `<div class="doc-signs" data-align="${esc(align)}">${all.map((s) => {
    const mark = d.signed?.[s.person_id];
    const space = mark?.image ? `<img src="${esc(mark.image)}" alt="Signature">` : mark ? `<small>Approved by ${esc(s.name || mark.name)}<br>${esc(mark.on)}</small>` : "";
    return `<div class="doc-sign"><div class="doc-sign-space">${space}</div>${s.name ? `<b>${esc(s.name)}</b>${esc(s.line)}` : `<b>${esc(s.line)}</b>`}</div>`;
  }).join("")}</div>`;
}

/** The logos beside the first lines. They float, so the text runs round them whatever their size. */
export function marksHtml(l: Layout, d: Pick<DocumentData, "context">, url: AssetUrl): string {
  const marks = resolveMarks(l, d.context);
  if (!marks.length) return "";
  const b = l.marksBox;
  const other = b.side === "right" ? "left" : "right";
  return `<div class="doc-marks" contenteditable="false" style="float:${b.side};height:${b.height}mm;gap:${b.gap}mm;margin-top:${(b.top - l.margins.top).toFixed(2)}mm;margin-${b.side}:${(b.edge - l.margins[b.side]).toFixed(2)}mm;margin-${other}:4mm;margin-bottom:2mm">${marks
    .map((m) => `<img src="${esc(url(m.path))}" alt="${esc(m.name)}" style="width:${m.box.w}mm;height:${m.box.h}mm">`).join("")}</div>`;
}

/** Some blocks on their own, for the editor. */
export const blocksHtml = (nodes: Node[], d: DocumentData, url: AssetUrl) => nodes.map((n) => render(n, d, url)).join("");

export const flowHtml = (d: DocumentData, url: AssetUrl) =>
  marksHtml(d.layout, d, url) + expand(d.content.content ?? [], d).map((n) => render(n, d, url)).join("");

/** Everything on a page that isn't the text: letterhead, border and footer. */
export function chromeHtml(l: Layout, d: Pick<DocumentData, "context">, url: AssetUrl, page: number, pages: number): string {
  const { context: c } = d;
  let out = "";
  if (l.frame.show) {
    const i = l.frame.inset;
    out += `<div class="doc-frame" style="top:${i.top}mm;right:${i.right}mm;bottom:${i.bottom}mm;left:${i.left}mm"></div>`;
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
