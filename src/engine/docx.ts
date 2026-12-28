import {
  AlignmentType, BorderStyle, Document, Footer, FrameAnchorType, FrameWrap, Header, HorizontalPositionRelativeFrom, ImageRun, LevelFormat, Packer, PageBorderDisplay,
  PageBorderOffsetFrom, PageNumber, PageOrientation, Paragraph, TabStopType, Table, TableCell, TableRow, TextRun, TextWrappingSide,
  TextWrappingType, UnderlineType, VerticalPositionRelativeFrom, WidthType, type ISectionOptions, type ParagraphChild,
} from "docx";
import { FONTS, pageSize, placeMarks, textTop } from "./layout";
import { resolveField } from "./fields";
import { colShares, dropEmptyLines, expand } from "./render";
import { caption, PHOTO_BELOW, PHOTO_GAP, placePhotos } from "./photos";
import type { DocumentData, Node } from "./types";

const twip = (mm: number) => Math.round((mm * 1440) / 25.4);
const emu = (mm: number) => Math.round(mm * 36000);
const px = (mm: number) => (mm * 96) / 25.4;
const ALIGN: Record<string, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED,
};

/** The Word copy is for editing, so it leaves signature spaces empty. Only the PDF carries signatures, the writer's included. */
export async function toDocx(d: DocumentData, image: (path: string, crop?: { ratio: number; at: string }) => Promise<Buffer>): Promise<Buffer> {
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

  const block = (n: Node, opts: { list?: { reference: string; level: number }; last?: boolean; inCell?: boolean; keepNext?: boolean; bold?: boolean } = {}): (Paragraph | Table)[] => {
    const align = ALIGN[String(n.attrs?.textAlign)];
    switch (n.type) {
      case "paragraph":
        return [new Paragraph({
          children: runs(opts.bold ? (n.content ?? []).map((c) => ({ ...c, marks: [...(c.marks ?? []), { type: "bold" as const }] })) : (n.content ?? [])),
          // Word stretches the short lines of an address when they end in a soft break.
          alignment: n.content?.some((c) => c.type === "hardBreak") && (align === undefined || align === AlignmentType.JUSTIFIED) ? AlignmentType.LEFT : (align ?? (opts.inCell ? AlignmentType.LEFT : AlignmentType.JUSTIFIED)),
          keepNext: opts.keepNext,
          spacing: { after: opts.inCell ? 0 : opts.list && !opts.last ? 60 : after, line: Math.round(240 * l.leading) },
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
        return (n.content ?? []).flatMap((li, k, all) => (li.content ?? []).flatMap((c, i) =>
          c.type === "paragraph" ? block(c, { list: i === 0 ? { reference, level: 0 } : undefined, last: k === all.length - 1 }) : block(c)));
      }
      case "table": {
        const rows = n.content ?? [];
        const cols = Math.max(1, ...rows.map((r) => (r.content ?? []).reduce((s, c) => s + (Number(c.attrs?.colspan) || 1), 0)));
        const shares = colShares(n, l);
        const colWidths = shares?.length === cols ? shares.map((x) => Math.round(x * twip(width))) : Array<number>(cols).fill(Math.floor(twip(width) / cols));
        return [new Table({
          width: { size: twip(width), type: WidthType.DXA }, columnWidths: colWidths,
          rows: rows.map((r, top) => {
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
                  children: (c.content ?? []).flatMap((x) => block(x, { inCell: true, keepNext: !top && rows.length > 1, bold: c.type === "tableHeader" })),
                });
              }),
            });
          }),
        }), new Paragraph({ spacing: { after: Math.round(after / 2) } })];
      }
      case "horizontalRule":
        return [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 5, color: "000000", space: 1 } }, spacing: { after } })];
      case "pageBreak": return [new Paragraph({ pageBreakBefore: true, spacing: { after: 0, line: 20 } })];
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

  const none = { style: BorderStyle.NONE, size: 0, color: "auto" }, bare = { top: none, bottom: none, left: none, right: none };
  const nodes = expand(d.content.content, d), placed = placePhotos(nodes, d);
  // Word counts the space below the last row too, so photographs that fill a page need a hair less room.
  for (const p of placed.values()) if (!p.free) { p.left += p.w * 0.01; p.w *= 0.98; p.h *= 0.98; }
  const photos = new Map(await Promise.all([...placed].map(async ([i, p]) => [i, await image(d.files[String(nodes[i].attrs?.id)].path, p.cropped ? { ratio: p.w / p.h, at: p.at } : undefined)] as const)));
  const photo = (i: number, at: object): Paragraph[] => {
    const p = placed.get(i)!, cap = caption(nodes[i].attrs), below = twip(PHOTO_BELOW);
    return [
      new Paragraph({ ...at, spacing: { after: cap ? twip(1.5) : below }, children: [new ImageRun({ type: "jpg", data: photos.get(i)!, transformation: { width: px(p.w), height: px(p.h) } })] }),
      ...(cap ? [new Paragraph({ ...at, alignment: AlignmentType.CENTER, spacing: { after: below }, children: [new TextRun({ text: cap, italics: true, size: Math.round(l.size * 1.7) })] })] : []),
    ];
  };
  // Photographs placed by hand float at the same spot of the page, held by a line too thin to see.
  const floating = (list: number[], next = false): Paragraph[] => {
    const own = list.map((i) => [i, placed.get(i)!] as const).sort(([, a], [, b]) => a.free!.z - b.free!.z);
    return [
      new Paragraph({ ...(next ? { pageBreakBefore: true } : {}), spacing: { before: 0, after: 0, line: 20, lineRule: "exact" }, children: own.map(([i, p]) => new ImageRun({
        type: "jpg", data: photos.get(i)!, transformation: { width: px(p.w), height: px(p.h) },
        floating: { horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: emu(p.free!.x) }, verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: emu(p.free!.y) }, allowOverlap: true, zIndex: 10 + p.free!.z, wrap: { type: TextWrappingType.NONE } },
      })) }),
      ...own.filter(([i]) => caption(nodes[i].attrs)).map(([i, p]) => new Paragraph({
        frame: { type: "absolute", position: { x: twip(p.free!.x), y: twip(p.free!.y + p.h + 1.5) }, width: twip(p.w), height: twip(5), anchor: { horizontal: FrameAnchorType.PAGE, vertical: FrameAnchorType.PAGE }, wrap: FrameWrap.NONE },
        alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [new TextRun({ text: caption(nodes[i].attrs), italics: true, size: Math.round(l.size * 1.7) })],
      })),
    ];
  };
  // After the last words there is nothing left to push them along, so their pages are made here.
  let end = nodes.length;
  while (end && placed.get(end - 1)?.free) end--;
  const tail = nodes.slice(end).map((_, k) => end + k), pagesAfter = Math.max(-1, ...tail.map((i) => placed.get(i)!.free!.page));
  const ending = Array.from({ length: pagesAfter + 1 }, (_, k) => floating(tail.filter((i) => Math.max(0, placed.get(i)!.free!.page) === k), k > 0)).flat();
  const body = nodes.slice(0, end).flatMap((x, i) => {
    const p = placed.get(i);
    if (p?.free) return floating([i]);
    if (x.type === "pageBreak" && i === end - 1 && pagesAfter < 0) return []; // Nothing stands on the page it would begin.
    if (!p) return x.type === "photo" ? [] : block(x);
    const row = [...placed].filter(([, q]) => q.row === p.row);
    if (row.length === 1) return photo(i, { alignment: AlignmentType.LEFT, indent: { left: twip(p.left), right: twip(p.right) } });
    if (row[0][0] !== i) return []; // Its row has been written already.
    const wide = row.map(([, q], k) => twip(q.w + (k < row.length - 1 ? PHOTO_GAP : 0)));
    return [new Table({
      width: { size: wide.reduce((s, w) => s + w, 0), type: WidthType.DXA }, columnWidths: wide, indent: { size: twip(p.left), type: WidthType.DXA }, borders: { ...bare, insideHorizontal: none, insideVertical: none }, margins: { left: 0, right: 0 },
      rows: [new TableRow({ cantSplit: true, children: row.map(([k], c) => new TableCell({ width: { size: wide[c], type: WidthType.DXA }, borders: bare, margins: { left: 0, right: 0 }, children: photo(k, { alignment: AlignmentType.LEFT }) })) })],
    }), new Paragraph({ spacing: { after: 0, line: 20 } })];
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
      ...body, ...ending,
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
