import { Extension, Node as TNode, mergeAttributes, type Editor } from "@tiptap/core";
import { Plugin, PluginKey, NodeSelection, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import { resolveField } from "@/engine/fields";
import { blocksHtml, dropEmptyLines, esc, expand, leftOut, marksSpace, mineHtml, photoInside, signaturesHtml, signSpot } from "@/engine/render";
import { pageSize } from "@/engine/layout";
import { cleanPhoto, photoStyle, placePhotos } from "@/engine/photos";
import { MM, SHEET_GAP } from "../doc/page-view";
import type { DocumentData, Layout, Node } from "@/engine/types";

/** What the page shows but the text doesn't hold: answers, logos and signatures. Views redraw when it changes. */
export class Live {
  private views = new Set<() => void>();
  onPick: (key: string) => void = () => {};
  constructor(public data: DocumentData, public url: (path: string) => string) {}
  show(data: DocumentData, url: (path: string) => string, onPick: (key: string) => void) { this.data = data; this.url = url; this.onPick = onPick; }
  add(draw: () => void) { this.views.add(draw); return () => void this.views.delete(draw); }
  redraw() { this.views.forEach((d) => d()); }
}

type ViewProps = { node: PMNode; getPos: () => number | undefined; editor: Editor };
function drawn(tag: "span" | "div", live: Live, draw: (dom: HTMLElement, node: PMNode, p: ViewProps) => void) {
  return (p: ViewProps) => {
    const dom = document.createElement(tag);
    let node = p.node;
    const run = () => draw(dom, node, p);
    const off = live.add(run);
    run();
    return { dom, ignoreMutation: () => true, destroy: off, update(next: PMNode) { if (next.type !== node.type) return false; node = next; run(); return true; } };
  };
}

export function extensions(live: Live) {
  const Field = TNode.create({
    name: "field", group: "inline", inline: true, atom: true, selectable: true, draggable: true,
    addAttributes: () => ({ key: { default: "", parseHTML: (e: HTMLElement) => e.dataset.key, renderHTML: (a: Record<string, unknown>) => ({ "data-key": a.key }) } }),
    parseHTML: () => [{ tag: "span[data-key]" }],
    renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes)],
    renderText: ({ node }) => resolveField(node.attrs.key, live.data).text,
    addNodeView: () => drawn("span", live, (dom, node, { getPos, editor }) => {
      const d = live.data, key = String(node.attrs.key), r = resolveField(key, d), f = d.fields.find((x) => x.key === key);
      dom.classList.add("chip"); // Not className: that would drop the doc-gone the page gives a line with nothing in it.
      dom.classList.remove("chip-block");
      dom.dataset.key = key;
      dom.title = r.label;
      for (const k of ["empty", "gone"]) delete dom.dataset[k];
      const pos = getPos();
      const parent = pos === undefined ? null : editor.state.doc.resolve(Math.min(pos, editor.state.doc.content.size)).parent;
      if (f?.type === "textarea" && parent?.type.name === "paragraph" && parent.childCount === 1) {
        dom.classList.add("chip-block");
        if (r.text) { dom.innerHTML = blocksHtml(expand([{ type: "paragraph", content: [{ type: "field", attrs: { key } }] }], d), d, live.url); return; }
      }
      if (r.text) dom.innerHTML = esc(r.text).replace(/\n/g, "<br>");
      else { dom.textContent = r.label; dom.dataset.empty = ""; }
    }),
  });
  const Signatures = TNode.create({
    name: "signatures", group: "block", atom: true, selectable: true, draggable: true,
    addAttributes: () => ({ align: { default: "left" } }),
    parseHTML: () => [{ tag: "div[data-signatures]", getAttrs: (e) => ({ align: e.dataset.signatures }) }],
    renderHTML: ({ node }) => ["div", { "data-signatures": node.attrs.align }],
    addNodeView: () => drawn("div", live, (dom, node) => {
      const html = signaturesHtml(live.data, node.attrs.align);
      dom.innerHTML = html || `<div class="signs-none">Choose who signs under Layout</div>`;
    }),
  });
  const PageBreak = TNode.create({
    name: "pageBreak", group: "block", atom: true, selectable: true,
    parseHTML: () => [{ tag: "div.doc-break" }], renderHTML: () => ["div", { class: "doc-break" }],
  });
  const Photo = TNode.create({
    name: "photo", group: "block", atom: true, selectable: true, draggable: false, // Dragging one moves it freely: see photo-tools.
    addAttributes: () => ({
      at: { default: null }, id: { default: "" },
      alt: { default: "" },
      size: { default: "full" }, width: { default: null }, ratio: { default: null }, focus: { default: null }, align: { default: null },
      caption: { default: "" },
    }),
    parseHTML: () => [{ tag: "div[data-photo]", getAttrs: (e) => { try { return cleanPhoto(JSON.parse(e.dataset.photo ?? "")); } catch { return false; } } }],
    renderHTML: ({ node }) => ["div", { "data-photo": JSON.stringify(node.attrs) }],
    addNodeView: () => drawn("div", live, (dom, node) => {
      dom.classList.add("doc-photo");
      const html = photoInside(node.attrs, live.data, live.url);
      if (dom.innerHTML !== html) dom.innerHTML = html;
    }),
  });
  return [
    StarterKit.configure({ heading: { levels: [1, 2] }, link: false, code: false, codeBlock: false, blockquote: false, trailingNode: false, dropcursor: { color: "#1b1830", width: 2 } }),
    TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
    Table.configure({ resizable: true, cellMinWidth: 60 }), TableRow, TableHeader, TableCell,
    Field, Signatures, PageBreak, Photo, pageMarks(live),
  ];
}

