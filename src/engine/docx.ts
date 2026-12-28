import {
  AlignmentType, BorderStyle, Document, Footer, Header, HorizontalPositionRelativeFrom, ImageRun, LevelFormat, Packer, PageBorderDisplay,
  PageBorderOffsetFrom, PageNumber, PageOrientation, Paragraph, TabStopType, Table, TableCell, TableRow, TextRun, TextWrappingSide,
  TextWrappingType, UnderlineType, VerticalPositionRelativeFrom, WidthType, type ISectionOptions, type ParagraphChild,
} from "docx";
import { FONTS, pageSize, placeMarks, textTop } from "./layout";
import { resolveField } from "./fields";
import { colShares, dropEmptyLines, expand } from "./render";
import type { DocumentData, Node } from "./types";

const twip = (mm: number) => Math.round((mm * 1440) / 25.4);
const emu = (mm: number) => Math.round(mm * 36000);
const px = (mm: number) => (mm * 96) / 25.4;
const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED,
};

/** The Word copy is for editing, so it leaves signature spaces empty. Only the PDF carries signatures, the writer's included. */
export async function toDocx(d: DocumentData, image: (path: string) => Promise<Buffer>): Promise<Buffer> {
  const l = d.layout;
  const font = FONTS[l.font].word;
  const { w, h } = pageSize(l);
  const width = w - l.margins.left - l.margins.right;
  const after = Math.round(l.size * l.leading * 20);
  let lists = 0;

  const runs = (nodes: Node[]): ParagraphChild[] => dropEmptyLines(nodes, d).flatMap((n): ParagraphChild[] => {
    const has = (t: string) => n.marks?.some((m) => m.type === t);
    const style = { bold: has("bold"), italics: has("italic"), strike: has("strike"), ...(has("underline") ? { underline: { type: UnderlineType.SINGLE } } : {}) };
    if (n.type === "hardBreak") return [new TextRun({ break: 1 })];
    const text = n.type === "field" ? resolveField(String(n.attrs?.key), d).text || "_".repeat(16) : (n.text ?? "");
    return text.split("\n").map((t, i) => new TextRun({ ...style, text: t, ...(i ? { break: 1 } : {}) }));
  });

  const block = (n: Node, opts: { list?: { reference: string; level: number }; inCell?: boolean; bold?: boolean } = {}): (Paragraph | Table)[] => {
    const align = ALIGN[String(n.attrs?.textAlign)];
    switch (n.type) {
      case "paragraph":
        return [new Paragraph({
          children: runs(opts.bold ? (n.content ?? []).map((c) => ({ ...c, marks: [...(c.marks ?? []), { type: "bold" as const }] })) : (n.content ?? [])),
          // Word stretches the short lines of an address when they end in a soft break.
          alignment: n.content?.some((c) => c.type === "hardBreak") && (align === undefined || align === AlignmentType.JUSTIFIED) ? AlignmentType.LEFT : (align ?? (opts.inCell ? AlignmentType.LEFT : AlignmentType.JUSTIFIED)),
          spacing: { after: opts.inCell ? 0 : opts.list ? 60 : after, line: Math.round(240 * l.leading) },
          ...(opts.list ? { numbering: opts.list } : {}),
        })];
      case "heading": {
        const big = n.attrs?.level === 1;
        return [new Paragraph({
          children: (n.content ?? []).map((c) => new TextRun({ bold: true, size: Math.round(l.size * (big ? 1.5 : 1.12) * 2), text: c.type === "field" ? resolveField(String(c.attrs?.key), d).text || "_".repeat(16) : (c.text ?? "") })),
          alignment: align ?? AlignmentType.LEFT, keepNext: true, spacing: { after: Math.round(l.size * 10) },
        })];
      }
      case "bulletList": case "orderedList": {
        const reference = n.type === "bulletList" ? "bullets" : `numbers-${lists++}`;
        return (n.content ?? []).flatMap((li) => (li.content ?? []).flatMap((c, i) =>
          c.type === "paragraph" ? block(c, { list: i === 0 ? { reference, level: 0 } : undefined }) : block(c)));
      }
      case "table": {
        const rows = n.content ?? [];
        const cols = Math.max(1, ...rows.map((r) => (r.content ?? []).reduce((s, c) => s + (Number(c.attrs?.colspan) || 1), 0)));
        const shares = colShares(n, l);
        const colWidths = shares?.length === cols ? shares.map((x) => Math.round(x * twip(width))) : Array<number>(cols).fill(Math.floor(twip(width) / cols));
        return [new Table({
          width: { size: twip(width), type: WidthType.DXA }, columnWidths: colWidths,
          rows: rows.map((r) => {
            let colIdx = 0;
            return new TableRow({
              cantSplit: true,
              children: (r.content ?? []).map((c) => {
                const cs = Number(c.attrs?.colspan) || 1;
                const cellW = colWidths.slice(colIdx, colIdx + cs).reduce((s, x) => s + x, 0) || Math.floor(twip(width) / cols);
                colIdx += cs;
                return new TableCell({
                  columnSpan: cs, rowSpan: Number(c.attrs?.rowspan) || 1,
                  width: { size: cellW, type: WidthType.DXA },
                  margins: { top: 80, bottom: 80, left: 110, right: 110 },
                  children: (c.content ?? []).flatMap((x) => block(x, { inCell: true, bold: c.type === "tableHeader" })),
                });
              }),
            });
          }),
        }), new Paragraph({ spacing: { after: Math.round(after / 2) } })];
      }
      case "horizontalRule":
        return [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 5, color: "000000", space: 1 } }, spacing: { after } })];
      case "pageBreak": return [new Paragraph({ pageBreakBefore: true, spacing: { after: 0, line: 20 } })];
      case "photo": {
        const f = d.files[String(n.attrs?.id)];
        const data = photos.get(String(n.attrs?.id));
        if (!f || !data) return [];
        const maxW = n.attrs?.size === "half" ? width * 0.48 : width;
        const maxH = n.attrs?.size === "half" ? 86 : 116;
        const k = Math.min(maxW / f.w, maxH / f.h);
        const cap = typeof n.attrs?.caption === "string" && n.attrs.caption.trim() ? n.attrs.caption.trim() : "";
        return [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: cap ? twip(1.5) : twip(5) }, children: [new ImageRun({ type: "jpg", data, transformation: { width: px(f.w * k), height: px(f.h * k) } })] }),
          ...(cap ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: twip(5) }, children: [new TextRun({ text: cap, italics: true, size: Math.round(l.size * 1.7) })] })] : []),
        ];
      }
      case "signatures": {
        const people = d.context.signatories ?? [];
        if (!people.length) return [];
        const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
        const at = String(n.attrs?.align ?? "left");
        const each = at === "spread" ? Math.floor(twip(width) / people.length) : Math.min(twip(58), Math.floor(twip(width) / people.length));
        const inside = at === "center" || at === "spread" ? AlignmentType.CENTER : AlignmentType.LEFT;
        return [new Table({
          alignment: ALIGN[at] ?? AlignmentType.LEFT, width: { size: each * people.length, type: WidthType.DXA }, columnWidths: people.map(() => each),
          borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
          rows: [new TableRow({ cantSplit: true, children: people.map((p) => new TableCell({
            width: { size: each, type: WidthType.DXA },
            children: [
              new Paragraph({ spacing: { before: twip(13), after: 0 }, alignment: inside, children: [new TextRun({ text: p.name || p.line, bold: true })] }),
              ...(p.name ? [new Paragraph({ spacing: { after: 0 }, alignment: inside, children: [new TextRun(p.line)] })] : []),
            ],
          })) })],
        }), new Paragraph({ spacing: { after: Math.round(after / 2) } })];
      }
      default: return [];
    }
  };

  const picture = async (path: string, box: { w: number; h: number }, at: { x: number; y: number }, wrap: boolean) => new ImageRun({
    type: "png", data: await image(path), transformation: { width: px(box.w), height: px(box.h) },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: emu(at.x) },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: emu(at.y) },
      behindDocument: !wrap,
      wrap: wrap ? { type: TextWrappingType.SQUARE, side: TextWrappingSide.LARGEST } : { type: TextWrappingType.NONE },
      ...(wrap ? { margins: { left: emu(3), right: emu(3), top: 0, bottom: emu(1) } } : {}),
    },
  });

  // Letterhead
  const c = d.context;
  const head: Paragraph[] = [];
  if (l.header.mode === "banner" && c.letterhead) {
    const box = { w: l.header.width, h: (l.header.width * c.letterhead.h) / c.letterhead.w };
    head.push(new Paragraph({ children: [await picture(c.letterhead.path, box, { x: l.header.left, y: l.header.top }, false)] }));
  } else if (l.header.mode !== "none" && c.institution?.name) {
    const i = c.institution;
    const kids: ParagraphChild[] = [];
    if (c.college_logo) kids.push(await picture(c.college_logo.path, { w: (17 * c.college_logo.w) / c.college_logo.h, h: 17 }, { x: l.header.left, y: l.header.top }, true));
    head.push(new Paragraph({ children: [...kids, new TextRun({ text: i.name, bold: true, size: 34 })] }));
    head.push(new Paragraph({ children: [new TextRun({ text: [i.address, i.city].filter(Boolean).join(", "), size: 18 })] }));
    head.push(new Paragraph({
      children: [new TextRun({ text: [i.phone, i.email, i.website].filter(Boolean).join("   "), size: 18 })],
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "000000", space: 6 } },
    }));
  }

  // Logos beside the first lines
  const logos: ImageRun[] = [];
  for (const m of placeMarks(l, c)) logos.push(await picture(m.path, m.box, { x: m.x, y: m.y }, m.wrap));

  const photos = new Map(await Promise.all(Object.entries(d.files).map(async ([id, f]) => [id, await image(f.path)] as const)));
  const half = (n?: Node) => n?.type === "photo" && n.attrs?.size === "half";
  const none = { style: BorderStyle.NONE, size: 0, color: "auto" }, bare = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const nodes = expand(d.content.content, d);
  const body = nodes.flatMap((n, i) => {
    let run = 0; // How many half-width photographs come just before this one: they go in pairs.
    while (half(n) && half(nodes[i - 1 - run])) run++;
    if (run % 2) return [];
    if (!half(n) || !half(nodes[i + 1])) return block(n);
    const each = Math.floor(twip(width) / 2);
    return [new Table({ width: { size: each * 2, type: WidthType.DXA }, columnWidths: [each, each], borders: bare, rows: [new TableRow({ cantSplit: true, children: [n, nodes[i + 1]].map((p) => new TableCell({ width: { size: each, type: WidthType.DXA }, borders: { top: none, bottom: none, left: none, right: none }, children: [...block(p), new Paragraph({ spacing: { after: 0, line: 20 } })] })) })] })];
  });
  const footText = l.footer.text || c.institution?.name || "";
  const foot = !l.footer.show ? [] : [new Paragraph({
    alignment: l.footer.pageNumbers && footText ? AlignmentType.LEFT : ALIGN[l.footer.align],
    tabStops: [{ type: TabStopType.RIGHT, position: twip(width) }],
    children: [
      new TextRun({ text: footText, size: 22 }),
      ...(l.footer.pageNumbers ? [new TextRun({ size: 22, children: [footText ? "\t" : "", "Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES] })] : []),
    ],
  })];
  const line = { style: BorderStyle.SINGLE, size: 4, color: "000000" };
  const i = l.frame.inset;
  const pt = (mm: number) => Math.min(31, Math.round((mm * 72) / 25.4));
  const landscape = l.orientation === "landscape";
  const later = l.header.firstPageOnly;

  const section: ISectionOptions = {
    properties: {
      titlePage: later,
      page: {
        // docx swaps the sides itself when told the page is landscape.
        size: { width: twip(landscape ? h : w), height: twip(landscape ? w : h), orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT },
        margin: { top: twip(textTop(l, 1)), right: twip(l.margins.right), bottom: twip(l.margins.bottom), left: twip(l.margins.left), header: twip(l.header.mode === "composed" ? l.header.top : 5), footer: twip(l.footer.bottom) },
        ...(l.frame.show ? { borders: {
          pageBorders: { display: PageBorderDisplay.ALL_PAGES, offsetFrom: PageBorderOffsetFrom.PAGE },
          pageBorderTop: { ...line, space: pt(i.top) }, pageBorderRight: { ...line, space: pt(i.right) },
          pageBorderBottom: { ...line, space: pt(i.bottom) }, pageBorderLeft: { ...line, space: pt(i.left) },
        } } : {}),
      },
    },
    headers: later ? { first: new Header({ children: head.length ? head : [new Paragraph("")] }), default: new Header({ children: [new Paragraph("")] }) } : { default: new Header({ children: head.length ? head : [new Paragraph("")] }) },
    footers: later ? { first: new Footer({ children: foot }), default: new Footer({ children: foot }) } : { default: new Footer({ children: foot }) },
    children: [
      // The first page needs room for the letterhead that later pages don't have. Word drops space before the first
      // line of a page, so a thin line of exact height does the job instead.
      new Paragraph({ children: logos, spacing: { before: 0, after: 0, line: Math.max(20, twip(l.margins.top - textTop(l, 1))), lineRule: "exact" } }),
      ...body,
    ],
  };

  return Packer.toBuffer(new Document({
    title: d.title, creator: c.sender?.name || "Letterly", description: d.ref ?? "",
    styles: { default: { document: { run: { font, size: Math.round(l.size * 2), color: "000000" } } } },
    numbering: {
      config: [
        { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } } } }] },
        ...Array.from({ length: Math.max(1, lists) }, (_, n) => ({
          reference: `numbers-${n}`,
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 320 } } } }],
        })),
      ],
    },
    sections: [section],
  }));
}
