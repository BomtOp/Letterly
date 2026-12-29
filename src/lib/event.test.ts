import { describe, expect, it } from "vitest";
import { answers, costTable, differs, follow, readStudents, reportDue, studentTable, total, writeStudents, type Facts } from "./event";
import { parseMarkup } from "@/engine/markup";

const day: Facts = { name: "Web Workshop", starts_on: "2027-04-28", ends_on: "2027-04-30", start_time: "10:00", end_time: "16:00", venue: "Seminar Hall 2", people: 80, participants: "Second year students", speaker: "", speaker_post: "", purpose: "", about: "A workshop.", needs: "", budget: [{ item: "Lunch", qty: 80, each: 90 }, { item: "Prints", qty: 3, each: 33.35 }], students: [{ name: "Asha", roll: "AB1234", section: "" }], club_id: null, attended: null, spent: null };

describe("an event's papers", () => {
  it("writes its days, hours and sums", () => {
    expect(answers("letter", day)).toMatchObject({ dates: "28 April 2027 to 30 April 2027", times: "10:00 AM to 4:00 PM", people: "80", total: "Rs. 7,300.05" });
    expect(answers("budget", { ...day, ends_on: null }).dates).toBe("28 April 2027");
    expect(answers("budget", { ...day, budget: [] })).toMatchObject({ items: "", total: "" });
    expect(total([{ item: "a", qty: 3, each: 0.1 }, { item: "b", qty: 1, each: 0.2 }])).toBe(0.5);
  });
  it("makes tables the page can show, whatever is typed in them", () => {
    const t = parseMarkup(costTable([{ item: "Mic | stand\n{{x}}", qty: 2, each: 150000 }]), [], true).content;
    expect(t).toHaveLength(1); expect(t[0].type).toBe("table"); expect(t[0].content).toHaveLength(3); expect(t[0].content!.every((r) => r.content!.length === 4)).toBe(true);
    expect(JSON.stringify(t)).toContain("Rs. 3,00,000");
    expect(studentTable(day.students).split("\n")[0]).toBe("| S. No. | Name | Roll number |");
  });
});
describe("when an event changes", () => {
  const now = { ...day, venue: "Auditorium", starts_on: "2027-05-04", ends_on: null };
  it("moves every draft on", () => {
    const r = follow("letter", day, now, answers("letter", day));
    expect(r.values).toEqual(answers("letter", now)); expect(r.changed.sort()).toEqual(["dates", "venue"]); expect(r.kept).toEqual([]);
  });
  it("keeps what the writer changed on the paper, and says so only when it matters", () => {
    const mine = { ...answers("letter", day), venue: "Seminar Hall 2, second floor", about: "My own words.", extra: "x" };
    const r = follow("letter", day, now, mine);
    expect(r.values).toMatchObject({ venue: "Seminar Hall 2, second floor", about: "My own words.", dates: "04 May 2027", extra: "x" }); expect(r.kept).toEqual(["venue"]);
  });
  it("fills what was empty, and clears what is gone", () => {
    expect(follow("report", day, { ...day, speaker: "Dr. A" }, {}).values.speaker).toBe("Dr. A");
    expect(follow("letter", day, { ...day, people: null }, answers("letter", day)).values.people).toBe("");
  });
  it("knows which papers a change touches", () => { expect(differs("duty", day, { ...day, budget: [] })).toBe(false); expect(differs("budget", day, { ...day, budget: [] })).toBe(true); });
});
describe("a pasted list of students", () => {
  it("reads Excel with headings in any order", () => expect(readStudents("S. No.\tRoll No\tStudent Name\tSection\n1\tAB12345\tAsha Rao\tII A\n2\tAB12346\tRavi K\tII B")).toEqual([{ name: "Asha Rao", roll: "AB12345", section: "II A" }, { name: "Ravi K", roll: "AB12346", section: "II B" }]));
  it("reads plain lines", () => expect(readStudents("1. Asha Rao, AB12345, II A\n- Ravi K, II B, AB12346\nMeena\n\n")).toEqual([{ name: "Asha Rao", roll: "AB12345", section: "II A" }, { name: "Ravi K", roll: "AB12346", section: "II B" }, { name: "Meena", roll: "", section: "" }]));
  it("goes round", () => { const l = readStudents("Asha Rao, AB12345, II A\nRavi K"); expect(readStudents(writeStudents(l))).toEqual(l); });
});
it("asks for a report two days after the last day, and stops in time", () => {
  const e = { ...day, no_report: false };
  expect(reportDue(e, "2027-05-01")).toBeNull(); expect(reportDue(e, "2027-05-02")).toBe(2); expect(reportDue(e, "2027-08-01")).toBeNull();
  expect(reportDue({ ...e, no_report: true }, "2027-05-02")).toBeNull(); expect(reportDue({ ...e, starts_on: null, ends_on: null }, "2027-05-02")).toBeNull();
});
