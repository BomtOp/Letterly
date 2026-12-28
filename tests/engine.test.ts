import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { cleanContent, plain, whole } from "@/engine/clean";
import { toDocx } from "@/engine/docx";
import { longDate, missing, resolveField } from "@/engine/fields";
import { addMark, markSize, mergeLayout, pageSize, pinMarks, placeMarks, unpinMarks } from "@/engine/layout";
import { parseMarkup, toMarkup } from "@/engine/markup";
import { chromeHtml, flowHtml } from "@/engine/render";
import { standaloneHtml } from "@/engine/standalone";
import type { DocumentData } from "@/engine/types";
import { removeBackground } from "@/lib/cutout";
import { liftInk } from "@/lib/ink";
import { htmlToPdf } from "@/lib/pdf";
import { TEMPLATES } from "../supabase/templates";

const doc = (body: string, more: Partial<DocumentData> = {}): DocumentData => ({
  title: "Test", content: parseMarkup(body), fields: [], values: {}, layout: mergeLayout(), date: "2026-08-05", ref: null, files: {},
  context: { institution: { name: "Greenfield Institute", short_name: "GI", address: "Lakeview Road", city: "Meridian", phone: "", email: "", website: "" }, signatories: [] }, ...more,
});
const url = (p: string) => p;

describe("content", () => {
  it("survives a round trip through markup", () => {
    const src = "# ^ Title\n\n**To**\n{{recipient.designation}}\n\nSome _text_ here.\n\n- one\n- two\n\n1. first\n2. second\n\n| A | B |\n| 1 | 2 |\n\n[page]\n\n[signatures:right]";
    expect(parseMarkup(toMarkup(parseMarkup(src)))).toEqual(parseMarkup(src));
  });
  it("leaves no way in for markup", () => {
    const html = flowHtml(doc("Hello <img src=x onerror=alert(1)> {{note}}", { fields: [{ key: "note", label: "Note", type: "text" }], values: { note: "<script>bad()</script>" } }), url);
    expect(html).not.toMatch(/<script|<img/);
    expect(cleanContent({ type: "doc", content: [{ type: "iframe", attrs: { src: "x" } }, { type: "paragraph", attrs: { style: "x", onclick: "y" }, content: [{ type: "text", text: "ok", marks: [{ type: "link", attrs: { href: "javascript:x" } }] }] }] }))
      .toEqual({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "ok" }] }] });
    expect(cleanContent("nonsense").content).toHaveLength(1);
  });
  it("refuses content that lost its blanks on the way to the server", () => {
    const attrs = Object.assign(Object.create(null), { key: "event" }); // What ProseMirror's getJSON gives us.
    const sent = plain({ type: "doc", content: [{ type: "paragraph", content: [{ type: "field", attrs }] }] });
    expect(Object.getPrototypeOf(sent.content[0].content![0].attrs)).toBe(Object.prototype);
    expect(whole(cleanContent(sent))).toBe(true);
    expect(whole(cleanContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "field", attrs: {} }] }] }))).toBe(false);
  });
  it("turns a long answer into paragraphs and lists, and drops an optional one left empty", () => {
    const fields = [{ key: "a", label: "A", type: "textarea" as const, required: true }, { key: "b", label: "B", type: "textarea" as const }];
    const html = flowHtml(doc("{{a}}\n\n{{b}}", { fields, values: { a: "First.\n\n- one\n- two" } }), url);
    expect(html).toBe("<p>First.</p><ul><li><p>one</p></li><li><p>two</p></li></ul>");
  });
  it("drops address lines with nothing to say", () => {
    const d = doc("**To**\n{{recipient.designation}}\n{{recipient.department}}\n{{institution.name}}");
    d.context.recipient = { name: "X", designation: "Principal", department: null };
    expect(flowHtml(d, url)).toBe("<p><strong>To</strong><br>Principal<br>Greenfield Institute</p>");
  });
  it("writes dates the college's way and knows what is missing", () => {
    expect(longDate("2026-08-05")).toBe("05 August 2026");
    const d = doc("{{x}}", { fields: [{ key: "x", label: "Event", type: "text", required: true }] });
    expect(missing(d, true)).toEqual(["Recipient", "Event"]);
    expect(resolveField("photos", d).text).toBe("0");
  });
  it("gives a wide logo the same presence as a round one, without squashing it", () => {
    const wide = markSize({ w: 1523, h: 366 }, 26), round = markSize({ w: 500, h: 500 }, 26);
    expect(wide.w / wide.h).toBeCloseTo(1523 / 366, 1);
    expect(wide.w * wide.h).toBeLessThanOrEqual(round.w * round.h * 1.05);
  });
  it("keeps layouts inside sensible limits whatever is stored", () => {
    const l = mergeLayout({ size: 9999, font: "comic", margins: { top: "x", left: -50 }, signatures: "no" });
    expect(l.size).toBeLessThanOrEqual(24); expect(l.font).toBe("tinos"); expect(l.margins.left).toBeGreaterThanOrEqual(0); expect(l.signatures).toEqual([]);
  });
});

