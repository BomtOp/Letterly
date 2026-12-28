import { describe, expect, it } from "vitest";
import { titled } from "./pick";
import { grounded, hide, introduce, lacking, people, related, tell, typed, vault, type Me } from "./personal";

const me: Me = { full_name: "Asha Verma", role: "student", roll_no: "24X51A0501", designation: "", year_section: "III CSE B", phone: "98480 12345", email: "asha@example.edu" };
const at = { department: "Computer Science", club: "Byte Club" };

describe("what the AI is told", () => {
  it("never holds who the writer is", () => {
    const said = hide("I am asha  verma (24x51a0501), call 9848012345 or asha@example.edu. Ashaverma is someone else.", me);
    expect(said).toBe("I am {{sender.name}} ({{sender.roll_no}}), call {{sender.phone}} or {{sender.email}}. Ashaverma is someone else.");
    const intro = introduce(me, at, [hide("Asha Verma leads the design team", me)]);
    for (const secret of ["Asha", "Verma", "24X51A0501", "98480", "example.edu"]) expect(intro).not.toContain(secret);
    expect(intro).toContain("Year and section: III CSE B"); expect(intro).toContain("Club: Byte Club"); expect(intro).toContain("{{sender.name}} leads the design team");
  });
  it("offers only the blanks that hold something", () => expect(introduce({ ...me, phone: "" }, {}, [])).not.toContain("sender.phone"));
  it("puts the words back, and leaves other blanks alone", () => expect(tell("{{sender.name}}, {{ sender.department }}, {{club.name}}", me, at)).toBe("Asha Verma, Computer Science, {{club.name}}"));
});
describe("other people's names", () => {
  it("are found, and places are not", () => {
    expect(people("The coordinator is Dr. K. Mehta, and Mrs Rao helps.")).toEqual(["Dr. K. Mehta", "Mrs Rao"]);
    expect(people("Our coordinator is Dr. Kiran Mehta. I lead the club.")).toEqual(["Dr. Kiran Mehta"]);
    expect(people("Priya leads the poster team.", true)).toEqual(["Priya"]);
    expect(people("Our events are always in Seminar Hall 2.", true)).toEqual([]);
    expect(people("Kiran Shah leads us in Seminar Hall 2.", true)).toEqual(["Kiran Shah"]);
    expect(people("The poster team is led by Priya, every Friday in Block B.", true)).toEqual(["Priya"]);
  });
  it("stay behind numbers, and come back", () => {
    const v = vault(["Dr. K. Mehta", "Priya"]), sent = v.hide("Ask Priya or dr. k. mehta. Priyanka is not known.");
    expect(sent).toBe("Ask {{private.2}} or {{private.1}}. Priyanka is not known.");
    expect(v.tell(sent)).toBe("Ask Priya or Dr. K. Mehta. Priyanka is not known."); expect(v.tell("{{private.9}}x")).toBe("x");
  });
});
describe("what is remembered", () => {
  it("rests on what was typed", () => {
    const said = "Our faculty coordinator is Dr. Mehta. We always use Seminar Hall 2.";
    expect(grounded("The faculty coordinator is Dr. Mehta.", said)).toBe(true);
    expect(grounded("Usually holds events in Seminar Hall 2.", said)).toBe(true);
    expect(grounded("The faculty coordinator is Dr. Rao.", said)).toBe(false);
    expect(grounded("Usually holds events in Seminar Hall 3.", said)).toBe(false);
    expect(grounded("Can be called on 98480 12345.", "call 98480 12345")).toBe(false);
  });
  it("matches details loosely in spacing only", () => { expect(typed("III CSE-B", "I'm in iii cse b")).toBe(true); expect(typed("II CSE B", "I'm in iii cse b")).toBe(false); });
});
it("finds the earlier letter an event belongs to", () => {
  const letters = ["Library books", "Bus passes", "Sports day", "Cloud Computing workshop", "Lab keys"].map((text) => ({ text }));
  expect(related("A report on the cloud computing workshop", letters).map((l) => l.text)).toEqual(["Cloud Computing workshop", "Library books", "Bus passes", "Sports day"]);
});
it("asks only for details that suit the person", () => { expect(lacking(me)).toEqual([]); expect(lacking({ ...me, roll_no: "" })).toEqual(["roll number"]); expect(lacking({ ...me, role: "hod" })).toEqual(["designation"]); });
it("writes event names as titles", () => { expect(titled("quiz night")).toBe("Quiz Night"); expect(titled("a day of code")).toBe("A Day of Code"); expect(titled("AI for all")).toBe("AI for all"); });
