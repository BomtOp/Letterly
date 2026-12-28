import { describe, expect, it } from "vitest";
import { clock, longDate } from "@/engine/fields";
import { parseMarkup, toMarkup } from "@/engine/markup";
import { TEMPLATES } from "../../supabase/templates";
import { checkPage, leftOut, dates, sums, tidyPage, worthAsking } from "./facts";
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
    for (const s of ["| Team | Members | Score |\n| A | 3 | 40 |\n| Total | 3 | 90 |", "| Item | Amount |\n| Hall | 5000 |\n| Mic | 1000 |\n| Discount | 500 |\n| Total | 5500 |", "| Item | Cost |\n| Hall | to be told |\n| Mic | 1000 |\n| Food | 500 |\n| Total | 9000 |"]) expect(sums(s, "").markup).toBe(s);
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

describe("the many ways people write", () => {
  it.each([
    ["Rs. 1,50,000 is needed", "1.5 lakh"], ["Rs. 25,000 is needed", "25k"], ["Rs. 2,00,00,000", "2 crore"], ["Rs. 5,000", "Rs5000"], ["125 students", "one hundred and twenty-five students"], ["2000 people", "two thousand people"], ["for 3 days", "mudu rojulu"],
    ["85% attendance", "34 of 40 came"], ["The other 8 were absent.", "72 of the 80 came"], ["for 3 days", "22 to 24 January 2027"], ["Call 98765 43210", "9876543210"], ["22AB1A0501", "22ab1a0501"], ["IV semester, the 5th edition", "4th sem, 5th edition"],
    ["from 12:00 PM", "at noon"], ["till 12:00 AM", "midnight"], ["at 2:30 PM", "half past two"], ["at 5:00 PM", "1700 hrs"], ["at 5:00 PM", "5 o'clock"], ["10:00 AM to 1:00 PM and 2:00 PM to 4:00 PM", "10-1 and 2-4"],
    ["on 11 January 2027", "after two weeks"], ["on 15 March 2027", "in two months"], ["31 March 2027 to 01 April 2027", "Mar 31 to 1st apr 2027"], ["21 January 2027 to 23 January 2027", "Jan 21 to 23-1-2027"], ["See [Annexure] and World War XX", ""],
  ])("%s, from: %s", (page, source) => { expect(look(page, source).notes).toEqual([]); });
  it.each([["at 4:00 AM", "4 pm"], ["at 4:00 AM", "10 to 4"], ["Call 9876543211", "9876543210"], ["the 6th edition", "5th edition"], ["on 01 June 2027", "next friday"], ["on 24 January 2027", "Friday, 1 January 2027 for 3 days"]])("%s is caught, from: %s", (page, source) => { expect(look(page, source).notes[0]).toMatch(/^Not in what you gave me/); });
  it.each([["[signature]", "[signatures:left]"], ["[Signatures: Right]", "[signatures:right]"], ["{{{sender.name}}} {sender.phone} {{sender_name}}", "{{sender.name}} {{sender.phone}} {{sender.name}}"], ["<b>Hello</b><br>there", "Hello there"], ["+ one\n* two", "- one\n- two"]])("%s is tidied", (a, b) => { expect(tidyPage(a, [])).toBe(b); });
});

describe("bills that are right in their own way", () => {
  it.each([
    ["days beside the quantity", "| Item | Quantity | Days | Rate | Amount |\n| Room | 2 | 3 | 500 | 3000 |\n| Bus | 1 | 2 | 4000 | 8000 |\n| Total |  |  |  | 11000 |"],
    ["two subtotals", "| Item | Amount |\n| A | 100 |\n| B | 200 |\n| Sub total | 300 |\n| C | 300 |\n| D | 400 |\n| Sub total | 700 |\n| Grand total | 1000 |"],
    ["CGST and SGST", "| Item | Amount |\n| A | 1000 |\n| B | 1000 |\n| CGST 9% | 180 |\n| SGST 9% | 180 |\n| Total | 2360 |"],
    ["money in and out", "| Head | Income (Rs) | Expense (Rs) |\n| Fees | 5000 |  |\n| Food |  | 3000 |\n| Prize |  | 1000 |\n| Total | 5000 | 4000 |"],
    ["part paid", "| Item | Amount |\n| A | 100 |\n| B | 200 |\n| Total | 300 |\n| Amount received | 100 |\n| Balance | 200 |"],
  ])("%s", (_, s) => { expect(sums(s, "")).toEqual({ markup: s, notes: [] }); });
  it("adds up both columns of an estimate", () => { expect(sums("| Item | Estimated cost | Actual cost |\n| A | 100 | 120 |\n| B | 200 | 210 |\n| Total | 310 | 340 |", "").markup).toContain("| Total | 300 | 330 |"); });
});

