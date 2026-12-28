"use server";
import { z } from "zod";
import { cleanContent } from "@/engine/clean";
import { mergeLayout } from "@/engine/layout";
import { fieldKeys, toMarkup } from "@/engine/markup";
import type { TemplateField, Values } from "@/engine/types";
import { BUILT_IN, resolveField } from "@/engine/fields";
import { received, action, check, Problem } from "@/lib/action";
import { ask } from "@/lib/ai";
import type { Json } from "@/lib/database.types";
import { getDocument, toData } from "@/lib/documents";
import { numbered, PAPERS, plainDates, shown, withTables, woven, type Paper } from "@/lib/papers";
import { picked, titled } from "@/lib/pick";
import { checkPage, leftOut, worthAsking } from "@/lib/facts";
import { learn, LESSON, lesson, open, writer } from "@/lib/remember";
import { db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";
import { CATEGORIES } from "@/lib/words";

const answers = z.object({ values: z.array(z.object({ key: z.string(), value: z.string() })), missing: z.array(z.string()) });
const lessons = answers.extend(lesson);
const wrap = (s: string) => `<writer>\n${s.replace(/<\/?writer>/gi, "")}\n</writer>`;

/** Models are poor at working out weekdays, so the last week and the next two are spelled out. */
const calendar = () => {
  const t = Date.parse(today()), on = (n: number) => { const d = new Date(t + n * 864e5); return `${d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })} ${d.toISOString().slice(0, 10)}`; };
  return `Today is ${on(0)}. The week before it: ${Array.from({ length: 7 }, (_, i) => on(i - 7)).join(", ")}. The days after it: ${Array.from({ length: 14 }, (_, i) => on(i + 1)).join(", ")}.`;
};
const questions = (fields: TemplateField[]) => fields.map((f) => `- ${f.key} (${f.type}${f.options?.length ? `; one of: ${f.options.join(" | ")}` : ""}${f.required ? "; required" : ""}): ${f.label}${f.hint ? `. Example: ${f.hint}` : ""}`).join("\n");
const FILL = `Fill in the blanks of a template from the writer's description. Return a value only for blanks the description really answers.
Dates are YYYY-MM-DD, times are HH:MM in 24 hours, numbers are digits only. Text blanks sit in the middle of a sentence, so give a phrase without a full stop. Write the name of an event as a title, such as "Web Workshop".
Textarea blanks are full paragraphs in formal English: expand the writer's notes into clear sentences without adding facts. You may use "- item" lists and blank lines between paragraphs in them.
Work out days such as "yesterday", "last Friday", "tomorrow" or "next Friday" from the lists of days: the nearest one before today for the past, the nearest one after today for the future. When something happens on one day and the blanks ask for a first and a last day, use that day for both.
Say only what the writer told you. Never add that equipment, rooms, funds, food, staff or any other help is needed, or what people will learn or gain, unless the writer said so. One short sentence is better than padding.
List every required blank you could not fill under "missing", using its label.`;

/** Keep only answers that fit the question they are for. */
function sound(got: z.output<typeof answers>, fields: TemplateField[], tell: (s: string) => string): Values {
  const out: Values = {};
  for (const { key, value } of got.values) {
    const f = fields.find((x) => x.key === key), v = tell(value).replace(/\{\{[^}]*\}\}/g, "").trim();
    if (!f || !v) continue;
    if (f.type === "date" && Number.isNaN(Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""))) continue;
    if (f.type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) continue;
    if (f.type === "number" && !/^\d+(\.\d+)?$/.test(v)) continue;
    if (f.type === "select" && !f.options?.includes(v)) continue;
    out[key] = (/^(event|event_name)$/.test(key) ? titled(v) : v).slice(0, 12000);
  }
  return out;
}
async function draft(id: string, me: string) {
  const { data } = await (await db()).from("documents").select("*").eq("id", id).eq("owner_id", me).in("status", ["draft", "rejected"]).maybeSingle();
  if (!data) throw new Problem("You can only do that in your own drafts.");
  return data;
}

