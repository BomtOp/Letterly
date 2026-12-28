import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import JSZip from "jszip";
import sharp from "sharp";
import { afterAll, describe, expect, it } from "vitest";
import { cleanContent, plain, whole } from "@/engine/clean";
import { copiesGap, makeCopies, matchColumns, pastedTable, readCopies, readTable } from "@/engine/copies";
import { toDocx } from "@/engine/docx";
import { longDate, missing, resolveField } from "@/engine/fields";
import { addMark, markSize, mergeLayout, pageSize, pinMarks, placeMarks, textHeight, unpinMarks } from "@/engine/layout";
import { parseMarkup, toMarkup } from "@/engine/markup";
import { arrange, halfWidth, PHOTO_BELOW, placePhotos, textWidth, widest } from "@/engine/photos";
import { chromeHtml, colShares, flowHtml } from "@/engine/render";
import { standaloneHtml } from "@/engine/standalone";
import type { DocumentData } from "@/engine/types";
import { removeBackground } from "@/lib/cutout";
import { liftInk } from "@/lib/ink";
import { picked } from "@/lib/pick";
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
    const club = doc("{{club.name}} asks"); club.context.club = null;
    expect(missing(club, false)).toEqual(["Club"]);
    expect(missing(doc("Name\n{{club.name}}", { context: { ...club.context } }), false)).toEqual([]); // That line leaves the page by itself.
    club.context.club = { name: "Robotics Club", code: "RC", logo: null };
    expect(missing(club, false)).toEqual([]);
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
  it("goes above a name typed by hand below the closing words, and nowhere else", () => {
    expect(flowHtml(make("I, Asha, ask for leave.\n\nYours sincerely,\n\n**asha**\nThird year"), url)).toMatch(/<p><span class="doc-mine"[^>]*><img[^>]*><\/span><strong>asha<\/strong><br>Third year<\/p>$/);
    expect(flowHtml(make("Thanking you,\n(Asha)"), url)).toContain("doc-mine");
    for (const none of ["**From**\nAsha\n\nPlease allow this.", "Yours sincerely,\n\nAsha Rao", "Yours sincerely,\n\n[Student Name]"]) expect(flowHtml(make(none), url)).not.toContain("doc-mine");
    expect(flowHtml(make(`${close}\n\nAsha`), url).match(/doc-mine/g)).toHaveLength(1);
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

describe("one for each person", () => {
  const fields = [{ key: "name", label: "Name on the certificate", type: "text" as const, required: true }, { key: "event", label: "Event", type: "text" as const, required: true }, { key: "on", label: "Date", type: "date" as const, required: true }, { key: "about", label: "About", type: "textarea" as const }];
  it("reads what Excel, Sheets and CSV files give", () => {
    expect(readTable('Name\tRoll\r\n"Asha\nVerma"\t21\r\n\t\r\n')).toEqual([["Name", "Roll"], ["Asha Verma", "21"]]);
    expect(readTable('Name,Role\n"Rao, Dev","said ""hi"""\nMira')).toEqual([["Name", "Role"], ["Rao, Dev", 'said "hi"'], ["Mira", ""]]);
    expect(readTable(" \n")).toEqual([]);
    expect(pastedTable("We met on Monday, and again on Friday.")).toBeNull();
  });
  it("matches columns to blanks by their headings, and dates the Indian way", () => {
    const rows = readTable("Event Date\tStudent Name\tEvent\n5/8/2026\tAsha\tHackathon\n06-08-2026\t\tQuiz");
    const m = matchColumns(rows, fields);
    expect(m).toEqual({ headings: true, columns: { name: 1, event: 2, on: 0 } });
    const c = makeCopies(rows.slice(1), m.columns, fields);
    expect(c).toEqual({ keys: ["name", "event", "on"], rows: [["Asha", "Hackathon", "2026-08-05"], ["", "Quiz", "2026-08-06"]] });
    expect(copiesGap(c, fields, 2)).toBe('Row 3 has nothing for "Name on the certificate".');
    expect(matchColumns(readTable("Asha Verma\nDev Rao"), fields)).toEqual({ headings: false, columns: { name: 0 } });
  });
  it("trusts nothing about a stored list", () => {
    expect(readCopies({ keys: ["name", 4], rows: [["A", "B"], "x", [7]] })).toEqual({ keys: ["name"], rows: [["A"], [""]] });
    expect([readCopies(null), readCopies({}), readCopies({ keys: [], rows: [["a"]] })]).toEqual([null, null, null]);
  });
  it("prints a whole copy for each row, in order, with each picture stored once", async () => {
    const people = Array.from({ length: 100 }, (_, i) => `Person ${i + 1} End`);
    const picture = `data:image/png;base64,${(await sharp({ create: { width: 700, height: 200, channels: 3, background: "#fff", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).png().toBuffer()).toString("base64")}`;
    const d = doc('# ^ {{name}}\n\nsrc="picture:0" for {{event}}', { fields, values: { name: "Wrong", event: "Quiz" }, copies: { keys: ["name"], rows: people.map((n) => [n]) } });
    d.context.letterhead = { id: "l", name: "L", path: "l.png", w: 700, h: 200 };
    const file = path.join(mkdtempSync(path.join(tmpdir(), "letterly-")), "copies.pdf"), pdf = await htmlToPdf(await standaloneHtml(d, new Map([["l.png", picture]])), pageSize(d.layout));
    writeFileSync(file, pdf);
    const pages = execFileSync("pdftotext", ["-layout", file, "-"]).toString().split("\f").slice(0, -1);
    expect(pages).toHaveLength(100);
    people.forEach((n, i) => expect(pages[i]).toContain(n));
    expect(pages.join()).not.toContain("Wrong");
    expect(pages[99]).toContain('src="picture:0" for Quiz');
    expect(pdf.length).toBeLessThan(2_500_000);
    expect(execFileSync("pdfimages", ["-list", file]).toString()).toContain("700");
  }, 60_000);
});

describe("photographs, columns and the draft stamp", () => {
  const cell = (type: string, text: string, attrs?: Record<string, unknown>) => ({ type, attrs, content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  it("keeps the widths of dragged columns, and shares the rest", () => {
    const table = (attrs: (Record<string, unknown> | undefined)[]) => cleanContent({ type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: attrs.map((a) => cell("tableHeader", "A", a)) }] }] }).content[0];
    const l = mergeLayout();
    expect(colShares(table([undefined, undefined]), l)).toBeNull();
    expect(colShares(table([{ colwidth: [100] }, { colwidth: [300] }]), l)).toEqual([0.25, 0.75]);
    const some = colShares(table([{ colwidth: [100] }, undefined, undefined]), l)!;
    expect(some[1]).toBe(some[2]); expect(some[0]).toBeLessThan(some[1]); expect(some.reduce((x, y) => x + y)).toBeCloseTo(1);
    expect(table([{ colwidth: ["1px;color:red"] }]).content![0].content![0].attrs).toBeUndefined();
  });
  it("prints captions and pairs, and never lets a caption bring markup in", () => {
    const d = doc("", { files: { a: { path: "a.jpg", w: 800, h: 600 } } });
    d.content = cleanContent({ type: "doc", content: [{ type: "photo", attrs: { id: "a", alt: "", size: "half", caption: "<b>First</b> round" } }] });
    expect(flowHtml(d, url)).toContain("--w:81.30mm"); expect(flowHtml(d, url)).toContain("&lt;b&gt;First&lt;/b&gt; round");
  });
  it("sets half-width photographs side by side in Word", async () => {
    const jpg = await sharp({ create: { width: 80, height: 60, channels: 3, background: "#123" } }).jpeg().toBuffer();
    const d = doc("", { files: Object.fromEntries(["a", "b", "c"].map((k) => [k, { path: `${k}.jpg`, w: 80, h: 60 }])) });
    d.content = cleanContent({ type: "doc", content: ["a", "b", "c"].map((id) => ({ type: "photo", attrs: { id, size: "half", caption: `Photo ${id}` } })) });
    const xml = await (await JSZip.loadAsync(await toDocx(d, async () => jpg))).file("word/document.xml")!.async("string");
    expect(xml.match(/<w:drawing>/g)).toHaveLength(3); expect(xml.match(/<w:tc>/g)).toHaveLength(2);
    for (const k of ["a", "b", "c"]) expect(xml).toContain(`Photo ${k}`);
  });
  it("places photographs the same way everywhere: side by side while they fit, lined up, and never past the border", () => {
    const files = Object.fromEntries(["a", "b", "c"].map((k) => [k, { path: `${k}.jpg`, w: 1500, h: 1000 }]));
    const layout = mergeLayout(), text = textWidth(layout);
    const put = (...list: Record<string, unknown>[]) => [...placePhotos(cleanContent({ type: "doc", content: list.map((a, i) => ({ type: "photo", attrs: { id: "abc"[i], ...a } })) }).content, { files, layout }).values()];
    const half = halfWidth(layout), [a, b, c] = put({ width: half }, { width: half }, { width: 50, align: "right" });
    expect([a.row, b.row, c.row]).toEqual([0, 0, 1]); expect(a.beside).toBe(true); expect(c.left + c.w).toBeCloseTo(text, 1);
    expect(put({ width: 40, align: "left" })[0].left).toBe(0);
    const [wide] = put({ width: 180 });
    expect(wide.w).toBeCloseTo((widest(layout) / 100) * text, 0); expect(wide.w).toBeLessThan(pageSize(layout).w - layout.frame.inset.left - layout.frame.inset.right);
    expect(put({ width: 60, ratio: 1 })[0].cropped).toBe(true); expect(put({ width: 60 })[0].cropped).toBe(false);
    expect(put({}, {})[1].row).toBe(1); // Ones from before keep a line each.
    expect(cleanContent({ type: "doc", content: [{ type: "photo", attrs: { id: "a", width: "9;color:red", ratio: 900, align: "x" } }] }).content[0].attrs).toEqual({ id: "a", alt: "", ratio: 6 });
  });
  it("leaves a photograph exactly where it was put, at any size, without moving the others", () => {
    const files = Object.fromEntries(["a", "b", "c"].map((k) => [k, { path: `${k}.jpg`, w: 1500, h: 1000 }])), layout = mergeLayout(), page = pageSize(layout);
    const put = (mid?: Record<string, unknown>) => placePhotos(cleanContent({ type: "doc", content: ["a", "b", "c"].map((id) => ({ type: "photo", attrs: { id, width: halfWidth(layout), ...(id === "b" ? mid : {}) } })) }).content, { files, layout });
    const moved = put({ at: { page: -1, x: 3, y: 7.25, z: 4 }, width: 6, ratio: 0.1 });
    expect(moved.get(1)!.free).toEqual({ page: -1, x: 3, y: 7.3, z: 4 }); expect(moved.get(1)!.w / moved.get(1)!.h).toBeCloseTo(0.1);
    expect([moved.get(0)!.row, moved.get(2)!.row]).toEqual([0, 0]); expect(moved.get(2)!.beside).toBe(true); // The ones left share the row.
    const far = put({ at: { page: 0, x: 900, y: 900, z: 0 }, width: 60 }).get(1)!;
    expect(far.free!.x + far.w).toBeCloseTo(page.w); expect(far.free!.y + far.h).toBeCloseTo(page.h);
    for (const at of ["left:0;color:red", 4, { x: "1px;}", page: "z" }]) expect(JSON.stringify(cleanContent({ type: "doc", content: [{ type: "photo", attrs: { id: "a", at } }] }))).not.toMatch(/px|red/);
  });
  it("floats a photograph placed by hand at the same spot in Word, on a page of its own if it stands on one", async () => {
    const jpg = await sharp({ create: { width: 80, height: 60, channels: 3, background: "#123" } }).jpeg().toBuffer();
    const d = doc("", { files: { a: { path: "a.jpg", w: 80, h: 60 }, b: { path: "b.jpg", w: 80, h: 60 } } });
    d.content = cleanContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }, { type: "photo", attrs: { id: "a", at: { page: 0, x: 10, y: 20, z: 0 }, width: 30, caption: "Winners" } }, { type: "photo", attrs: { id: "b", at: { page: 1, x: 30, y: 40, z: 0 }, width: 30 } }] });
    const xml = await (await JSZip.loadAsync(await toDocx(d, async () => jpg))).file("word/document.xml")!.async("string");
    expect(xml.match(/<wp:anchor /g)).toHaveLength(2); expect(xml).toContain("<wp:posOffset>360000</wp:posOffset>"); expect(xml).toContain("<wp:posOffset>1440000</wp:posOffset>");
    expect(xml.match(/<w:pageBreakBefore/g)).toHaveLength(1); expect(xml).toContain("Winners"); expect(xml).toContain("<w:framePr");
  });
  it("fills a page with two, four or six photographs, captions included", () => {
    const files = Object.fromEntries("abcdef".split("").map((k) => [k, { path: `${k}.jpg`, w: 1500, h: 1000 }])), layout = mergeLayout();
    for (const [across, down] of [[1, 2], [2, 2], [2, 3]] as const) {
      const ids = "abcdef".slice(0, across * down).split("");
      const nodes = arrange(ids.map((k) => ({ f: files[k] })), layout, across, down).map((a, i) => ({ type: "photo", attrs: { ...a, id: ids[i], caption: i ? "" : "First" } }));
      const all = [...placePhotos(nodes, { files, layout }).values()];
      expect(new Set(all.map((p) => p.row)).size).toBe(down);
      const tall = all.filter((_, i) => i % across === 0).reduce((s, p) => s + p.h + p.words, 0) + PHOTO_BELOW * (down - 1);
      expect(tall).toBeLessThanOrEqual(textHeight(layout, 1)); expect(tall).toBeGreaterThan(textHeight(layout, 1) - 4);
    }
  });
  it("leaves out what was optional and not answered, with the heading or row that introduced it", () => {
    const f = (key: string, required: boolean) => ({ key, label: key, type: "textarea" as const, required });
    const d = doc("## Areas\n\n{{topics}}\n\n## Outcome\n\n{{out}}\n\n| Particulars | Details |\n| Speaker | {{who}} |\n| Venue | {{out}} |\n\n## Students:\n\n{{who}}\n\nThank you", { fields: [f("topics", false), f("who", false), f("out", true)] });
    const none = flowHtml(d, url);
    for (const gone of ["Areas", "Speaker", "Students:"]) expect(none).not.toContain(gone);
    for (const kept of ["Outcome", "Venue", "Thank you"]) expect(none).toContain(kept);
    const all = flowHtml({ ...d, values: { topics: "Robots", who: "Someone" } }, url);
    for (const kept of ["Areas", "Robots", "Speaker", "Students:"]) expect(all).toContain(kept);
  });
  it("stamps a page only when asked", () => {
    const d = doc("x");
    expect(d.layout.watermark).toBe(false); expect(chromeHtml(d.layout, d, url, 0, 1)).not.toContain("doc-watermark");
    expect(chromeHtml(d.layout, { ...d, watermark: "DRAFT" }, url, 1, 2)).toContain("<span>DRAFT</span>");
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
});

describe("the template the AI chose", () => {
  const list = [{ name: "Letter" }, { name: "Club letter" }, { name: "Event permission" }];
  it("understands a number, a number in words, and a name", () => {
    for (const said of ["3", " 3.", "Template 3", "3. Event permission", "event permission", "**Event Permission**"]) expect(picked(list, said)?.name).toBe("Event permission");
    expect(picked(list, "Club letter")?.name).toBe("Club letter");
    for (const said of ["", "none", "0", "9"]) expect(picked(list, said)).toBeUndefined();
  });
});