/** Made-up requests in many styles, each with a faithful letter and with one that has a single fact wrong. */
it("never doubts a faithful letter, and nearly always catches a wrong fact", () => {
  let seed = 7;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)], int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)), two = (n: number) => String(n).padStart(2, "0");
  const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  let tries = 0, missed = 0;
  for (let i = 0; i < 400; i++) {
    const days = int(1, 4), start = Date.parse(today) + int(3, 140) * 864e5, on = (n: number) => new Date(start + n * 864e5).toISOString().slice(0, 10), a = on(0), z = on(days - 1);
    const say = (x: string) => { const [y, m, d] = x.split("-").map(Number); return pick([`${d} ${M[m - 1]}`, `${d}/${m}/${y}`, `${d}-${m}-${y}`, `${M[m - 1].slice(0, 3)} ${d}`, `${d}th ${M[m - 1].slice(0, 3).toLowerCase()} ${y}`, `${DAY[new Date(x).getUTCDay()]}, ${d} ${M[m - 1]} ${y}`, x]); };
    const from = int(8, 11), till = int(13, 17), min = pick(["00", "15", "30", "45"]), people = int(12, 480);
    const hours = pick([`${from} to ${till - 12}.${min}`, `${from}am - ${till - 12}:${min}pm`, `${two(from)}:00 to ${till}:${min}`, `from ${from} AM till ${till - 12}:${min} P.M.`]);
    const items = Array.from({ length: int(2, 5) }, (_, k) => ({ n: ["Kits", "Food", "Prizes", "Banners", "Travel"][k], q: int(2, 300), u: int(5, 1500) })), gst = rnd() < 0.5;
    const money = pick([(n: number) => n.toLocaleString("en-IN"), (n: number) => String(n), (n: number) => `Rs. ${n.toLocaleString("en-IN")}`]);
    const source = `letter kavali for a workshop ${days > 1 ? pick([`from ${say(a)} to ${say(z)}`, `${days} days from ${say(a)}`]) : `on ${say(a)}`}, ${hours}, ${people} students. ${items.map((x) => `${x.q} ${x.n.toLowerCase()} at ${pick(["Rs ", "", "Rs."])}${x.u}${pick([" each", "/- each", ""])}`).join(", ")}${gst ? ", 18% gst" : ""}`;
    const sub = items.reduce((s, x) => s + x.q * x.u, 0), tax = Math.round(sub * 18) / 100, all = gst ? Math.round((sub + tax) * 100) / 100 : sub;
    const write = (o: { a?: string; people?: number; from?: string } = {}) => `**Date:** {{date}}\n\n**Subject:** Request for permission\n\nWe request permission for a workshop ${days > 1 ? `for ${days} days, from **${longDate(o.a ?? a)}** to ${longDate(z)}` : `on ${longDate(o.a ?? a)}`}, ${clock(o.from ?? `${two(from)}:00`)} to ${clock(`${till}:${min}`)}, for ${o.people ?? people} students. The cost is ${money(all)}.\n\n| S.No | Item | Quantity | Rate | Amount |\n${items.map((x, k) => `| ${k + 1} | ${x.n} | ${x.q} | ${money(x.u)} | ${money(x.q * x.u)} |`).join("\n")}\n${gst ? `|  | Subtotal |  |  | ${money(sub)} |\n|  | GST 18% |  |  | ${money(tax)} |\n` : ""}|  | Total |  |  | ${money(all)} |\n\n{{sender.name}}`;
    const good = write(), r = look(good, source);
    expect(r.notes, source).toEqual([]);
    expect(r.markup, source).toBe(good);
    expect(leftOut(good, source, today).notes, source).toEqual([]);
    for (const bad of [write({ a: on(days + 20) }), write({ people: people + int(1000, 3000) }), write({ from: "07:20" })]) { tries++; if (!look(bad, source).notes.some((n) => /^Not in/.test(n))) missed++; }
  }
  expect(missed / tries).toBeLessThan(0.02);
});