/** What the browser sends: the request as JSON, with pictures beside it. */
const papers = z.array(z.object({ name: z.string().max(200), text: z.string().max(PAPERS.words + 200) })).max(PAPERS.files).default([]);
const said = z.string().trim().max(4000, "Keep it under 4,000 characters.");
async function sent<S extends z.ZodType>(form: FormData, schema: S): Promise<{ p: z.output<S>; images: string[] }> {
  const read = schema.safeParse(JSON.parse(String(form.get("ask") ?? "null")));
  if (!read.success) throw new Problem(read.error.issues[0]?.message ?? "Check what you entered.");
  const files = form.getAll("picture").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > PAPERS.pictures) throw new Problem(`Letterly can look at ${PAPERS.pictures} pictures or scanned pages at a time. Take some off and try again.`);
  if (files.some((f) => !/^image\/(png|jpeg|webp)$/.test(f.type))) throw new Problem("Use PNG, JPEG or WebP pictures.");
  if (files.reduce((n, f) => n + f.size, 0) > 4_500_000) throw new Problem("Those pictures are too large together. Take some off and try again.");
  return { p: read.data, images: await Promise.all(files.map(async (f) => `data:${f.type};base64,${Buffer.from(await f.arrayBuffer()).toString("base64")}`)) };
}
/** The words of the files, cut to what one request can carry. */
function reading(list: Paper[], most = PAPERS.words) {
  let room = most;
  return numbered(list.map((f) => { const text = f.text.replace(/<\/?(?:files|writer|about)>/gi, "").slice(0, Math.max(0, room)); room -= text.length; return { name: f.name, text }; }).filter((f) => f.text.trim()));
}
const enclosed = (text: string, images: string[], hide: (s: string) => string) => `${text ? `\n\n<files>\n${hide(text)}\n</files>` : ""}${images.length ? `\n\n${images.length === 1 ? "One picture is" : `${images.length} pictures are`} attached, from the writer's files. Read ${images.length === 1 ? "it" : "them"} carefully, tables and handwriting included.` : ""}`;

const fillAsk = z.object({ id: z.uuid(), description: said, papers });
const fill = action(z.instanceof(FormData), async (form, me) => {
  const { p, images } = await sent(form, fillAsk), d = await draft(p.id, me.id), files = reading(p.papers);
  if (p.description.length < 8 && !files.text && !images.length) throw new Problem("Say a little more about what you need, or add a file.");
  const fields = d.fields as unknown as TemplateField[];
  if (!fields.length) throw new Problem("This template has no blanks to fill. Ask for the whole letter under AI help instead.");
  const w = await writer(me, p.description, d.id, files.text);
  const got = await ask("answers", lessons, `${FILL}\n${LESSON}`, `${calendar()} Document: ${w.hide(d.title)} (${CATEGORIES[d.category]}).\nBlanks:\n${questions(fields)}\n\n${w.about}\n\n${wrap(w.hide(p.description) || "Fill in what the files answer.")}${enclosed(files.text, images, w.hide)}`, { images });
  const values = sound(got, fields, w.tell), said = `${p.description}\n${files.text}`;
  return { values, missing: worthAsking(got.missing.map(w.tell)), check: checkPage(Object.values(values).join("\n\n"), { source: [said, w.tell(w.about), d.title].join("\n"), said, today: today(), keys: [], pictures: images.length > 0 }).notes, learned: await learn(me, got, p.description, w.tell) };
});
export async function fillBlanks(f: FormData) { return fill(f); }

