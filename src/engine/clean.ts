import type { DocContent, Mark, Node } from "./types";

const INLINE = new Set(["text", "field", "hardBreak"]);
const KIDS: Record<string, Set<string> | null> = {
  doc: new Set(["paragraph", "heading", "bulletList", "orderedList", "table", "horizontalRule", "pageBreak", "signatures", "photo"]),
  paragraph: INLINE, heading: INLINE,
  bulletList: new Set(["listItem"]), orderedList: new Set(["listItem"]), listItem: new Set(["paragraph", "bulletList", "orderedList"]),
  table: new Set(["tableRow"]), tableRow: new Set(["tableCell", "tableHeader"]),
  tableCell: new Set(["paragraph", "bulletList", "orderedList"]), tableHeader: new Set(["paragraph"]),
  horizontalRule: null, pageBreak: null, signatures: null, photo: null, text: null, field: null, hardBreak: null,
};
const MARKS = new Set(["bold", "italic", "underline", "strike"]);
const ALIGN = new Set(["left", "center", "right", "justify"]);

function attrs(type: string, a: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  if (type === "paragraph" || type === "heading") { if (ALIGN.has(a.textAlign as string)) out.textAlign = a.textAlign; }
  if (type === "heading") out.level = a.level === 1 ? 1 : 2;
  if (type === "field") out.key = String(a.key ?? "").slice(0, 60);
  if (type === "signatures") out.align = ["left", "center", "right", "spread"].includes(a.align as string) ? a.align : "left";
  if (type === "photo") {
    out.id = String(a.id ?? "").slice(0, 40);
    out.alt = String(a.alt ?? "").slice(0, 200);
    if (a.size === "half") out.size = "half";
    if (typeof a.caption === "string" && a.caption.trim()) out.caption = a.caption.trim().slice(0, 200);
  }
  if (type === "tableCell" || type === "tableHeader") {
    for (const k of ["colspan", "rowspan"]) if (Number.isInteger(a[k]) && (a[k] as number) > 1 && (a[k] as number) < 30) out[k] = a[k];
    if (Array.isArray(a.colwidth) && a.colwidth.length && a.colwidth.every((w) => typeof w === "number" && Number.isFinite(w) && w >= 20 && w <= 2000)) {
      out.colwidth = a.colwidth.map((w) => Math.round(w));
    }
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * An editor's JSON, ready to send to the server. ProseMirror's attributes have no prototype, and React leaves such objects
 * out of a server action, which would lose every blank's key and every photograph's id.
 */
export const plain = (x: unknown): DocContent => JSON.parse(JSON.stringify(x));

/** False when blanks or photographs arrived without the part that says which one they are. Such content must never be saved. */
export function whole(c: DocContent): boolean {
  const ok = (n: Node): boolean => !(n.type === "field" && !n.attrs?.key) && !(n.type === "photo" && !n.attrs?.id) && (n.content ?? []).every(ok);
  return c.content.every(ok);
}

/** Keep what a document may contain and drop the rest, wherever it came from. */
export function cleanContent(input: unknown): DocContent {
  const walk = (x: unknown, parent: string, depth: number): Node | null => {
    if (typeof x !== "object" || x === null || depth > 12) return null;
    const n = x as Node;
    if (!KIDS[parent]?.has(n.type)) return null;
    if (n.type === "text" && (typeof n.text !== "string" || !n.text)) return null;
    const a = attrs(n.type, typeof n.attrs === "object" && n.attrs ? n.attrs : {});
    const marks = Array.isArray(n.marks) ? n.marks.filter((m): m is Mark => MARKS.has(m?.type)).map((m) => ({ type: m.type })) : [];
    const kids = KIDS[n.type] && Array.isArray(n.content) ? n.content.flatMap((c) => walk(c, n.type, depth + 1) ?? []) : [];
    if (["listItem", "tableCell", "tableHeader"].includes(n.type) && !kids.length) kids.push({ type: "paragraph" });
    if (["bulletList", "orderedList", "table", "tableRow"].includes(n.type) && !kids.length) return null;
    return { type: n.type, ...(a ? { attrs: a } : {}), ...(kids.length ? { content: kids } : {}), ...(marks.length ? { marks } : {}), ...(n.type === "text" ? { text: n.text } : {}) };
  };
  const list = (input as { content?: unknown })?.content;
  const content = Array.isArray(list) ? list.flatMap((c) => walk(c, "doc", 0) ?? []) : [];
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}