describe("logos", () => {
  const logo = (id: string) => ({ id, name: id, path: `${id}.png`, w: 400, h: 400 });
  const d = doc("From {{club.name}}.", { layout: mergeLayout({ marks: [{ slot: "club" }, { slot: "club2" }, { slot: "department" }] }) });
  d.context = { ...d.context, club: { name: "Robotics", code: "R", logo: logo("a") }, club2: { name: "Film", code: "F", logo: logo("b") }, department: { name: "CSE", code: "CSE", logo: logo("c") } };
  it("puts both clubs on the letter, by name and by logo", () => {
    expect(flowHtml(d, url)).toContain("From Robotics and Film.");
    const html = chromeHtml(d.layout, d, url, 0, 1);
    expect([...html.matchAll(/class="doc-mark" src="(\w)/g)].map((m) => m[1])).toEqual(["a", "b", "c"]);
    expect(chromeHtml(d.layout, d, url, 1, 2)).not.toContain("doc-mark");
    expect(placeMarks(d.layout, { ...d.context, club2: null }).map((m) => m.id)).toEqual(["a", "c"]);
  });
  it("moves one logo without shifting the others, keeps it on the page, and can put it back", () => {
    const before = placeMarks(d.layout, d.context);
    const marks = pinMarks(d.layout, d.context).map((m, i) => (i === 1 ? { ...m, at: { x: 290, y: 150 } } : m));
    const l = mergeLayout(JSON.parse(JSON.stringify({ ...d.layout, marks })));
    const after = placeMarks(l, d.context);
    expect([after[0].x, after[2].x]).toEqual([before[0].x, before[2].x]);
    expect(after[1].x + after[1].box.w).toBeLessThanOrEqual(210); expect(after[1].y).toBe(150);
    expect(after.map((m) => m.wrap)).toEqual([true, false, true]);
    expect(placeMarks({ ...l, marks: unpinMarks(l.marks) }, d.context)).toEqual(before);
  });
  it("adds a logo beside ones that were moved, not on top of them", () => {
    const l = { ...d.layout, marks: pinMarks({ ...d.layout, marks: [{ slot: "club" as const }, { slot: "department" as const }] }, { ...d.context }) };
    const p = placeMarks({ ...l, marks: addMark(l, d.context, { slot: "club2" }, 1) }, d.context).sort((a, b) => a.x - b.x);
    expect(p).toHaveLength(3);
    p.slice(1).forEach((m, i) => expect(m.x).toBeGreaterThanOrEqual(p[i].x + p[i].box.w));
  });
  it("takes a plain background off, and leaves the same colour inside the artwork", async () => {
    const png = (svg: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">${svg}</svg>`)).png().toBuffer();
    const alpha = async (b: Buffer, x: number, y: number) => (await sharp(b).ensureAlpha().raw().toBuffer())[(y * 200 + x) * 4 + 3];
    const badge = '<circle cx="100" cy="100" r="80" fill="#123a7a"/><circle cx="100" cy="100" r="20" fill="#fff"/>';
    const cut = (await removeBackground(await png(`<rect width="200" height="200" fill="#fff"/>${badge}`)))!;
    expect([await alpha(cut, 3, 3), await alpha(cut, 100, 40), await alpha(cut, 100, 100)]).toEqual([0, 255, 255]);
    const dark = (await removeBackground(await png('<rect width="200" height="200" fill="#161616"/><circle cx="100" cy="100" r="60" fill="none" stroke="#e55" stroke-width="30"/>')))!;
    expect([await alpha(dark, 3, 3), await alpha(dark, 100, 100), await alpha(dark, 40, 100)]).toEqual([0, 0, 255]);
    expect(await removeBackground(cut)).toBeNull();
  });
});

describe("the writer's signature", () => {
  const close = "Yours faithfully,\n\n**{{sender.name}}**\n{{sender.designation}}";
  const signed = { sender: { image: "data:image/png;base64,AA", on: "" } };
  const make = (body: string, more: Partial<DocumentData> = {}) => {
    const d = doc(body, { signed, ...more });
    d.context.sender = { name: "Asha", designation: "Coordinator", roll_no: "", year_section: "", email: "", phone: "", department: null };
    return d;
  };
  it("goes above the name that closes the letter, once", () => {
    const html = flowHtml(make(`I am {{sender.name}}.\n\n${close}`), url);
    expect(html.match(/doc-mine/g)).toHaveLength(1);
    expect(html).toMatch(/<p><span class="doc-mine"[^>]*><img[^>]*><\/span><strong>Asha<\/strong><br>Coordinator<\/p>$/);
    expect(flowHtml(make("**Prepared by:**\n{{sender.name}}"), url)).toMatch(/<br><span class="doc-mine"/);
  });
  it("finds the name when it was typed by hand", () => {
    const typed = "**Subject: Leave**\n\nYours sincerely,\n\n**Asha**\nIII Year";
    expect(flowHtml(make(typed), url)).toMatch(/<p><span class="doc-mine"[^>]*><img[^>]*><\/span><strong>Asha<\/strong><br>III Year<\/p>$/);
    expect(flowHtml(make("Yours sincerely,\nASHA,"), url)).toMatch(/<br><span class="doc-mine"/);
    for (const other of ["Yours sincerely,\n\n**Ravi**", "Asha will attend.", "From\nAsha\n\nTo\nThe Principal\n\nThank you.", "**Asha**\n\n**Subject: Leave**\n\nThank you."]) expect(flowHtml(make(other), url)).not.toContain("doc-mine");
    expect(flowHtml(make(`From\nAsha\n\n${typed}`), url).match(/doc-mine/g)).toHaveLength(1);
  });
  it("stays off when it is switched off, missing, or has a space of its own", () => {
    expect(flowHtml(make(close, { layout: mergeLayout({ sign: false }) }), url)).not.toContain("doc-mine");
    expect(flowHtml(make(close, { signed: undefined }), url)).not.toContain("doc-mine");
    const d = make(`${close}\n\n[signatures:left]`);
    d.context.signatories = [{ person_id: "sender", name: "Asha", line: "Coordinator" }];
    const html = flowHtml(d, url);
    expect(html).not.toContain("doc-mine"); expect(html.match(/alt="Signature"/g)).toHaveLength(1);
  });
  it("is lifted off a photo of paper, leaving specks and shadows behind", async () => {
    const photo = (ink: string) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><defs><linearGradient id="g"><stop stop-color="#dfe1ea"/><stop offset="1" stop-color="#8d90a0"/></linearGradient></defs><rect width="900" height="900" fill="url(#g)"/>${ink}</svg>`)).jpeg().toBuffer();
    const cut = (await liftInk(await photo('<path d="M200 500 Q300 200 400 500 T700 420" fill="none" stroke="#1d2a55" stroke-width="8"/><circle cx="820" cy="80" r="3" fill="#333"/>')))!;
    const { data, info } = await sharp(cut).raw().toBuffer({ resolveWithObject: true });
    expect(info.width).toBeGreaterThan(480); expect(info.width).toBeLessThan(540);
    expect(data[3]).toBe(0);
    let on = 0; for (let i = 3; i < data.length; i += 4) if (data[i] > 200) on++;
    expect(on / (info.width * info.height)).toBeLessThan(0.12);
    expect(await liftInk(await photo(""))).toBeNull();
  });
});

describe("the library", () => {
  it.each(TEMPLATES.map((t) => [t.slug, t] as const))("%s uses every blank it asks for, and asks for every blank it uses", (_, t) => {
    const used = new Set([...t.body.matchAll(/\{\{([\w.]+)\}\}/g)].map((m) => m[1]));
    expect(t.fields.filter((f) => !used.has(f.key)).map((f) => f.key)).toEqual([]);
    const known = new Set(t.fields.map((f) => f.key));
    expect([...used].filter((k) => !known.has(k) && !resolveField(k, doc("")).builtIn)).toEqual([]);
  });
});

describe("files", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "letterly-"));
  afterAll(() => undefined);
  const long = doc(`${"Teams of three built a robot that follows a painted track, and each had two timed rounds. ₹500 each. ".repeat(70)}\n\n## Results\n\n${Array.from({ length: 60 }, (_, i) => `${i + 1}. Item number ${i + 1}`).join("\n")}\n\n[signatures:left]\n\nTHE END`);
  long.layout = mergeLayout({ footer: { pageNumbers: true } });
  long.context.signatories = [{ person_id: "role:hod", name: "", line: "Head of Department" }];
  it("prints true A4 pages, in order, with nothing lost", async () => {
    const file = path.join(dir, "a.pdf");
    writeFileSync(file, await htmlToPdf(await standaloneHtml(long, new Map()), pageSize(long.layout)));
    const info = execFileSync("pdfinfo", [file]).toString();
    expect(info).toMatch(/Page size:\s+59[45]\.\d+ x 84[12]/);
    const pages = Number(/Pages:\s+(\d+)/.exec(info)![1]);
    expect(pages).toBeGreaterThanOrEqual(3);
    const text = execFileSync("pdftotext", ["-layout", file, "-"]).toString();
    for (let i = 1; i <= 60; i++) expect(text).toContain(`${i}. Item number ${i}`.trim());
    expect(text).toContain(`Page ${pages} of ${pages}`);
    expect(text).toContain("THE END"); expect(text).toContain("₹500");
  });
  it("writes a Word file with editable text and the logo in it", async () => {
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "#123" } }).png().toBuffer();
    const d = doc("**Date:** {{date}}\n\nHello\n\n| A | B |\n| 1 | 2 |\n\n[signatures:left]");
    d.context.department = { name: "CS", code: "CS", logo: { id: "1", name: "CS", path: "l.png", w: 40, h: 40 } };
    const zip = await JSZip.loadAsync(await toDocx(d, async () => png));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("05 August 2026"); expect(xml).toContain("w:tbl"); expect(xml).not.toContain("**");
    expect(xml).toMatch(/w:pgSz w:w="1190\d" w:h="1683\d"/);
    expect(Object.keys(zip.files).some((f) => f.startsWith("word/media/"))).toBe(true);
  });
  it("draws the letterhead only on the first page", () => {
    const d = doc("x");
    d.context.letterhead = { id: "1", name: "L", path: "banner.png", w: 900, h: 100 };
    expect(chromeHtml(d.layout, d, url, 0, 2)).toContain("banner.png"); expect(chromeHtml(d.layout, d, url, 1, 2)).not.toContain("banner.png");
  });
  it("stamps a watermark on every page when set, and omits it otherwise", () => {
    const d = doc("x");
    expect(chromeHtml(d.layout, d, url, 0, 2)).not.toContain("doc-watermark");
    d.watermark = "DRAFT";
    expect(chromeHtml(d.layout, d, url, 0, 2)).toContain('<div class="doc-watermark" aria-hidden="true"><span>DRAFT</span></div>');
    expect(chromeHtml(d.layout, d, url, 1, 2)).toContain("DRAFT");
    expect(mergeLayout({ watermark: false }).watermark).toBe(false);
    expect(mergeLayout({}).watermark).toBe(true);
  });
  it("renders half-width photos with captions and proportional table colwidths", () => {
    const cleaned = cleanContent({
      type: "doc",
      content: [
        {
          type: "table",
          content: [{
            type: "tableRow",
            content: [
              { type: "tableHeader", attrs: { colwidth: [100] }, content: [{ type: "paragraph", content: [{ type: "text", text: "Particulars" }] }] },
              { type: "tableHeader", attrs: { colwidth: [300] }, content: [{ type: "paragraph", content: [{ type: "text", text: "Details" }] }] },
            ],
          }],
        },
        { type: "photo", attrs: { id: "p1", alt: "Talk", size: "half", caption: "Keynote session" } },
      ],
    });
    const d = doc("");
    d.content = cleaned;
    d.files = { p1: { path: "p1.jpg", w: 800, h: 600 } };
    const html = flowHtml(d, url);
    expect(html).toContain(`<col style="width:25.00%"><col style="width:75.00%">`);
    expect(html).toContain(`data-size="half"`);
    expect(html).toContain(`<span class="doc-photo-cap">Keynote session</span>`);
  });
});
