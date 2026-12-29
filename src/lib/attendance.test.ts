import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { joinDuty, ROLL_LIKE, sheet, tidyName, tidyRoll, whoCame, type Came } from "./attendance";
import { addMonths, atOnce, clashes, clashing, readMonth, samePlace, weeks, type OnCalendar, type Slot } from "./calendar";
import { codeGood, codeNow, GRACE, newPass, passGood, PASS_FOR, phoneMark, readMark, TURN } from "./door";

describe("the door", () => {
  const now = 1_800_000_000_000;
  it("takes a code for half a minute and no longer, and only for its own event", () => {
    const c = codeNow("a", now);
    expect(codeGood("a", c, now + TURN * GRACE)).toBe(true); expect(codeGood("a", c, now + TURN * (GRACE + 1))).toBe(false); expect(codeGood("a", codeNow("a", now + TURN), now)).toBe(false); expect(codeGood("b", c, now)).toBe(false);
    for (const bad of ["", "x", c.slice(1), `${c}x`, "é".repeat(10)]) expect(codeGood("a", bad, now)).toBe(false);
  });
  it("gives a pass for five minutes that can't be made up or moved", () => {
    const p = newPass("a", now); expect(newPass("a", now)).not.toBe(p); expect(passGood("a", p, now + PASS_FOR)).toBe(true); expect(passGood("a", p, now + PASS_FOR + 1)).toBe(false); expect(passGood("a", p, now - 1)).toBe(false); expect(passGood("b", p, now)).toBe(false);
    const [, n, s] = p.split("."); expect(passGood("a", `${(now + 1e9).toString(36)}.${n}.${s}`, now + 1e9)).toBe(false); expect(passGood("a", "", now)).toBe(false);
  });
  it("remembers a phone for its day", () => { const m = phoneMark("a", "2027-01-12", "Asha రావు"); expect(readMark("a", m, "2027-01-12")).toBe("Asha రావు"); expect(readMark("a", m, "2027-01-13")).toBeNull(); expect(readMark("b", m, "2027-01-12")).toBeNull(); for (const bad of [undefined, "", "x", "x.y", "..."]) expect(readMark("a", bad, "2027-01-12")).toBeNull(); });
});
describe("an attendance list", () => {
  const c = (roll: string, day: string, name = "A", at = day): Came => ({ id: roll + day, day, name, roll, section: "", created_at: at });
  it("counts a person once over several days", () => { const w = whoCame([c("AB1", "2027-01-13"), c("ab1", "2027-01-12"), c("AB2", "2027-01-13")]); expect(w.days).toBe(2); expect(w.people.map((p) => [p.roll, p.days])).toEqual([["ab1", 2], ["AB2", 1]]); });
  it("adds to the duty list only who is missing", () => expect(joinDuty([{ name: "A", roll: "ab 1", section: "x" }, { name: "B", roll: "", section: "" }], [{ name: "Z", roll: "AB1", section: "" }, { name: "C", roll: "AB2", section: "" }]).map((s) => s.name)).toEqual(["A", "B", "C"]));
  it("reads roll numbers and names as people type them", () => { expect(tidyRoll(" 22xx1a 0501 ")).toBe("22XX1A0501"); for (const good of ["22XX1A0501", "101", "A/12-3"]) expect(ROLL_LIKE.test(good)).toBe(true); for (const bad of ["", "12", "ASHA", "=1+1", "1<B>"]) expect(ROLL_LIKE.test(bad)).toBe(false); expect(tidyName(" Asha |\n {{x}} ")).toBe("Asha x"); });
  it("writes a sheet Excel won't run", () => expect(sheet([["=1+1", 'a "b", c', "@x"]])).toBe('\uFEFF"\'=1+1","a ""b"", c","\'@x"'));
});
describe("the calendar", () => {
  const s = (x: Partial<Slot> = {}): Slot => ({ starts_on: "2027-01-12", ends_on: null, start_time: "", end_time: "", venue: "Seminar Hall 2", ...x }), e = (id: string, x: Partial<Slot> = {}) => ({ ...s(x), id, mine: false, name: id, club: "", written_by: "" }) as OnCalendar;
  it("knows one place under several spellings", () => {
    for (const same of ["seminar hall-02", "The Seminar  Hall 2", "Seminar Hall2"]) expect(samePlace("Seminar Hall 2", same)).toBe("yes");
    expect(samePlace("Seminar Hall 2", "Seminar Hall 2, Main Block")).toBe("maybe"); for (const not of ["Seminar Hall 3", "Seminar Hall", "", "Auditorium"]) expect(samePlace("Seminar Hall 2", not)).toBe("no"); expect(samePlace("", "")).toBe("no"); expect(samePlace("Block A", "Block B")).toBe("no");
  });
  it("knows when two events meet", () => {
    const at = (a: string, b: string, more: Partial<Slot> = {}) => s({ start_time: a, end_time: b, ...more });
    expect(atOnce(at("10:00", "12:00"), at("12:00", "14:00"))).toBe(false); expect(atOnce(at("10:00", "12:01"), at("12:00", "14:00"))).toBe(true); expect(atOnce(s(), at("12:00", "14:00"))).toBe(true); expect(atOnce(at("10:00", ""), at("16:00", "17:00"))).toBe(true); expect(atOnce(at("22:00", "02:00"), at("23:00", "23:30"))).toBe(true);
    expect(atOnce(s({ ends_on: "2027-01-14" }), s({ starts_on: "2027-01-14" }))).toBe(true); expect(atOnce(s({ ends_on: "2027-01-14" }), s({ starts_on: "2027-01-15" }))).toBe(false); expect(atOnce(s({ starts_on: null }), s())).toBe(false);
  });
  it("never sets an event against itself", () => { expect(clashes(s(), [e("a"), e("b")], "a").map((c) => c.event.id)).toEqual(["b"]); expect([...clashing([e("a"), e("b"), e("c", { venue: "Lab" })])]).toEqual(["a", "b"]); });
  it("lays out months from Monday", () => {
    for (let n = 0; n < 60; n++) { const m = addMonths("2026-01", n), w = weeks(m), all = w.flat(); expect(new Set(all).size).toBe(all.length); expect(new Date(all[0]).getUTCDay()).toBe(1); expect(all.filter((d) => d.startsWith(m)).length).toBe(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate()); expect(all.length).toBeLessThanOrEqual(42); }
    expect(addMonths("2026-12", 1)).toBe("2027-01"); expect(addMonths("2027-01", -1)).toBe("2026-12"); expect(readMonth("2027-13", "2026-12-29")).toBe("2026-12"); expect(readMonth("2027-02", "2026-12-29")).toBe("2027-02");
  });
});