const markupHelp = `Write pages in this plain markup, with an empty line between any two parts:
"## Heading"; **bold**; _italic_; "- item" lists; "1. item" lists; one line break for a new line in an address; "^ " before a centred line and "> " before one on the right; "---" for a rule; "[space]" for an empty line; "[page]" for a new page; "[signatures:left]" for the signature space.
Tables are "| a | b |" lines, the first being the headings, with nothing else in between. Use one whenever there are three or more things with the same details, such as a schedule, a budget or a list of students. Work out totals carefully.
Tables read from files are numbered. To put one on the page whole, write only "[table:1]" on its own line, or "[table:1:2,4]" for its second and fourth columns. Always do that for one whose rows aren't all shown. Write a table out yourself only to change, sort or shorten it.
"[photo:1]" is a photograph already on the page. Keep each one, on its own line, where it belongs.`;
const WHOLE = `You may change anything on the page: the subject, the structure, the order, the length, every paragraph. Do all of what the writer asks for, on the whole page, and write in full: never "as above", never a placeholder.
Keep what a formal letter needs unless they ask otherwise: the date, who it is addressed to, "Subject:", the greeting, the closing and the signature, with their {{blanks}}. Copy every part you don't need to change exactly as it is.
Where a blank on the page holds what is needed, keep it and give its answer under "values". Take a blank off the page when the new words say it already or no longer need it, and write facts that fit no blank as plain words. Answers follow these rules: dates are YYYY-MM-DD, times HH:MM in 24 hours, numbers digits only, and a short text blank is a phrase inside a sentence. In the page itself write dates and times out, such as "05 August 2026" and "2:30 PM".
When one part of the request needs a fact nobody gave, still do every other part in full, and ask for that fact under "missing".
Take every fact from the writer, the files, the page or <about>. Say only what they say: no needs, numbers, aims or results that nobody mentioned.`;
const BLANKS = `Letterly fills these in by itself, and they always hold the right words, so never ask about them, call them empty, or write other words in their place: ${Object.entries(BUILT_IN).map(([k, l]) => `{{${k}}} ${l.toLowerCase()}`).join(", ")}. There are no other blanks than these and the ones listed under "blanks".
A new letter opens with "**Date:** {{date}}", then "**To**" with "**{{recipient.designation}}**", {{institution.name}}, {{institution.address}} and {{institution.city}} on lines of their own, then "**Subject:** ..." and the greeting. It closes with "Thanking you.", "Yours faithfully," and {{sender.name}} with the details of the writer that the page had.`;
const page = z.object({ letter: z.string(), values: z.array(z.object({ key: z.string(), value: z.string() })), missing: z.array(z.string()), ...lesson });

type Wrote = { letter: string };
/** Has the page checked against everything it was made from. When facts can't be traced, the AI gets one more try, and the better page is kept. */
async function sure<T extends Wrote>(write: (faults?: { letter: string; faults: string[] }) => Promise<T>, read: (got: T) => ReturnType<typeof checkPage> | null): Promise<{ got: T; checked: ReturnType<typeof checkPage> | null }> {
  const start = Date.now(), got = await write(), checked = read(got);
  if (!checked?.faults.length || Date.now() - start > 45_000) return { got, checked };
  try {
    const next = await write({ letter: got.letter, faults: checked.faults }), better = read(next);
    if (better && better.wrong < checked.wrong) return { got: next, checked: better };
  } catch (e) { console.warn("ai: second try", e instanceof Error ? e.message : e); }
  return { got, checked };
}
const redo = (f?: { letter: string; faults: string[] }) => (f ? `\n\nYou already wrote this page:\n<page>\n${f.letter}\n</page>\nThese are wrong with it:\n${f.faults.map((x) => `- ${x}`).join("\n")}\nAnswer again in full, with only those put right.` : "");

