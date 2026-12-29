"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action, check, Problem, type Result } from "@/lib/action";
import { KINDS, MOST, onPaper, PARTS, readItems, freshItem, type Design } from "@/lib/certificate";
import { designLinks, readDesign } from "@/lib/certificates";
import { readImage } from "@/lib/images";
import { getMe, type Profile } from "@/lib/session";
import { adminDb, db } from "@/lib/supabase/server";
import { isStaff } from "@/lib/words";

const id = z.uuid("That can't be found."), fresh = () => revalidatePath("/events", "layout");
const line = (max: number) => z.string().trim().max(max, `Keep that under ${max} characters.`);

const give = action(z.object({
  event: id, kind: z.enum(KINDS), award: line(120),
  people: z.array(z.object({ name: line(120).min(1), roll: line(40) })).min(1, "Add the names first.").max(MOST, `Give up to ${MOST} certificates at a time.`),
}), async (p) => {
  if (p.kind === "achievement" && !p.award) throw new Problem("Say what they won, such as first place.");
  const { data, error } = await (await db()).rpc("give_certificates", { p_event: p.event, p_kind: p.kind, p_award: p.award, p_people: p.people });
  check(error, "The certificates couldn't be made. Try again.");
  fresh();
  return data ?? 0;
});
/** Makes one for each person, and answers how many were new. */
export async function giveCertificates(i: Parameters<typeof give>[0]) { return give(i); }

const back = action(z.object({ id, off: z.boolean() }), async (p) => {
  const { data, error } = await (await db()).from("certificates").update({ taken_back: p.off }).eq("id", p.id).select("id");
  if (error?.code === "23505") throw new Problem("They have already been given the same certificate again.");
  check(error);
  if (!data?.length) throw new Problem("That certificate can't be found.");
  fresh();
});
export async function takeBack(i: { id: string; off: boolean }) { return back(i); }

const signers = action(z.object({ event: id, signers: z.array(z.object({ post: line(80), name: line(80) })).max(3) }), async (p, me) => {
  const { data, error } = await (await db()).from("events").update({ signers: p.signers }).eq("id", p.event).eq("owner_id", me.id).select("id");
  check(error); if (!data?.length) throw new Problem("That event can't be found.");
  fresh();
});
export async function saveSigners(i: Parameters<typeof signers>[0]) { return signers(i); }

const choose = action(z.object({ event: id, design: id.nullable() }), async (p, me) => {
  const s = await db();
  if (p.design && !(await s.from("certificate_designs").select("id").eq("id", p.design).maybeSingle()).data) throw new Problem("That design can't be found.");
  const { data, error } = await s.from("events").update({ design_id: p.design }).eq("id", p.event).eq("owner_id", me.id).select("id");
  check(error); if (!data?.length) throw new Problem("That event can't be found.");
  fresh();
});
export async function chooseDesign(i: Parameters<typeof choose>[0]) { return choose(i); }

const MOST_DESIGNS = 12;
const trusted = (me: Profile | null): me is Profile => !!me?.active && (isStaff(me.role) || me.role === "club_head");
/** Adds a certificate designed elsewhere, with the name and the code already on it, and uses it for this event. */
export async function addDesign(form: FormData): Promise<Result<{ design: Design; url: string }>> {
  try {
    const me = await getMe(), file = form.get("file"), event = id.safeParse(form.get("event")), name = String(form.get("name") ?? "").trim().slice(0, 120) || "My design";
    if (!trusted(me)) throw new Problem("Certificates come from faculty and club heads.");
    if (!(file instanceof File) || !file.size) throw new Problem("Choose the design first.");
    const s = await db(), admin = adminDb();
    if (!event.success || !(await s.from("events").select("id").eq("id", event.data).eq("owner_id", me.id).maybeSingle()).data) throw new Problem("That event can't be found.");
    if (((await s.from("certificate_designs").select("id", { count: "exact", head: true })).count ?? 0) >= MOST_DESIGNS) throw new Problem(`You have ${MOST_DESIGNS} designs, which is the most one person can keep. Delete one you no longer use.`);
    const img = await readImage(file, "page"), page = onPaper(img.w, img.h), path = `certificates/${me.id}/${randomUUID()}.jpg`;
    if (Math.max(img.w, img.h) / Math.min(img.w, img.h) > 5) throw new Problem("That picture is too long and thin for a certificate.");
    if ((await admin.storage.from("documents").upload(path, img.data, { contentType: "image/jpeg" })).error) throw new Problem("The design didn't upload. Try again.");
    const { data, error } = await admin.from("certificate_designs").insert({ owner_id: me.id, name, path, ...page, items: [freshItem("name", page), freshItem("code", page)] as never }).select("*").single();
    if (error || !data) { await admin.storage.from("documents").remove([path]); check(error); throw new Problem("The design couldn't be saved. Try again."); }
    check((await s.from("events").update({ design_id: data.id }).eq("id", event.data)).error);
    const design = readDesign(data);
    fresh();
    return { ok: true, data: { design, url: (await designLinks([design]))[path] ?? "" } };
  } catch (e) {
    if (e instanceof Problem) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "The design didn't upload. Try again." };
  }
}
const items = action(z.object({ id, items: z.array(z.looseObject({ part: z.enum(PARTS) })).max(PARTS.length) }), async (p) => {
  const s = await db(), { data: d } = await s.from("certificate_designs").select("width, height").eq("id", p.id).maybeSingle();
  if (!d) throw new Problem("That design can't be found.");
  check((await s.from("certificate_designs").update({ items: readItems(p.items, { width: Number(d.width), height: Number(d.height) }) as never }).eq("id", p.id)).error);
});
/** Where everything goes. Nothing is refreshed: the page asking already shows it. */
export async function saveItems(i: Parameters<typeof items>[0]) { return items(i); }

const drop = action(z.object({ id }), async (p) => {
  const { data, error } = await (await db()).from("certificate_designs").delete().eq("id", p.id).select("path");
  check(error);
  if (!data?.length) throw new Problem("That design can't be found.");
  await adminDb().storage.from("documents").remove(data.map((d) => d.path));
  fresh();
});
export async function deleteDesign(i: { id: string }) { return drop(i); }
