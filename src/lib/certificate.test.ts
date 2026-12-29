import { describe, expect, it } from "vitest";
import { certificateHtml, ownHtml } from "@/engine/certificate";
import { because, freshItem, onPaper, readCode, readItems, spaced, type Certificate } from "./certificate";
import { readSpan, recordData, spans, tally, type Done } from "./record";

const c: Certificate = { code: "AB12CD34EF56", name: "Asha <b>Rao</b>", roll: "AB1234", kind: "participation", award: "", event_name: "Web & AI", starts_on: "2027-01-12", ends_on: null, venue: "Hall 2", club_name: "Byte Club" };
const say = (x: Partial<Certificate>) => { const b = because({ ...c, ...x }); return `${b.before} ${b.event}${b.after}`; };
describe("a certificate", () => {
  it("says what it is for", () => {
    expect(say({})).toBe("for taking part in Web & AI, organised by Byte Club on 12 January 2027 at Hall 2.");
    expect(say({ kind: "achievement", award: "first place", ends_on: "2027-01-13", club_name: "", venue: "" })).toBe("for achieving first place in Web & AI, held from 12 January 2027 to 13 January 2027.");
    expect(say({ kind: "appreciation", club_name: "", venue: "" })).toBe("in appreciation of their help with Web & AI, held on 12 January 2027.");
  });
  it("reads a code however it is typed", () => {
    expect(readCode(" ab12-cd34 ef56")).toBe("AB12CD34EF56"); expect(readCode("OB12CD34EFI6")).toBe("0B12CD34EF16"); expect(readCode("AB12")).toBeNull(); expect(readCode("ZZ12CD34EF56")).toBeNull(); expect(spaced(c.code)).toBe("AB12-CD34-EF56");
  });
  it("prints names as words, never as part of the page", () => {
    const page = { width: 297, height: 210 }, design = { id: "", name: "", path: "p", ...page, items: [freshItem("name", page), freshItem("code", page)] };
    for (const html of [certificateHtml({ certificate: c, signers: [], context: {}, site: "https://x.example/certificate" }, () => ""), ownHtml({ design, certificate: c, site: "https://x.example/certificate" }, () => "")]) { expect(html).toContain("Asha &lt;b&gt;Rao"); expect(html).toContain("AB12-CD34-EF56"); expect(html).toContain("<svg"); }
  });
  it("keeps what is placed on the page, whatever was stored", () => {
    const page = { width: 210, height: 297 }, [a, b] = readItems([{ part: "name", x: 900, y: -5, w: 5000, size: 9999, color: "red;}", font: "x" }, { part: "code", x: 1, y: 1, w: 1 }, { part: "name" }, { part: "nope" }, null], page);
    expect(a).toMatchObject({ x: 0, y: 0, w: 210, size: 96, color: "#1b1830", font: "source", align: "center" }); expect(b).toMatchObject({ part: "code", w: 16 }); expect(readItems("no", page)).toEqual([]);
  });
  it("takes a picture's shape as paper", () => { expect(onPaper(3508, 2480)).toEqual({ width: 297, height: 210 }); expect(onPaper(1240, 1754)).toEqual({ width: 210, height: 297 }); expect(onPaper(2000, 1000)).toEqual({ width: 297, height: 148.5 }); });
});
describe("a yearly record", () => {
  const e = (x: Partial<Done>): Done => ({ id: "", mine: true, written_by: "", name: "A | **B**", starts_on: "2026-08-01", ends_on: null, venue: "", speaker: "", people: 60, attended: null, planned: 5000, spent: null, certificates: 0, ...x });
  it("runs from June to May", () => {
    expect(readSpan(null, "2026-12-29")).toMatchObject({ key: "2026-27", from: "2026-06-01", to: "2027-05-31" }); expect(readSpan("junk", "2027-05-31").key).toBe("2026-27"); expect(readSpan("2099-00", "2026-01-01").key).toBe("2099-00"); expect(readSpan("2026", "2026-12-29")).toMatchObject({ from: "2026-01-01", to: "2026-12-31" });
    expect(new Set(spans("2026-12-29").map((s) => s.key)).size).toBe(6);
  });
  it("adds up only what was noted after the event, and says what is missing", () => {
    const all = [e({ attended: 50, spent: 4200.5 }), e({ attended: 0, spent: 0 }), e({}), e({ starts_on: "2026-12-28", ends_on: "2026-12-30", attended: 999 })], t = tally(all, "2026-12-29");
    expect(t).toMatchObject({ coming: 1, attended: 50, spent: 4200.5 }); expect(t.over).toHaveLength(3); expect(t.noCost).toHaveLength(1);
    const text = JSON.stringify(recordData({ club: "Byte Club", span: readSpan("2026-27", "2026-12-29"), events: all, context: {}, today: "2026-12-29" }).content);
    expect(text).toContain("60 expected"); expect(text).toContain("Not noted"); expect(text).toContain("A | **B**"); expect(text).toContain("Rs. 4,200.50"); expect(text).toContain("\"4,200.50\""); expect(text).toContain("1 event has no spending noted");
  });
});
