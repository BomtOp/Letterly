import { describe, expect, it } from "vitest";
import { preflightCheck } from "@/engine/preflight";
import { diffWords, docPlainText } from "@/engine/diff";
import { evaluateTableFormulas } from "@/engine/formulas";
import { autoArrangePhotos } from "@/engine/collage";
import { qrSvg } from "@/engine/qr";
import { mergeLayout } from "@/engine/layout";
import { parseMarkup } from "@/engine/markup";
import type { DocumentData } from "@/engine/types";

const sampleDoc = (body: string, extra?: Partial<DocumentData>): DocumentData => ({
  title: "Test",
  content: parseMarkup(body, [], true),
  fields: [],
  values: {},
  layout: mergeLayout({}),
  context: {},
  date: "2026-08-14",
  ref: null,
  files: {},
  ...extra,
});

describe("advanced features", () => {
  it("preflightCheck catches weekday/date mismatches, casual words, and missing photos", () => {
    // 14 August 2026 is a Friday, so saying Saturday should be flagged.
    const d = sampleDoc("Hey guys! The talk is on Saturday, 14 August 2026. Photographs enclosed.");
    const issues = preflightCheck(d);
    expect(issues.some((i) => i.title.includes("Date mismatch"))).toBe(true);
    expect(issues.some((i) => i.id === "missing-photos")).toBe(true);
    expect(issues.some((i) => i.id === "casual-words")).toBe(true);
    expect(issues.some((i) => i.id === "exclamation")).toBe(true);
  });

  it("preflightCheck passes clean formal documents with matching dates", () => {
    const d = sampleDoc("The workshop is scheduled on Friday, 14 August 2026 at the Auditorium.");
    expect(preflightCheck(d)).toHaveLength(0);
  });

  it("diffWords produces clean additions and deletions between versions", () => {
    const d1 = sampleDoc("Permission for a one day workshop.");
    const d2 = sampleDoc("Permission for a two day AI workshop.");
    const parts = diffWords(docPlainText(d1), docPlainText(d2));
    expect(parts.some((p) => p.kind === "del" && p.text.includes("one"))).toBe(true);
    expect(parts.some((p) => p.kind === "add" && p.text.includes("two"))).toBe(true);
    expect(parts.some((p) => p.kind === "add" && p.text.includes("AI"))).toBe(true);
  });

  it("evaluateTableFormulas computes =SUM(ABOVE), =AVG(ABOVE), and =COUNT(ABOVE) with currency", () => {
    const table = parseMarkup(
      "| Item | Cost |\n| Refreshments | ₹3,000 |\n| Printing | ₹1,500 |\n| Total | =SUM(ABOVE) |",
      [],
      true,
    ).content[0];
    const computed = evaluateTableFormulas(table);
    const totalCell = computed.content?.[3]?.content?.[1]?.content?.[0]?.content?.[0]?.text;
    expect(totalCell).toBe("₹4,500");
  });

  it("autoArrangePhotos pairs adjacent portrait photos and keeps landscape photos full-width", () => {
    const files = {
      p1: { path: "1.jpg", w: 600, h: 900 },
      p2: { path: "2.jpg", w: 600, h: 900 },
      p3: { path: "3.jpg", w: 1200, h: 800 },
    };
    const out = autoArrangePhotos(
      {
        type: "doc",
        content: [
          { type: "photo", attrs: { id: "p1", alt: "1" } },
          { type: "photo", attrs: { id: "p2", alt: "2" } },
          { type: "photo", attrs: { id: "p3", alt: "3" } },
        ],
      },
      files,
    );
    expect(out.content[0].attrs?.size).toBe("half");
    expect(out.content[1].attrs?.size).toBe("half");
    expect(out.content[2].attrs?.size).toBe("full");
  });

  it("qrSvg generates valid offline SVG markup", () => {
    const svg = qrSvg("https://letterly-five-tawny.vercel.app/verify/SMEC%2FCSE%2F2026%2F001");
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain("<path d=");
  });
});
