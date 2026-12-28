"use server";
import { z } from "zod";
import { cleanContent } from "@/engine/clean";
import { mergeLayout } from "@/engine/layout";
import { fieldKeys, parseMarkup, toMarkup } from "@/engine/markup";
import type { DocContent, TemplateField, Values } from "@/engine/types";
import { received, action, check, Problem } from "@/lib/action";
import { ask } from "@/lib/ai";
import type { Json } from "@/lib/database.types";
import { db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";
import { CATEGORIES } from "@/lib/words";

const describe = z.string().trim().min(8, "Say a little more about what you need.").max(4000, "Keep the description under 4,000 characters.");
const answers = z.object({ values: z.array(z.object({ key: z.string(), value: z.string() })), missing: z.array(z.string()) });
const wrap = (s: string) => `<writer>\n${s.replace(/<\/?writer>/gi, "")}\n</writer>`;

const questions = (fields: TemplateField[]) => fields.map((f) => `- ${f.key} (${f.type}${f.options?.length ? `; one of: ${f.options.join(" | ")}` : ""}${f.required ? "; required" : ""}): ${f.label}${f.hint ? `. Example: ${f.hint}` : ""}`).join("\n");
const FILL = `Fill in the blanks of a template from the writer's description. Return a value only for blanks the description really answers.
Dates are YYYY-MM-DD, times are HH:MM in 24 hours, numbers are digits only. Text blanks sit in the middle of a sentence, so give a phrase without a full stop.
Textarea blanks are full paragraphs in formal English: expand the writer's notes into clear sentences without adding facts. You may use "- item" lists and blank lines between paragraphs in them.
List every required blank you could not fill under "missing", using its label.`;

/** Keep only answers that fit the question they are for. */
function sound(got: z.output<typeof answers>, fields: TemplateField[]): Values {
  const out: Values = {};
  for (const { key, value } of got.values) {
    const f = fields.find((x) => x.key === key), v = value.replace(/\{\{[^}]*\}\}/g, "").trim();
    if (!f || !v) continue;
    if (f.type === "date" && Number.isNaN(Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : ""))) continue;
    if (f.type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) continue;
    if (f.type === "number" && !/^\d+(\.\d+)?$/.test(v)) continue;
    if (f.type === "select" && !f.options?.includes(v)) continue;
    out[key] = v.slice(0, 12000);
  }
  return out;
}
async function draft(id: string, me: string) {
  const { data } = await (await db()).from("documents").select("*").eq("id", id).eq("owner_id", me).in("status", ["draft", "rejected"]).maybeSingle();
  if (!data) throw new Problem("You can only do that in your own drafts.");
  return data;
}

const fill = action(z.object({ id: z.uuid(), description: describe }), async (p, me) => {
  const d = await draft(p.id, me.id);
  const fields = d.fields as unknown as TemplateField[];
  if (!fields.length) throw new Problem("This template has no blanks to fill. Use Write it for me instead.");
  const got = await ask("answers", answers, FILL, `Today is ${today()}. Document: ${d.title} (${CATEGORIES[d.category]}).\nBlanks:\n${questions(fields)}\n\n${wrap(p.description)}`);
  return { values: sound(got, fields), missing: got.missing.slice(0, 12) };
});
export async function fillBlanks(i: Parameters<typeof fill>[0]) { return fill(i); }

const poster = action(z.instanceof(FormData), async (form, me) => {
  const id = z.uuid().parse(form.get("id"));
  const file = form.get("poster");
  if (!(file instanceof File) || !file.size) throw new Problem("Choose an event poster image first.");
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Problem("Use a PNG, JPEG or WebP image for the poster.");
  if (file.size > 4_500_000) throw new Problem("The poster image is too large.");
  const notes = String(form.get("notes") ?? "").trim().slice(0, 4000);
  const d = await draft(id, me.id);
  const fields = d.fields as unknown as TemplateField[];
  if (!fields.length) throw new Problem("This template has no blanks to fill.");
  const dataUrl = `data:${file.type};base64,${Buffer.from(await file.arrayBuffer()).toString("base64")}`;
  const got = await ask(
    "answers",
    answers,
    `${FILL}\nRead all event details carefully from the attached event poster image (title, date, time, venue, speaker, qualifications, organiser, theme) together with any extra notes from the writer.`,
    `Today is ${today()}. Document: ${d.title} (${CATEGORIES[d.category]}).\nBlanks:\n${questions(fields)}${notes ? `\n\nExtra notes:\n${wrap(notes)}` : ""}`,
    dataUrl,
  );
  return { values: sound(got, fields), missing: got.missing.slice(0, 12) };
});
export async function fillFromPoster(f: FormData) { return poster(f); }