const turn = z.object({ mine: z.boolean(), text: z.string().max(4000) });
const talkAsk = z.object({ id: z.uuid(), wish: said, content: z.unknown(), values: z.record(z.string(), z.string().max(20000)), before: z.array(turn).max(12).default([]), papers });
/** One turn of a conversation about the open document. It answers, and changes the page or its blanks when asked to. */
const talk = action(z.instanceof(FormData), async (form, me) => {
  const { p, images } = await sent(form, talkAsk), d = await draft(p.id, me.id), files = reading(p.papers);
  if (!p.wish && !files.text && !images.length) throw new Problem("Say what you'd like, or add a file.");
  const fields = d.fields as unknown as TemplateField[], was = received(p.content), now = shown(was).slice(0, 40_000);
  const wish = p.wish || "Read what I attached and use it to write this document in full.", held = known(fields, p.values), earlier = p.before.map((t) => `${t.mine ? "Writer" : "You"}: ${t.text}`).join("\n");
  const w = await writer(me, [wish, ...p.before.filter((t) => t.mine).map((t) => t.text)].join("\n"), d.id, `${files.text}\n\n${now}\n\n${Object.values(p.values).join("\n\n")}\n\n${earlier}`);
  const told = [wish, ...p.before.filter((t) => t.mine).map((t) => t.text), files.text].join("\n"), source = [told, earlier, was ? toMarkup(was) : "", Object.values(p.values).join("\n"), w.tell(w.about), d.title].join("\n");
  const { got, checked } = await sure((bad) => ask("page", page.extend({ reply: z.string(), to: z.string() }),
    `Help the writer with the document they have open, the way a capable colleague would.
"letter" is the whole new page, whenever the writer wants anything on it written, added, removed, changed or put in a table. When they only ask a question, or only give an answer that belongs in a blank, leave "letter" empty.
"reply" is one to three plain sentences to the writer: what you did, or the answer to their question, and anything in the files that looked wrong or couldn't be read. Never say you did something that isn't in "letter" or "values". No markup.
"to" is the post the document is addressed to, such as "The Head of the Department", only when the writer wants it addressed to someone else than now; otherwise empty. Never a person's name. The page keeps {{recipient.designation}} either way.
"missing" lists only facts the document can't do without, as short questions.
${WHOLE}\n${BLANKS}\n${markupHelp}\n${LESSON}`,
    `${calendar()} Document: ${w.hide(d.title)} (${CATEGORIES[d.category]}).\nIts blanks:\n${questions(fields) || "None of its own"}\nBlanks letterly fills in: ${[...new Set([...fieldKeys(was).filter((k) => !fields.some((f) => f.key === k)), "sender.name", "sender.department"])].map((k) => `{{${k}}}`).join(" ")}\nWhat its blanks hold now:\n${w.hide(held) || "Nothing yet"}\n\nThe page now:\n<page>\n${w.hide(now)}\n</page>\n\n${w.about}${earlier ? `\n\nThe conversation so far:\n${wrap(w.hide(earlier))}` : ""}${enclosed(files.text, images, w.hide)}\n\nWhat the writer wants now:\n${wrap(w.hide(wish))}${redo(bad && { ...bad, faults: bad.faults.map(w.hide) })}`, { images, long: true, again: !!bad }),
    (g) => (g.letter.trim() ? checkPage(withTables(plainDates(w.page(g.letter)), files.tables), { source, said: told, today: today(), keys: fields.map((f) => f.key), had: now, pictures: images.length > 0 }) : null));
  const values = sound(got, fields, w.tell), more = checkPage(Object.values(values).join("\n\n"), { source, said: told, today: today(), keys: [], pictures: images.length > 0 }).notes;
  const next = checked ? woven(checked.markup, was, fields) : null, to = w.tell(got.to).trim();
  return {
    reply: w.tell(got.reply).replace(/\*\*/g, "").trim(), content: next && toMarkup(next) !== toMarkup(was) ? next : null, values, to: /\{\{|\d/.test(to) ? "" : to.slice(0, 160),
    missing: worthAsking(got.missing.map(w.tell)), check: checked || Object.keys(values).length ? [...new Set([...(checked?.notes ?? []), ...more])] : [], learned: await learn(me, got, p.wish, w.tell),
  };
});
export async function talkOver(f: FormData) { return talk(f); }

const known = (fields: TemplateField[], v: Values, skip?: string) => fields.filter((f) => f.key !== skip && open(f) && v[f.key]?.trim()).map((f) => `- ${f.label}: ${v[f.key].trim().slice(0, 1500)}`).join("\n");
const given = z.record(z.string(), z.string().max(20000));

const answer = action(z.object({ id: z.uuid(), key: z.string().max(80), values: given }), async (p, me) => {
  const d = await draft(p.id, me.id), fields = d.fields as unknown as TemplateField[], f = fields.find((x) => x.key === p.key);
  if (f?.type !== "textarea") throw new Problem("That can't be written for you.");
  const notes = p.values[p.key]?.trim(), facts = known(fields, p.values, p.key);
  if (!notes && !facts) throw new Problem("Answer a few of the short questions first, or write a line or two of notes here, so there's something to go on.");
  const w = await writer(me, `${d.title} ${notes ?? ""}`, d.id);
  const got = await ask("answer", z.object({ text: z.string() }), `Write the answer to one question in a college document. ${notes ? "Turn the writer's notes into clear, complete sentences, and keep every fact in them." : "Base it only on the other answers, and keep it short where they say little."} Never add needs, numbers, aims or results that nobody mentioned. At most 140 words, unless the question asks for a list, in which case use "- item" lines. No heading and no {{blanks}}.`,
    `${w.about}\n\nDocument: ${w.hide(d.title)} (${CATEGORIES[d.category]}).\nQuestion: ${f.label}${f.hint ? `. Example: ${f.hint}` : ""}\nOther answers:\n${w.hide(facts) || "None yet"}${notes ? `\n\nNotes:\n${wrap(w.hide(notes))}` : ""}`);
  return w.tell(got.text).replace(/\{\{[^}]*\}\}/g, "").trim();
});
export async function writeAnswer(i: Parameters<typeof answer>[0]) { return answer(i); }

export type Note = { where: string; quote: string; problem: string; fix: string };
const look = action(z.object({ id: z.uuid(), content: z.unknown(), values: given }), async (p, me) => {
  const d = await draft(p.id, me.id), fields = d.fields as unknown as TemplateField[], page = toMarkup(cleanContent(p.content)).slice(0, 14000);
  const own = fields.filter((f) => (f.type === "text" || f.type === "textarea") && open(f) && p.values[f.key]?.trim());
  const w = await writer(me);
  const got = await ask("check", z.object({ verdict: z.string(), notes: z.array(z.object({ where: z.string(), quote: z.string(), problem: z.string(), fix: z.string() })) }),
    `Proofread a document before it is sent. List only real problems, the most serious first, at most 8: wrong grammar or spelling, a tone unfit for the reader, dates or facts that disagree with each other, something the reader would need and can't find. If it is good, return no notes.
For each: "where" is "page" for the document itself or the key of the answer it is in; "quote" is the shortest exact copy of the words at fault, or empty if something is missing; "problem" is one plain sentence; "fix" is the exact words to put in place of the quote, or empty if only the writer can know them. Never put a {{blank}} in a quote. An unfilled {{blank}} on the page is not a problem.
"verdict" is one short sentence on whether it is ready.`,
    `${calendar()} Document: ${CATEGORIES[d.category]}.\n\nPage:\n${wrap(w.hide(page))}\n\nAnswers that go in its blanks:\n${own.map((f) => `[${f.key}] ${f.label}:\n${wrap(w.hide(p.values[f.key].slice(0, 6000)))}`).join("\n") || "None"}`);
  const bare = page.replace(/\*\*/g, "");
  const notes: Note[] = got.notes.slice(0, 8).map((n) => ({ where: n.where, quote: w.tell(n.quote), problem: w.tell(n.problem), fix: w.tell(n.fix) })).flatMap((n) => {
    const at = own.find((f) => f.key === n.where), quote = n.quote.replace(/\*\*/g, "").trim(), there = quote && (at ? p.values[at.key].includes(quote) : bare.includes(quote));
    if (!n.problem.trim() || quote === n.fix.trim() && quote) return [];
    return [{ where: at?.key ?? "page", quote: there ? quote : "", problem: n.problem.trim(), fix: there && !/\{\{/.test(n.fix) ? n.fix.replace(/\*\*/g, "").trim() : "" }];
  });
  return { verdict: got.verdict.trim(), notes };
});
export async function checkLetter(i: Parameters<typeof look>[0]) { return look(i); }

const gist = action(z.object({ id: z.uuid() }), async (p) => {
  const found = await getDocument(p.id); // Only what this person may read.
  if (!found) throw new Problem("That document can't be found.");
  const d = toData(found.row, found.files);
  const got = await ask("summary", z.object({ summary: z.string(), look_at: z.array(z.string()) }), `Help a busy head of department decide on this document. "summary" is at most 3 short sentences: what is asked for, when, where and for whom. "look_at" lists up to 4 things worth checking before approving, such as a clash of dates or something left out, or nothing. Don't recommend approving or refusing it.`,
    `${calendar()} Document: ${CATEGORIES[found.row.category]}.\n\nPage:\n${wrap(toMarkup(d.content).slice(0, 14000))}\n\nWhat its blanks hold:\n${known(d.fields, d.values) || "Nothing that can be shared"}`);
  // Names the service never saw are put back here.
  const told = (s: string) => s.replace(/\{\{([^}]+)\}\}/g, (_, k: string) => { const r = resolveField(k.trim(), d); return r.text || r.label.toLowerCase(); }).trim();
  return { summary: told(got.summary), look: got.look_at.map(told).filter(Boolean).slice(0, 4) };
});
export async function sumUp(i: Parameters<typeof gist>[0]) { return gist(i); }

const HOW = {
  grammar: "Correct the grammar, spelling and punctuation. Change nothing that is already right.",
  formal: "Make the tone formal and courteous, as a letter to a college principal should be.",
  shorter: "Say the same in about half the words. Keep every fact.",
  clearer: "Rewrite it so that it is clearer and flows better. Keep every fact.",
} as const;
const edit = action(z.object({ text: z.string().trim().min(2, "Select some text first.").max(8000, "Select a shorter passage."), how: z.enum(["grammar", "formal", "shorter", "clearer", "ask"]), wish: z.string().trim().max(500).optional() }), async (p, me) => {
  if (p.how === "ask" && !p.wish) throw new Problem("Say what you'd like changed.");
  const w = await writer(me);
  const got = await ask("passage", z.object({ text: z.string() }), `Edit a passage from a letter. ${p.how === "ask" ? "Do what the writer's request says, within the rules above." : HOW[p.how]} Keep **bold**, lists and {{blanks}} as they are. Return only the edited passage.`,
    `${w.about}\n\n${p.how === "ask" ? `Request:\n${wrap(w.hide(p.wish!))}\n\n` : ""}Passage:\n${wrap(w.hide(p.text))}`);
  return w.page(got.text).trim();
});
export async function editText(i: Parameters<typeof edit>[0]) { return edit(i); }

const subject = action(z.object({ id: z.uuid(), content: z.unknown() }), async (p, me) => {
  await draft(p.id, me.id);
  const w = await writer(me);
  const got = await ask("subjects", z.object({ subjects: z.array(z.string()) }), `Suggest three subject lines for this letter, each under 14 words, without the word "Subject". Use {{blanks}} where a fact belongs.`, wrap(w.hide(toMarkup(cleanContent(p.content)).slice(0, 8000))));
  return got.subjects.map((s) => w.page(s).replace(/^subject:\s*/i, "").trim()).filter(Boolean).slice(0, 3);
});
export async function suggestSubjects(i: Parameters<typeof subject>[0]) { return subject(i); }

const beginAsk = z.object({ description: said, papers });
const begin = action(z.instanceof(FormData), async (form, me) => {
  const { p, images } = await sent(form, beginAsk), files = reading(p.papers), brought = !!files.text || images.length > 0;
  if (p.description.length < 8 && !brought) throw new Problem("Say a little more about what you need, or add a file.");
  const wish = p.description || "Write the document that these files call for.";
  const supabase = await db();
  const [w, { data: templates }, { data: clubs }] = await Promise.all([writer(me, wish, undefined, files.text), supabase.from("templates").select("*").eq("archived", false).contains("allowed_roles", [me.role]), supabase.from("clubs").select("id, name").order("created_at")]);
  if (!templates?.length) throw new Problem("There are no templates your role can use yet.");
  const pick = await ask("choice", z.object({ template: z.string(), title: z.string(), club: z.string(), to: z.string() }), `Choose the template that fits what the writer needs, by its number. Asking to hold an event for people, such as a workshop, talk, contest or fest, needs the event permission letter when there is one; a general permission letter is for using a room, staying late and the like. Answer with the digits alone, such as "3". Give the document a short file name of at most 8 words, using only facts from the description. "club" is the club the writer says it is from, or their own club when they say "our club", copied from the list of clubs, or empty. "to" is the post it is addressed to, such as "The Principal", only if the writer says so, or empty; never a person's name.`,
    `${templates.map((t, i) => `${i + 1}. ${t.name}: ${t.description}`).join("\n")}\n\nClubs:\n${clubs?.map((c) => `- ${c.name}`).join("\n") || "None"}\n\n${w.about}\n\n${wrap(w.hide(wish))}${enclosed(files.text.slice(0, 8000), images, w.hide)}`, { images });
  const t = picked(templates, pick.template);
  if (!t) console.error("ai: no template matches", JSON.stringify(pick.template.slice(0, 80)));
  if (!t) throw new Problem("Nothing in the library matches that. Pick a template yourself, then ask for help inside it.");
  const fields = t.fields as unknown as TemplateField[];
  const was = cleanContent(t.content);
  const told = `${wish}\n${files.text}`, source = [told, toMarkup(was), w.tell(w.about)].join("\n");
  const { got, checked } = await sure((bad) => ask("page", page, `${FILL}
"letter" is the whole page, and only needed when filling in the blanks isn't enough: when the writer asks for a table, a list, a section or wording that the template has no place for, or brought files with more in them than the blanks can hold. Otherwise leave it empty, and the template's own page is used.
When you do write it: ${WHOLE}\n${BLANKS}\n${markupHelp}\n${LESSON}`, `${calendar()} Document: ${t.name}.\nBlanks:\n${questions(fields) || "None"}\n\nThe template's page:\n<page>\n${shown(was)}\n</page>\n\n${w.about}\n\n${wrap(w.hide(wish))}${enclosed(files.text, images, w.hide)}${redo(bad && { ...bad, faults: bad.faults.map(w.hide) })}`, { images, long: true, again: !!bad }),
    (g) => {
      const own = g.letter.trim() ? checkPage(withTables(plainDates(w.page(g.letter)), files.tables), { source, said: told, today: today(), keys: fields.map((f) => f.key), had: shown(was), pictures: images.length > 0 }) : { markup: "", notes: [], faults: [], wrong: 0 };
      const held = sound(g, fields, w.tell), out = leftOut((own.markup || shown(was)).replace(/\{\{([\w.]+)\}\}/g, (x, k: string) => held[k] ?? x), wish, today(), shown(was));
      return { ...own, notes: [...own.notes, ...out.notes], faults: [...own.faults, ...out.faults], wrong: own.wrong + out.faults.length };
    });
  const content = checked?.markup ? woven(checked.markup, was, fields) : t.content, values = sound(got, fields, w.tell);
  // Facts can sit in the blanks as well as on the page. An answer the page has no blank for isn't printed.
  const asked = checked?.markup || shown(was), printed = Object.entries(values).flatMap(([k, v]) => (asked.includes(`{{${k}}}`) ? [v] : []));
  const doubts = [...new Set([...(checked?.notes ?? []), ...checkPage(printed.join("\n\n"), { source, said: told, today: today(), keys: [], pictures: images.length > 0 }).notes])];
  // Before the letter is made, so it already carries what was just learned.
  const learned = await learn(me, got, p.description, w.tell);
  const { data: heads } = await supabase.from("letterheads").select("id, layout").or(t.letterhead_id ? `id.eq.${t.letterhead_id}` : "is_default.eq.true");
  const { data, error } = await supabase.from("documents").insert({
    template_id: t.id, title: w.tell(pick.title).trim().slice(0, 200) || t.name, content, plain_text: "", field_values: values, layout: mergeLayout(heads?.[0]?.layout, t.layout) as unknown as Json,
    letterhead_id: heads?.[0]?.id ?? null, doc_date: today(), department_id: t.department_id ?? me.department_id, club_id: t.club_id ?? (pick.club.trim() ? clubs?.find((c) => c.name.toLowerCase() === pick.club.trim().toLowerCase())?.id : null) ?? me.club_id, recipient_to: w.tell(pick.to).trim().slice(0, 160),
  } as never).select("id").single();
  check(error, "The document couldn't be started. Try again.");
  return { id: data!.id, learned, check: doubts, missing: worthAsking(got.missing.map((m) => fields.find((f) => f.key === m.trim())?.label ?? w.tell(m))) };
});
export async function startFromDescription(f: FormData) { return begin(f); }
