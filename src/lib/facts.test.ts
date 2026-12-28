import { describe, expect, it } from "vitest";
import { parseMarkup, toMarkup } from "@/engine/markup";
import { TEMPLATES } from "../../supabase/templates";
import { checkPage, dates, sums, tidyPage, worthAsking } from "./facts";
import { shown, woven } from "./papers";

const today = "2026-12-28";
const iso = (s: string) => dates(s, today).map((d) => d.iso);
const look = (page: string, source: string, more = {}) => checkPage(page, { source, today, keys: ["event"], ...more });

describe("dates however they are written", () => {
  it.each([
    ["2027-01-22", ["2027-01-22"]], ["22 January 2027", ["2027-01-22"]], ["22nd Jan, 2027", ["2027-01-22"]], ["January 22, 2027", ["2027-01-22"]], ["05/02/2027", ["2027-02-05"]], ["5-2-27", ["2027-02-05"]], ["5.2.2027", ["2027-02-05"]],
    ["feb 24 nunchi", ["2027-02-24"]], ["21 and 22 August 2027", ["2027-08-21", "2027-08-22"]], ["21st to 24th March 2027", ["2027-03-21", "2027-03-22", "2027-03-23", "2027-03-24"]], ["on 20 December", ["2026-12-20"]], ["12 January", ["2027-01-12"]],
    ["31 February 2027", []], ["Room 21, Block 4", []], ["may 30 students come", []], ["10:30 to 11:45", []], ["version 1.2.3.4", []],
  ])("%s", (s, want) => { if (s.startsWith("may 30")) return expect(iso(s).length).toBeLessThan(2); expect(iso(s)).toEqual(want); });
  it("hears the weekday", () => {
    expect(dates("Friday, 23 January 2027", today)[0].weekday).toBe("Friday");
    expect(dates("23 January 2027 (Friday)", today)[0].weekday).toBe("Friday");
  });
});

describe("the shape of a page", () => {
  it("keeps signatures, tables and lists apart from sentences", () => {
    const p = tidyPage("Yours faithfully,\n[signatures:left]\n{{sender.name}}\n\nThe budget:\n| Item | Cost |\n|---|---|\n| Snacks | 300 |\nThank you.", []);
    expect(p).toBe("Yours faithfully,\n\n[signatures:left]\n\n{{sender.name}}\n\nThe budget:\n\n| Item | Cost |\n| Snacks | 300 |\n\nThank you.");
    expect(parseMarkup(p, [], true).content.map((n) => n.type)).toEqual(["paragraph", "signatures", "paragraph", "paragraph", "table", "paragraph"]);
  });
  it("puts blanks under their right names, and drops lines of ones that don't exist", () => {
    expect(tidyPage("**{{recipient.designation}}**\n{{recipient.institution}}\n{{recipient.institution_address}}\n{{recipient.institution_city}}\n{{recipient.fax}}", [])).toBe("**{{recipient.designation}}**\n{{institution.name}}\n{{institution.address}}\n{{institution.city}}");
    expect(tidyPage("{{ Event }} by {{sender.club}}", ["event"])).toBe("{{event}} by {{club.name}}");
  });
  it("cleans up Markdown and escaped line breaks", () => {
    expect(tidyPage("### Outcome\\n* one\\n* two", [])).toBe("## Outcome\n\n- one\n- two");
    expect(tidyPage("```\nHello\n```", [])).toBe("Hello");
  });
  it("leaves an address and a normal page alone", () => {
    const s = "**Date:** {{date}}\n\n**To**\n**{{recipient.designation}}**\n{{institution.name}}\n\n1. One\n2. Two\n\n[space]\n\n^ Centred\n\n---";
    expect(tidyPage(s, [])).toBe(s);
  });
});

describe("sums", () => {
  const bill = (a: string, b: string, sub: string, gst: string, all: string) => `Costs come to Rs. ${all}.\n\n| Item | Quantity | Unit price (Rs) | Amount (Rs) |\n| Kits | 35 | 249 | ${a} |\n| Trophies | 6 | 1,175 | ${b} |\n| Subtotal |  |  | ${sub} |\n| GST 18% |  |  | ${gst} |\n| Total |  |  | ${all} |`;
  const ask = "35 kits at 249, 6 trophies at 1175, 18% GST";
  it("leaves a right bill alone", () => { const s = bill("8715", "7050", "15765", "2837.70", "18602.70"); expect(sums(s, ask)).toEqual({ markup: s, notes: [] }); });
  it("puts wrong ones right, in the sentence too", () => {
    expect(sums(bill("8,515", "7,050", "15,565", "2,801.70", "18,366.70"), ask).markup).toBe(bill("8,715", "7,050", "15,765", "2,837.70", "18,602.70"));
  });
  it("says so when the writer's own total is wrong, and changes nothing", () => {
    const s = "| Item | Amount |\n| Snacks | 3000 |\n| Prizes | 2000 |\n| Total | 6000 |", r = sums(s, "Snacks 3000 prizes 2000 total 6000");
    expect(r.markup).toBe(s); expect(r.notes[0]).toContain("5,000");
  });
  it("doesn't touch tables that aren't bills, or ones with discounts", () => {
    for (const s of ["| Team | Members | Score |\n| A | 3 | 40 |\n| Total | 3 | 90 |", "| Item | Amount |\n| Hall | 5000 |\n| Mic | 1000 |\n| Discount | 500 |\n| Total | 5500 |", "| Item | Cost |\n| Hall | free |\n| Mic | 1000 |\n| Food | 500 |\n| Total | 9000 |"]) expect(sums(s, "").markup).toBe(s);
  });
});

