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
import { markSize, mergeLayout, pageSize } from "@/engine/layout";
import { parseMarkup, toMarkup } from "@/engine/markup";
import { chromeHtml, flowHtml } from "@/engine/render";
import { standaloneHtml } from "@/engine/standalone";
import type { DocumentData } from "@/engine/types";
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

describe("the library", () => {
  it.each(TEMPLATES.map((t) => [t.slug, t] as const))("%s uses every blank it asks for, and asks for every blank it uses", (_, t) => {
    const used = new Set([...t.body.matchAll(/\{\{([\w.]+)\}\}/g)].map((m) => m[1]));
    expect(t.fields.filter((f) => !used.has(f.key)).map((f) => f.key)).toEqual([]);
    const known = new Set(t.fields.map((f) => f.key));
    expect([...used].filter((k) => !known.has(k) && !resolveField(k, doc("")).builtIn)).toEqual([]);
  });
});

describe("files", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "latterly-"));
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
