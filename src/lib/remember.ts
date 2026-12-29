import "server-only";
import { listed } from "./papers";
import { z } from "zod";
import type { TemplateField, Values } from "@/engine/types";
import { getCollege } from "./library";
import { grounded, hide, introduce, people, related, tell, typed, vault, type Place } from "./personal";
import type { Profile } from "./session";
import { db } from "./supabase/server";
import { CATEGORIES } from "./words";

export const getMemories = async () => (await (await db()).from("memories").select("id, fact, names, created_at").order("created_at", { ascending: false }).limit(500)).data ?? [];

/** Answers that say who somebody is, or how to reach them, never leave letterly. */
const PRIVATE = /name|roll|phone|mobile|contact|e-?mail|address|coordinator|student|member|organi[sz]er|speaker|guest|prepared|register|\bid\b/i;
export const open = (f: TemplateField) => /^(event|event_name)$/.test(f.key) || !PRIVATE.test(`${f.key} ${f.label}`);

/** Everything letterly knows that helps this person write: their details, what it has learned, and their earlier letters. */
export async function writer(me: Profile, said = "", skip?: string, /** Whatever else goes along, such as the page and what was read from files. */ rest = "") {
  const c = await getCollege();
  const at: Place = { department: c.departments.find((d) => d.id === me.department_id)?.name, club: c.clubs.find((x) => x.id === me.club_id)?.name };
  const [memories, { data: docs }] = await Promise.all([getMemories(), said ? (await db()).from("documents").select("id, title, category, doc_date, fields, field_values").eq("owner_id", me.id).order("updated_at", { ascending: false }).limit(200) : { data: null }]);
  // All of it is kept. If it ever outgrows one request, the newest go first.
  let room = 9000;
  const facts = memories.map((m) => m.fact).filter((f) => (room -= f.length) > 0).reverse();
  const letters = (docs ?? []).filter((d) => d.id !== skip).map((d) => {
    const v = (d.field_values ?? {}) as Values, told = (d.fields as unknown as TemplateField[]).filter((f) => open(f) && v[f.key]?.trim()).map((f) => `${f.label}: ${v[f.key].trim().replace(/\s+/g, " ").slice(0, 280)}`);
    return { text: `${d.title} (${CATEGORIES[d.category]}, ${d.doc_date})${told.length ? `. ${told.join("; ")}` : ""}` };
  });
  // Names go behind numbers: those it was told of, those answered in earlier letters, and anyone with a title.
  const answered = (docs ?? []).flatMap((d) => (d.fields as unknown as TemplateField[]).filter((f) => !open(f)).flatMap((f) => (((d.field_values ?? {}) as Values)[f.key] ?? "").split(/[\n,;|]+/))).map((x) => x.trim()).filter((x) => x.length > 3 && x.length < 80 && /^\p{Lu}|\d{4}/u.test(x));
  const known = [...c.clubs, ...c.departments].map((x) => ` ${x.name} ${x.code} `.toLowerCase());
  const safe = vault([...memories.flatMap((m) => [...m.names, ...people(m.fact, true)]), ...answered, ...letters.flatMap((l) => people(l.text)), ...people(said), ...listed(said), ...people(rest), ...listed(rest)].filter((n) => n.toLowerCase() !== me.full_name.toLowerCase() && !known.some((k) => k.includes(` ${n.toLowerCase()} `))));
  const cover = (x: string) => safe.hide(hide(x, me));
  const past = related(said, letters);
  const about = `<about>\nThe writer:\n${introduce(me, at, facts.map(cover))}${past.length ? `\n\nTheir earlier letters:\n${past.map((l) => `- ${cover(l.text).replace(/<\/?(writer|about)>/gi, "")}`).join("\n")}` : ""}\n</about>`;
  return { about, hide: cover, /** For answers. */ tell: (x: string) => safe.tell(tell(x, me, at)), /** For a page, where the writer's own details stay as blanks. */ page: safe.tell };
}

const DETAILS = { designation: 120, year_section: 60, roll_no: 40, phone: 30 } as const;
export type Detail = keyof typeof DETAILS;
export type Learned = { details: Partial<Record<Detail, string>>; facts: { id: string; fact: string }[] };
/** Asked for along with every draft, so remembering costs no extra request. */
export const lesson = { mine: z.object({ designation: z.string(), year_section: z.string(), roll_no: z.string(), phone: z.string() }), remember: z.array(z.object({ fact: z.string(), names: z.array(z.string()) })) };
export const LESSON = `Also learn about the writer. "mine" holds their own designation, year and section, roll number or phone, copied exactly from between the <writer> tags, only if they state it about themselves; otherwise empty.
"remember" lists up to 4 lasting facts from between the <writer> tags that will help with their later letters and aren't in <about> yet: the post they hold, who coordinates or guides them, the venue or team they always work with, how they like their letters written. Each is a few words without a subject, such as "Member of the drama club" or "Likes letters kept short", using the writer's own words for names and keeping any {{blank}} as it is. "names" lists every person named in that sentence. Nothing that is only true of this one event or letter. Usually there is nothing to add.`;

/** Keeps what the writer said about themselves. It only fills what was empty, and never stops a letter from being written. */
export async function learn(me: Profile, got: z.output<z.ZodObject<typeof lesson>>, said: string, tellAll: (s: string) => string): Promise<Learned> {
  const out: Learned = { details: {}, facts: [] };
  try {
    const s = await db();
    for (const [k, max] of Object.entries(DETAILS) as [Detail, number][]) { const v = tellAll(got.mine[k]).trim(); if (!me[k] && v && v.length <= max && typed(v, said)) out.details[k] = v; }
    if (Object.keys(out.details).length && me.full_name) {
      const { error } = await saveDetails(me, out.details);
      if (error) { console.error("remember:", error.message); out.details = {}; } else Object.assign(me, out.details);
    } else out.details = {};
    const fresh = got.remember.map((r) => ({ fact: tellAll(r.fact).trim(), names: r.names.map((n) => tellAll(n).trim()).filter((n) => n && typed(n, said)).slice(0, 12) })).filter((r) => grounded(r.fact, said)).slice(0, 4);
    for (const r of fresh) {
      const { data, error } = await s.from("memories").insert(r).select("id, fact").single();
      if (data) out.facts.push(data); else if (error?.code !== "23505") console.error("remember:", error?.message);
    }
  } catch (e) { console.error("remember:", e instanceof Error ? e.message : e); }
  return out;
}
export const saveDetails = async (me: Profile, patch: Learned["details"]) => {
  const p = { ...me, ...patch };
  return (await db()).rpc("complete_profile", { p_full_name: p.full_name, p_roll_no: p.roll_no, p_designation: p.designation, p_year_section: p.year_section, p_phone: p.phone, p_department_id: p.department_id as string });
};