const markupHelp = `Write in this plain markup: a blank line between paragraphs; one line break for a new line in an address; **bold**; "## Heading"; "- item" lists; "1. item" lists; "| a | b |" tables; "[signatures:left]" for the signature space.`;
const write = action(z.object({ id: z.uuid(), description: describe, content: z.unknown() }), async (p, me) => {
  const d = await draft(p.id, me.id);
  const fields = d.fields as unknown as TemplateField[];
  const now = received(p.content);
  const got = await ask("letter", z.object({ letter: z.string(), missing: z.array(z.string()) }),
    `Rewrite the whole document to do what the writer describes. ${markupHelp}\nKeep the opening block (date, recipient), the "Subject:" line, the closing and the signature exactly where they belong, with their {{blanks}}. Change only the words in between, and the subject.`,
    `Today is ${today()}. Document: ${CATEGORIES[d.category]}.\nBlanks you may use: ${[...new Set([...fieldKeys(now), ...fields.map((f) => f.key)])].map((k) => `{{${k}}}`).join(" ")}\n\nThe document now:\n${toMarkup(now)}\n\nWhat the writer wants:\n${wrap(p.description)}`);
  const content = keepPhotos(parseMarkup(got.letter, fields, true), now);
  return { content, missing: got.missing.slice(0, 12) };
});
const keepPhotos = (next: DocContent, old: DocContent): DocContent => ({ type: "doc", content: [...next.content, ...old.content.filter((n) => n.type === "photo")] });
export async function writeLetter(i: Parameters<typeof write>[0]) { return write(i); }

const HOW = {
  grammar: "Correct the grammar, spelling and punctuation. Change nothing that is already right.",
  formal: "Make the tone formal and courteous, as a letter to a college principal should be.",
  shorter: "Say the same in about half the words. Keep every fact.",
  clearer: "Rewrite it so that it is clearer and flows better. Keep every fact.",
} as const;
const edit = action(z.object({ text: z.string().trim().min(2, "Select some text first.").max(8000, "Select a shorter passage."), how: z.enum(["grammar", "formal", "shorter", "clearer", "ask"]), wish: z.string().trim().max(500).optional() }), async (p) => {
  if (p.how === "ask" && !p.wish) throw new Problem("Say what you'd like changed.");
  const got = await ask("passage", z.object({ text: z.string() }), `Edit a passage from a letter. ${p.how === "ask" ? "Do what the writer's request says, within the rules above." : HOW[p.how]} Keep **bold**, lists and {{blanks}} as they are. Return only the edited passage.`,
    `${p.how === "ask" ? `Request:\n${wrap(p.wish!)}\n\n` : ""}Passage:\n${wrap(p.text)}`);
  return got.text.trim();
});
export async function editText(i: Parameters<typeof edit>[0]) { return edit(i); }

const subject = action(z.object({ id: z.uuid(), content: z.unknown() }), async (p, me) => {
  await draft(p.id, me.id);
  const got = await ask("subjects", z.object({ subjects: z.array(z.string()) }), `Suggest three subject lines for this letter, each under 14 words, without the word "Subject". Use {{blanks}} where a fact belongs.`, wrap(toMarkup(cleanContent(p.content)).slice(0, 8000)));
  return got.subjects.map((s) => s.replace(/^subject:\s*/i, "").trim()).filter(Boolean).slice(0, 3);
});
export async function suggestSubjects(i: Parameters<typeof subject>[0]) { return subject(i); }

const begin = action(z.object({ description: describe }), async (p, me) => {
  const supabase = await db();
  const { data: templates } = await supabase.from("templates").select("*").eq("archived", false).contains("allowed_roles", [me.role]);
  if (!templates?.length) throw new Problem("There are no templates your role can use yet.");
  const pick = await ask("choice", z.object({ template: z.string(), title: z.string() }), `Choose the template that fits what the writer needs, by its number. Give the document a short file name of at most 8 words, using only facts from the description.`,
    `${templates.map((t, i) => `${i + 1}. ${t.name}: ${t.description}`).join("\n")}\n\n${wrap(p.description)}`);
  const t = templates[Number.parseInt(pick.template, 10) - 1];
  if (!t) throw new Problem("Nothing in the library matches that. Pick a template yourself, then ask for help inside it.");
  const fields = t.fields as unknown as TemplateField[];
  const got = fields.length ? await ask("answers", answers, FILL, `Today is ${today()}. Document: ${t.name}.\nBlanks:\n${questions(fields)}\n\n${wrap(p.description)}`) : { values: [], missing: [] };
  const { data: heads } = await supabase.from("letterheads").select("id, layout").or(t.letterhead_id ? `id.eq.${t.letterhead_id}` : "is_default.eq.true");
  const { data, error } = await supabase.from("documents").insert({
    template_id: t.id, title: pick.title.trim().slice(0, 200) || t.name, content: t.content, plain_text: "", field_values: sound(got, fields), layout: mergeLayout(heads?.[0]?.layout, t.layout) as unknown as Json,
    letterhead_id: heads?.[0]?.id ?? null, doc_date: today(), department_id: t.department_id ?? me.department_id, club_id: t.club_id ?? (["club_head", "student"].includes(me.role) ? me.club_id : null),
  } as never).select("id").single();
  check(error, "The document couldn't be started. Try again.");
  return data!.id;
});
export async function startFromDescription(i: Parameters<typeof begin>[0]) { return begin(i); }
