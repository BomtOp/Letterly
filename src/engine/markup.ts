import { BUILT_IN, isBuiltIn } from "./fields";
import type { DocContent, Mark, Node, TemplateField } from "./types";

/**
 * A plain-text way to write a document. Built-in templates and the AI writer both use it.
 *   **bold**  _italic_  {{field}}    # heading  ## smaller    - item   1. item   | a | b |
 *   ^ centred line   > right-aligned line   < left-aligned   [signatures:left|center|right|spread]   [page]   [space] an empty line   ---
 * A blank line starts a new paragraph; a single line break stays a line break.
 */
export function parseMarkup(src: string, fields: TemplateField[] = [], strict = false): DocContent {
  const known = new Set(fields.map((f) => f.key));

  const inline = (text: string): Node[] => {
    const out: Node[] = [];
    const push = (s: string, marks: Mark[]) => {
      const styled = marks.length ? { marks } : {};
      for (const bit of s.split(/(\{\{[\w.]+\}\}|\n)/)) {
        if (!bit) continue;
        if (bit === "\n") { out.push({ type: "hardBreak" }); continue; }
        const key = /^\{\{([\w.]+)\}\}$/.exec(bit)?.[1];
        if (key && (isBuiltIn(key) || known.has(key) || !strict)) out.push({ type: "field", attrs: { key }, ...styled });
        else out.push({ type: "text", text: key ? "________" : bit, ...styled });
      }
    };
    for (const bit of text.split(/(\*\*[^*]+?\*\*|(?<![\w{.])_[^_{}\n]+_(?!\w))/)) {
      if (/^\*\*[^*]+\*\*$/.test(bit)) push(bit.slice(2, -2), [{ type: "bold" }]);
      else if (/^_[^_]+_$/.test(bit)) push(bit.slice(1, -1), [{ type: "italic" }]);
      else push(bit, []);
    }
    return out;
  };
  const para = (text: string, textAlign?: string): Node => {
    const content = inline(text);
    return { type: "paragraph", ...(textAlign ? { attrs: { textAlign } } : {}), ...(content.length ? { content } : {}) };
  };

  const content: Node[] = [];
  for (const raw of src.replace(/\r/g, "").trim().split(/\n[ \t]*\n+/)) {
    const block = raw.replace(/^\n+|\s+$/g, "");
    const lines = block.split("\n");
    const sign = /^\[signatures:(left|center|right|spread)\]$/.exec(block);
    const head = /^(#{1,2}) (.+)$/.exec(lines[0]);
    if (!block.trim()) continue;
    if (sign) content.push({ type: "signatures", attrs: { align: sign[1] } });
    else if (block === "[space]") content.push({ type: "paragraph" });
    else if (block === "[page]") content.push({ type: "pageBreak" });
    else if (/^-{3,}$/.test(block)) content.push({ type: "horizontalRule" });
    else if (head && lines.length === 1) {
      const centred = head[2].startsWith("^ ");
      content.push({ type: "heading", attrs: { level: head[1].length, ...(centred ? { textAlign: "center" } : {}) }, content: inline(centred ? head[2].slice(2) : head[2]) });
    } else if (lines.every((l) => /^[-•] /.test(l))) {
      content.push({ type: "bulletList", content: lines.map((l) => ({ type: "listItem", content: [para(l.slice(2))] })) });
    } else if (lines.every((l) => /^\d+[.)] /.test(l))) {
      content.push({ type: "orderedList", content: lines.map((l) => ({ type: "listItem", content: [para(l.replace(/^\d+[.)] /, ""))] })) });
    } else if (lines.every((l) => /^\|.*\|$/.test(l.trim()))) {
      const rows = lines.map((l) => l.trim().slice(1, -1).split("|").map((c) => c.trim())).filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
      const cols = Math.max(...rows.map((r) => r.length));
      const labels = cols === 2 && rows.length > 1 && rows.slice(1).every((r) => r[0].length < 34 && r[1]?.includes("{{")); // Names on the left, answers on the right.
      content.push({
        type: "table",
        content: rows.map((r, i) => ({
          type: "tableRow",
          content: Array.from({ length: cols }, (_, c) => ({ type: i === 0 ? "tableHeader" : "tableCell", ...(labels ? { attrs: { colwidth: [c ? 430 : 200] } } : {}), content: [para(r[c] ?? "")] })),
        })),
      });
    } else {
      const align = ({ "^ ": "center", "> ": "right", "< ": "left" } as Record<string, string>)[block.slice(0, 2)];
      content.push(para(align ? lines.map((l) => (l.startsWith(block.slice(0, 2)) ? l.slice(2) : l)).join("\n") : block, align));
    }
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/** The other way round, for handing a document to the AI writer. */
export function toMarkup(doc: DocContent): string {
  const inline = (n: Node): string => {
    if (n.type === "hardBreak") return "\n";
    const s = n.type === "field" ? `{{${n.attrs?.key}}}` : (n.text ?? "");
    if (n.marks?.some((m) => m.type === "bold") && s.trim()) return `**${s}**`;
    if (n.marks?.some((m) => m.type === "italic") && s.trim()) return `_${s}_`;
    return s;
  };
  const text = (n: Node): string => (n.content ?? []).map((c) => (c.type === "paragraph" ? text(c) : inline(c))).join("");
  const mark = (n: Node) => ({ center: "^ ", right: "> ", left: "< " })[String(n.attrs?.textAlign)] ?? "";
  return doc.content.map((n) => {
    switch (n.type) {
      case "heading": return `${"#".repeat(n.attrs?.level === 1 ? 1 : 2)} ${n.attrs?.textAlign === "center" ? "^ " : ""}${text(n)}`;
      case "bulletList": return (n.content ?? []).map((li) => `- ${text(li).replace(/\n/g, " ")}`).join("\n");
      case "orderedList": return (n.content ?? []).map((li, i) => `${i + 1}. ${text(li).replace(/\n/g, " ")}`).join("\n");
      case "table": return (n.content ?? []).map((r) => `| ${(r.content ?? []).map((c) => text(c).replace(/\n/g, " ")).join(" | ")} |`).join("\n");
      case "horizontalRule": return "---";
      case "pageBreak": return "[page]";
      case "signatures": return `[signatures:${n.attrs?.align ?? "left"}]`;
      default: return mark(n) + text(n);
    }
  }).filter((s) => s.trim()).join("\n\n");
}

/** Words only, for search. */
export function plainText(doc: DocContent, value: (key: string) => string): string {
  const out: string[] = [];
  const walk = (n: Node) => {
    if (n.type === "text") out.push(n.text ?? "");
    else if (n.type === "field") out.push(value(String(n.attrs?.key)));
    else { n.content?.forEach(walk); out.push(" "); }
  };
  doc.content.forEach(walk);
  return out.join("").replace(/\s+/g, " ").trim().slice(0, 20000);
}

export const fieldKeys = (doc: DocContent): string[] => {
  const keys = new Set<string>();
  const walk = (n: Node) => { if (n.type === "field") keys.add(String(n.attrs?.key)); n.content?.forEach(walk); };
  doc.content.forEach(walk);
  return [...keys];
};
export const BUILT_IN_KEYS = Object.keys(BUILT_IN);