/** Puts the writer's name, and so their signature, on the line the cursor is on, or below that paragraph if the line has words before it. */
export function placeMyName(editor: Editor) {
  const { $from } = editor.state.selection, field = { type: "field", attrs: { key: "sender.name" } };
  const lineStart = $from.depth === 1 && $from.parent.type.name === "paragraph" && (!$from.parentOffset || $from.nodeBefore?.type.name === "hardBreak");
  if (lineStart) editor.chain().focus().insertContent(field).run();
  else editor.chain().focus().insertContentAt($from.depth ? $from.after(1) : editor.state.selection.to, { type: "paragraph", content: [field] }).run();
}
/** Someone new was asked to sign: gives the page a space for them if it has none, after the last words. */
export function makeSignSpace(editor: Editor | null, before: Layout, after: Layout, d: DocumentData) {
  if (!editor || after.signatures.length <= before.signatures.length) return;
  if (after.signatures.at(-1)?.person_id === "sender" && signSpot(d)) return;
  let has = false, end = 0;
  editor.state.doc.forEach((n, at) => { if (n.type.name === "signatures") has = true; if (n.type.name !== "paragraph" || n.childCount) end = at + n.nodeSize; });
  if (!has) editor.commands.insertContentAt(end, { type: "signatures", attrs: { align: "left" } });
}