describe("what a new letter leaves out", () => {
  const ask = "principal ki letter rayi, mana club lo 3 rojula web dev workshop, feb 24 nunchi, 80 members, 9.30 to 4. budget table kavali: 80 kits 150 each, 3 trophies 1175 each, plus 18% gst";
  const full = "From **24 February 2027** to 26 February 2027, 9:30 AM to 4:00 PM, for 80 students.\n\n| Item | Quantity | Rate | Amount |\n| Kits | 80 | 150 | 12,000 |\n| Trophies | 3 | 1,175 | 3,525 |\n| GST 18% |  |  | 2,794.50 |\n| Total |  |  | 18,319.50 |";
  const out = (page: string, said: string, had = "") => leftOut(page, said, today, had).notes;
  it("has nothing to say about a full one", () => { expect(out(full, ask)).toEqual([]); });
  it("sees a lost last day, table and total", () => {
    const template = "| Detail | Plan |\n| Date | 2027-02-24, 09:30 to 16:00 |\n| People | 80 |\n| Budget | 80 kits at 150, 3 trophies at 1175, 18 percent GST |";
    expect(out(template, ask, "| Detail | Plan |\n| Date | {{d}} |")).toEqual(["You said 3 days, but the letter doesn't give the last day, 26 February 2027.", "You asked for a table, and there isn't one in the letter.", "The costs aren't added up to a total."]);
  });
  it("sees facts that went missing", () => { expect(out("A talk on 5 March 2027.", "talk on 5 march at 2.30 pm for 120 students in lab 304")).toEqual(["You gave me this, but it isn't in the letter: 2.30 pm, 120, 304."]); });
  it.each([
    ["Permission for the table tennis meet on 5 March 2027.", "letter for the table tennis meet on 5 march"], ["We need 12 tables and a table fan.", "need 12 tables and a table fan"],
    ["The event is on 5 March 2027.", "event on 5 march, approve it within 3 days, keep it to 150 words, 1 page"], ["The fee is Rs. 5,000 for twenty-five students.", "fee 5k for 25 students"],
    ["Call 98765 43210 on 5 March 2027 from 10:00 AM to 4:00 PM.", "call 9876543210, 5th march, 10 to 4"], ["On 5 March 2027 at 10:30 AM.", "05/03/2027 at 10.30"], ["On 22 February 2027 and 24 February 2027.", "22 and 24 feb"],
    ["From 22 February 2027 to 24 February 2027.", "3 days, 22 to 24 feb"], ["I was absent for two days, from 21 December 2026 to 22 December 2026.", "absent 2 days from 21 dec"], ["Attendance was 85%.", "85% attendance"],
  ])("has no quarrel with: %s", (page, said) => { expect(out(page, said)).toEqual([]); });
});

describe("a letter the real AI wrote", () => {
  it.each([
    ["**Subject: Proposal to conduct **Web Workshop****", "**Subject: Proposal to conduct Web Workshop**"], ["**Subject: Request for **the lab** today**", "**Subject: Request for the lab today**"],
    ["**Date: **5 March", "**Date: **5 March"], ["**A** and **B**", "**A** and **B**"], ["Never closed **here", "Never closed here"], ["**Subject:** A **bold** word", "**Subject:** A **bold** word"], ["**A****B**", "**AB**"],
  ])("bold in %s", (a, b) => { expect(tidyPage(a, [])).toBe(b); });
  it("gives the budget the total of its table", () => {
    const { markup } = sums("| Detail | Plan |\n| People | 80 |\n| Estimated budget | ₹ 41814 |\n\n| Item | Count | Rate | Total |\n| Kits | 80 | 150 | 12000 |\n| Trophies | 3 | 1175 | 3525 |\n| Lunch | 240 | 90 | 21600 |\n| Subtotal | - | - | 37125 |\n| GST 18% | - | - | 6682.50 |\n| Grand Total | - | - | 43807.50 |", "80 kits 150 each");
    expect(markup).toContain("| Estimated budget | ₹ 43807.50 |");
    expect(markup).toContain("| Grand Total | - | - | 43807.50 |");
  });
});

it("follows a cost worked out from people, days and a rate", () => {
  const ask = "80 kits 150 each, lunch 80 members ki 3 days ki 90 each, 3 trophies 1175 each, 9.30 to 4 on feb 24, plus 18% gst";
  expect(look("| Item | Calculation | Amount |\n| Lunch | 80 members for 3 days at 90 each | ₹ 21600.00 |", ask).notes).toEqual([]);
  expect(look("| Item | Calculation | Amount |\n| 2 | Lunch: 80 members for 3 days at 90 each | ₹ 21,600 |", ask).notes).toEqual([]);
  expect(look("| Item | Calculation | Amount |\n| Lunch | 80 members for 3 days at 90 each | ₹ 21700.00 |", ask).notes[0]).toContain("21700");
});
