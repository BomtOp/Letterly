import { describe, expect, it } from "vitest";
import { csvRows, listed, numbered, plainDates, rowsText, shown, withTables, woven } from "./papers";
import type { DocContent } from "@/engine/types";

describe("reading files", () => {
  it("reads quoted cells, whatever parts them", () => {
    expect(csvRows('Name,Note\r\n"A, B","said ""yes"""')).toEqual([["Name", "Note"], ["A, B", 'said "yes"']]);
    expect(csvRows("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("makes tables that can't break the page", () => {
    expect(rowsText([["Item", "Cost", ""], ["Pens | caps", "20\n30", ""], ["", "", ""]])).toBe("| Item | Cost |\n| Pens caps | 20 30 |");
  });
  it("shows the AI the start of a long table and puts all of it on the page", () => {
    const rows = [["No", "Team", "Score"], ...Array.from({ length: 60 }, (_, i) => [`${i + 1}`, `Team ${i + 1}`, `${i * 2}`])];
    const n = numbered([{ name: "scores.csv", text: rowsText(rows) }]);
    expect(n.text).toContain("and 21 more rows");
    expect(n.text).not.toContain("Team 60");
    expect(withTables("Scores:\n\n[table:1:2,3]\n\nThanks", n.tables)).toContain("| Team 60 | 118 |");
    expect(withTables("[table:9]", n.tables).trim()).toBe("");
  });
});

describe("what is kept back from a file", () => {
  it("finds names, roll numbers, phones and emails in lists", () => {
    const got = listed("| S.No | Student name | Roll no | Event |\n| 1 | Asha Verma | 22AB1A0501 | Quiz Night |\n| 2 | Ravi | 22AB1A0502 | Code Sprint |\n\nSpeaker: Neha Rao\nCall 98765 43210 or write to asha@example.com");
    expect(got).toEqual(expect.arrayContaining(["Asha Verma", "Ravi", "22AB1A0501", "22AB1A0502", "Neha Rao", "98765 43210", "asha@example.com"]));
    expect(got).not.toContain("Quiz Night");
  });
  it("finds names in any script, and leaves the headings beside them", () => {
    const got = listed("| Name | Cost |\n| రాము | 700 |\n| Asha Verma | 500 |");
    expect(got).toEqual(expect.arrayContaining(["రాము", "Asha Verma"])); expect(got).not.toContain("Cost");
  });
  it("leaves ordinary words, dates and amounts alone", () => {
    expect(listed("Web Workshop in Seminar Hall on 21 August 2026 for 60 students, budget 25000.\n| Item | Cost |\n| Projector Hire | 4500 |\n| Number of participants | 60 |")).toEqual([]);
  });
});

describe("rewriting a page", () => {
  const photo = { type: "photo", attrs: { id: "p1", width: 40 } };
  const was: DocContent = { type: "doc", content: [
    { type: "paragraph", attrs: { textAlign: "justify" }, content: [{ type: "text", text: "Stays", marks: [{ type: "underline" }] }] },
    { type: "paragraph" }, photo, { type: "paragraph", content: [{ type: "text", text: "Goes" }] }] };
  it("keeps what wasn't changed exactly, and photographs where they were", () => {
    const page = shown(was);
    expect(page).toBe("Stays\n\n[space]\n\n[photo:1]\n\nGoes");
    const next = woven(page.replace("Goes", "| A | B |\n| 1 | 2 |"), was, []);
    expect(next.content.slice(0, 3)).toEqual([was.content[0], { type: "paragraph" }, photo]);
    expect(next.content[3].type).toBe("table");
  });
  it("never loses a photograph, or repeats one", () => {
    expect(woven("New", was, []).content.at(-1)).toEqual(photo);
    expect(woven("[photo:1]\n\n[photo:1]\n\n[photo:7]", was, []).content).toEqual([photo]);
  });
});

describe("dates and times on a page", () => {
  it("writes them out as a letter does", () => {
    expect(plainDates("on 2027-01-22, from 10:00 to 15:30")).toBe("on 22 January 2027, from 10:00 AM to 3:30 PM");
  });
  it("leaves alone what may already be right", () => {
    for (const s of ["from 10:00 to 02:30", "from 10:00 AM to 3:30 PM", "Ref 2027-01-22-04", "{{event_date}} at {{start_time}}"]) expect(plainDates(s)).toBe(s);
  });
});