type Trying = { pos: number; attrs: Record<string, unknown> }[] | null;
export const pages = new PluginKey<{ breaks: Decoration[]; trying: Trying; sheets: Map<number, number> }>("pages");
/** Set while photographs are being moved or resized, so the page shows it without the document changing yet. */
export function tryPhoto(view: EditorView, trying: Trying, chosen?: number) {
  const tr = view.state.tr.setMeta("tryPhoto", trying).setMeta("addToHistory", false);
  // Laying the pages out again can make the browser lose what was chosen.
  if (chosen !== undefined && view.state.selection.from !== chosen) tr.setSelection(NodeSelection.create(tr.doc, chosen));
  view.dispatch(tr);
}
/** Every photograph on the page, where it is in the text and how big it stands. */
export function photosIn(state: EditorState, d: DocumentData) {
  const held = pages.getState(state), trying = held?.trying, nodes: Node[] = [], at: number[] = [];
  state.doc.forEach((n, pos) => { const tried = trying?.find((t) => t.pos === pos); nodes.push({ type: n.type.name, attrs: tried ? { ...n.attrs, ...tried.attrs } : n.attrs }); at.push(pos); });
  return [...placePhotos(nodes, d)].map(([i, place]) => ({ pos: at[i], attrs: nodes[i].attrs!, file: d.files[String(nodes[i].attrs!.id)], place, /** The page its place in the text is on, counted from the first. */ sheet: held?.sheets.get(at[i]) ?? 0 }));
}
/** Changes what photographs say about themselves, in one step, and leaves the one that is chosen chosen. */
export function setPhotos(view: EditorView, list: { pos: number; attrs: Record<string, unknown> }[]) {
  const tr = view.state.tr.setMeta("tryPhoto", null);
  for (const p of list) for (const [k, v] of Object.entries(p.attrs)) tr.setNodeAttribute(p.pos, k, v);
  view.dispatch(tr);
  if (document.activeElement?.closest("aside")) view.focus(); // So Undo takes back this, and not the last answer typed.
}
/** Where the writer's signature goes, by the same rule as the PDF. */
function mine(doc: PMNode, d: DocumentData): number | null {
  const content = { type: "doc" as const, content: (doc.toJSON().content ?? []) as Node[] };
  const spot = signSpot({ ...d, content });
  if (!spot) return null;
  let pos: number | null = null;
  doc.forEach((p, off, i) => { p.forEach((_, inner, k) => { if (content.content[i].content?.[k] === spot) pos = off + 1 + inner; }); });
  return pos;
}
/** Draws the logos beside the first lines, opens the gaps between pages, and hides address lines with nothing in them. */
function pageMarks(live: Live) {
  let touched = 0;
  const touch = (_: unknown, e: Event) => { if (!(e.target as HTMLElement).closest?.(".doc-photo")) touched = e.timeStamp; return false; };
  return Extension.create({
    name: "pages",
    addProseMirrorPlugins: () => [new Plugin<{ breaks: Decoration[]; trying: Trying; sheets: Map<number, number> }>({
      key: pages,
      state: {
        init: () => ({ breaks: [], trying: null, sheets: new Map() }),
        apply: (tr, old) => {
          const next = tr.getMeta(pages) as { breaks: Decoration[]; sheets: Map<number, number> } | undefined;
          const asked = tr.getMeta("tryPhoto") as Trying | undefined, trying = asked !== undefined ? asked : tr.docChanged ? null : old.trying;
          if (next) return { ...next, trying };
          return tr.docChanged ? { breaks: DecorationSet.create(tr.before, old.breaks).map(tr.mapping, tr.doc).find(), trying, sheets: new Map([...old.sheets].map(([p, s]) => [tr.mapping.map(p), s])) } : { ...old, trying };
        },
      },
      props: {
        decorations(state) {
          const list = [...(pages.getState(state)?.breaks ?? [])];
          const html = marksSpace(live.data.layout, live.data);
          if (html) list.push(Decoration.widget(0, () => { const t = document.createElement("template"); t.innerHTML = `<div class="doc-marks" style="display:contents">${html}</div>`; return t.content.firstElementChild as HTMLElement; }, { side: -10, key: html, ignoreSelection: true }));
          const c = live.data.context;
          const at = mine(state.doc, live.data);
          if (at !== null) {
            const sign = mineHtml(live.data.signed!.sender);
            list.push(Decoration.widget(at, () => { const t = document.createElement("template"); t.innerHTML = sign; return t.content.firstElementChild as HTMLElement; }, { side: -1, key: `mine${sign.length}`, ignoreSelection: true }));
          }
          const m = live.data.layout.margins, sheet = pageSize(live.data.layout).h * MM + SHEET_GAP;
          for (const p of photosIn(state, live.data)) {
            const f = p.place.free; // Measured from the corner of the text here, and from the corner of its page in print.
            list.push(Decoration.node(p.pos, p.pos + 1, f ? { class: "doc-free", style: `${photoStyle(p.place)};left:${(f.x - m.left).toFixed(2)}mm;top:${(Math.max(0, p.sheet + f.page) * sheet + (f.y - m.top) * MM).toFixed(1)}px` } : { style: photoStyle(p.place) }));
          }
          const all = (state.doc.toJSON().content ?? []) as Node[], gone = leftOut(all, live.data);
          state.doc.forEach((p, at, i) => {
            if (gone.has(all[i])) return void list.push(Decoration.node(at, at + p.nodeSize, { class: "doc-gone" }));
            if (gone.size && p.type.name === "table") p.forEach((r, off, k) => { if (gone.has(all[i].content![k])) list.push(Decoration.node(at + 1 + off, at + 1 + off + r.nodeSize, { class: "doc-gone" })); });
            if (p.type.name !== "paragraph" || !p.childCount) return;
            const nodes: (Node & { i: number })[] = [];
            const spots: [number, number][] = [];
            p.forEach((n, off, k) => { nodes.push({ type: n.type.name, attrs: n.attrs, text: n.text, i: k }); spots.push([at + 1 + off, at + 1 + off + n.nodeSize]); });
            const kept = new Set(dropEmptyLines(nodes, live.data).map((n) => (n as { i?: number }).i));
            nodes.forEach((n, k) => {
              if (kept.has(n.i) || (n.type === "field" && !c.recipient && String(n.attrs?.key).startsWith("recipient."))) return;
              if (n.type === "hardBreak") {
                // The break before a missing line goes with it.
                const line = nodes.slice(k + 1, nodes.findIndex((x, j) => j > k && x.type === "hardBreak") === -1 ? undefined : nodes.findIndex((x, j) => j > k && x.type === "hardBreak"));
                if (!line.some((x) => x.type === "field") || line.some((x) => kept.has(x.i))) return;
                if (!c.recipient && line.some((x) => String(x.attrs?.key).startsWith("recipient."))) return;
              }
              list.push(Decoration.node(spots[k][0], spots[k][1], { class: "doc-gone" }));
            });
          });
          return DecorationSet.create(state.doc, list);
        },
        handleDOMEvents: { mousedown: touch, touchstart: touch, touchend: touch, keydown: touch },
        // Laying the pages out again moves the browser's own selection. Only a click or a key may let go of a chosen photograph.
        createSelectionBetween: ({ state: { selection: s } }) => (s instanceof NodeSelection && s.node.type.name === "photo" && performance.now() - touched > 400 ? s : null),
        handleClickOn(view, _pos, node, nodePos, _e, direct) {
          if (!direct || node.type.name !== "field") return false;
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos)));
          live.onPick(node.attrs.key);
          return true;
        },
      },
    })],
  });
}