describe("facts that nobody gave", () => {
  const ask = "Permission for a robo race on 22 January 2027 in Main Seminar Hall, 10 AM to 3:30 PM, 20 teams of 3, Rs 1.5 lakh budget";
  it("passes a faithful letter", () => {
    const r = look("**Subject:** Request for permission\n\nWe request permission for the race on 22 January 2027, from 10:00 AM to 3:30 PM, for 20 teams of 3, 60 students in all, with Rs. 1,50,000.", ask);
    expect(r.notes).toEqual([]); expect(r.faults).toEqual([]);
  });
  it("catches invented dates, times, numbers and people", () => {
    const n = look("The race is on 25 March 2027 at 9:15 AM for 75 students, with Dr. Meera Nair as the guest.", ask).notes.join(" ");
    for (const x of ["25 March 2027", "9:15 AM", "75", "Dr. Meera Nair"]) expect(n).toContain(x);
  });
  it("follows what can be worked out", () => {
    expect(look("From 24 February 2027 to 26 February 2027, 09:30 to 16:00.", "feb 24 nunchi 3 rojula workshop, 9.30 to 4").notes).toEqual([]);
    expect(look("From 10:00 AM to 3:30 PM.", "10 to 3.30, in the hall").notes).toEqual([]);
    expect(look("72 members came, 90 percent of the 80 expected. Four won prizes.", "72 of the 80 came, four got prizes").notes).toEqual([]);
    expect(look("It will be held on 02 January 2027.", "next Saturday").notes).toEqual([]);
  });
  it("says a picture's facts should be compared, not that they are wrong", () => {
    const r = look("The fest is on 25 March 2027.", "Write it from the poster", { pictures: true });
    expect(r.notes[0]).toMatch(/^Read from your picture/); expect(r.faults).toEqual([]);
  });
  it("ignores row numbers, list numbers and the academic year", () => {
    expect(look("| S.No | Student |\n| 1 | Asha |\n| 2 | Ravi |\n| 3 | John |\n\n1. First\n2. Second\n\nFor the year 2026-27.", "Asha, Ravi and John for 2026-27").notes).toEqual([]);
  });
});

describe("dates that can't be right", () => {
  it("tells the writer about a weekday that doesn't match", () => {
    expect(look("The event is on 23 January 2027.", "on Friday, 23 January 2027").notes).toEqual(["You wrote Friday for 23 January 2027, which is a Saturday. Check which one is right."]);
  });
  it("puts the AI's own wrong weekday right", () => {
    expect(look("The event is on Friday, 23 January 2027.", "on 23 January 2027").markup).toBe("The event is on Saturday, 23 January 2027.");
  });
  it("notices a request for a day that has gone", () => {
    expect(look("**Subject:** Request for permission\n\nThe talk is on 05 January 2026.", "talk on 5 January 2026").notes[0]).toContain("already passed");
    expect(look("**Subject:** Report on the talk\n\nThe talk was on 20 December 2026.", "talk on 20 December").notes).toEqual([]);
  });
  it("gives the letter's own date back to letterly", () => {
    expect(look("Date: 2027-02-27\n\nHello", "", { had: "**Date:** {{date}}" }).markup).toBe("Date: {{date}}\n\nHello");
    expect(look("**Date:** 15 January 2027\n\nHello", "date the letter 15 January 2027", { had: "**Date:** {{date}}" }).markup).toContain("15 January 2027");
  });
});

describe("gaps", () => {
  it("never prints a placeholder", () => {
    for (const s of ["The guest is [Name of the guest].", "Held in XXX.", "The venue is TBD.", "Dear [Your Name],"]) { const r = look(s, ""); expect(r.markup).toContain("________"); expect(r.faults.length).toBeGreaterThan(0); }
  });
  it("notices a lost signature", () => { expect(look("Bye", "", { had: "{{sender.name}}" }).faults[0]).toContain("sender.name"); });
  it("asks only what letterly can't know", () => {
    expect(worthAsking(["What is the recipient institution name?", "Recipient address", "What is the date of the letter?", "What is the name of the hackathon?", "What are the names of the 4 students?"])).toEqual(["What is the name of the hackathon?", "What are the names of the 4 students?"]);
  });
});

describe("every template in the library", () => {
  it.each(TEMPLATES.map((t) => [t.name, t] as const))("%s comes through untouched", (_, t) => {
    const doc = parseMarkup(t.body, t.fields), page = shown(doc), r = checkPage(page, { source: page, said: "Write it", today, keys: t.fields.map((f) => f.key), had: page });
    expect(toMarkup(woven(r.markup, doc, t.fields))).toBe(toMarkup(doc));
    expect([...r.notes, ...r.faults]).toEqual([]);
  });
});
it("stays quick on very long and very odd text", () => {
  for (const s of ["| Asha Verma | 22AB1A0501 | 21/08/2026 | 4,500 |\n".repeat(1500), "21, 22 and ".repeat(5000), "{{".repeat(20000), "[Aa".repeat(20000), "1".repeat(60000), "A. ".repeat(20000)]) { const t = Date.now(); checkPage(s, { source: s, today, keys: [] }); expect(Date.now() - t).toBeLessThan(1000); }
});
