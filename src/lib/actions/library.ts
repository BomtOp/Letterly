"use server";
import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isBuiltIn } from "@/engine/fields";
import { mergeLayout } from "@/engine/layout";
import { received, action, check, Problem, type Result } from "@/lib/action";
import type { Json } from "@/lib/database.types";
import { readImage } from "@/lib/images";
import { removeBackground } from "../cutout";
import { getMe } from "@/lib/session";
import { adminDb, db } from "@/lib/supabase/server";
import { ASSET_KINDS, CATEGORIES, COLLECTIONS, isOffice, keysOf, PERSON_CATEGORIES, ROLES } from "@/lib/words";

const uuid = z.uuid();
const maybe = z.uuid().nullable();
const name = (what: string, max = 120) => z.string().trim().min(1, `Enter ${what}.`).max(max);
const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9&-]{1,12}$/, "Use a short code of letters and numbers, such as CSE.");
const text = (max = 200) => z.string().trim().max(max);
const json = (x: unknown) => x as NonNullable<Json>;
const fresh = () => revalidatePath("/", "layout");
const changed = (rows: unknown[] | null) => { if (!rows?.length) throw new Problem("You don't have permission to change that."); };

/* ---- templates ---- */
const field = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,40}$/, "Something is wrong with a question's name."), label: name("a label for every question", 80),
  type: z.enum(["text", "textarea", "date", "number", "select", "time"]), required: z.boolean().optional(), hint: text(200).optional(), options: z.array(text(80)).max(40).optional(),
});
const template = action(z.object({
  id: uuid.optional(), name: name("a name"), description: text(400), category: z.enum(keysOf(CATEGORIES)), collection: z.enum(keysOf(COLLECTIONS)),
  content: z.unknown(), fields: z.array(field).max(40), layout: z.unknown(), letterhead_id: maybe, chain_id: maybe, needs_recipient: z.boolean(),
  allowed_roles: z.array(z.enum(keysOf(ROLES))).min(1, "Choose at least one role that can use this."), department_id: maybe, club_id: maybe,
}), async ({ id, ...p }, me) => {
  const keys = p.fields.map((f) => f.key);
  if (new Set(keys).size !== keys.length || keys.some(isBuiltIn)) throw new Problem("Two questions have the same name.");
  const row = { ...p, content: json(received(p.content)), fields: json(p.fields), layout: json(mergeLayout(p.layout)) };
  const supabase = await db();
  if (id) {
    const { data, error } = await supabase.from("templates").update(row).eq("id", id).select("id");
    check(error); changed(data); fresh();
    return id;
  }
  const { data, error } = await supabase.from("templates").insert({ ...row, created_by: me.id }).select("id").single();
  check(error); fresh();
  return data!.id;
});
export async function saveTemplate(i: Parameters<typeof template>[0]) { return template(i); }

const copy = action(z.object({ id: uuid }), async (p, me) => {
  const supabase = await db();
  const { data: t } = await supabase.from("templates").select("*").eq("id", p.id).maybeSingle();
  if (!t) throw new Problem("That template is no longer available.");
  const { data, error } = await supabase.from("templates").insert({
    name: `${t.name} (copy)`.slice(0, 120), description: t.description, category: t.category, collection: t.collection, content: t.content, fields: t.fields, layout: t.layout,
    letterhead_id: t.letterhead_id, chain_id: t.chain_id, needs_recipient: t.needs_recipient, allowed_roles: t.allowed_roles, created_by: me.id,
    department_id: me.role === "hod" ? me.department_id : isOffice(me.role) ? t.department_id : null, club_id: me.role === "club_head" ? me.club_id : isOffice(me.role) ? t.club_id : null,
  }).select("id").single();
  check(error); fresh();
  return data!.id;
});
export async function duplicateTemplate(i: { id: string }) { return copy(i); }
const archive = action(z.object({ id: uuid, archived: z.boolean() }), async (p) => {
  const { data, error } = await (await db()).from("templates").update({ archived: p.archived }).eq("id", p.id).select("id");
  check(error); changed(data); fresh();
});
export async function archiveTemplate(i: Parameters<typeof archive>[0]) { return archive(i); }

const letterhead = action(z.object({ id: uuid.optional(), name: name("a name"), layout: z.unknown(), is_default: z.boolean() }), async (p, me) => {
  if (!isOffice(me.role)) throw new Problem("Only the college office can change letterheads.");
  const supabase = await db();
  if (p.is_default) check((await supabase.from("letterheads").update({ is_default: false }).eq("is_default", true).neq("id", p.id ?? randomUUID())).error);
  const row = { name: p.name, layout: json(mergeLayout(p.layout)), is_default: p.is_default };
  const { data, error } = p.id ? await supabase.from("letterheads").update(row).eq("id", p.id).select("id") : await supabase.from("letterheads").insert(row).select("id");
  check(error); changed(data); fresh();
  return data![0].id;
});
export async function saveLetterhead(i: Parameters<typeof letterhead>[0]) { return letterhead(i); }
const dropLetterhead = action(z.object({ id: uuid }), async (p) => {
  const { data, error } = await (await db()).from("letterheads").delete().eq("id", p.id).eq("is_default", false).select("id");
  check(error);
  if (!data?.length) throw new Problem("The standard letterhead can't be deleted. Make another one standard first.");
  fresh();
});
export async function deleteLetterhead(i: { id: string }) { return dropLetterhead(i); }

/* ---- logos, photographs and signatures ---- */
const upload = z.object({ kind: z.enum(keysOf(ASSET_KINDS)), name: name("a name"), department_id: maybe, club_id: maybe, use: z.boolean() });
export async function uploadAsset(form: FormData): Promise<Result<{ id: string; path: string }>> {
  try {
    const me = await getMe();
    if (!me?.active) throw new Problem("Sign in again to carry on.");
    const p = upload.safeParse({ kind: form.get("kind"), name: form.get("name"), department_id: form.get("department_id") || null, club_id: form.get("club_id") || null, use: form.get("use") === "true" });
    if (!p.success) throw new Problem(p.error.issues[0].message);
    const a = p.data;
    const allowed = isOffice(me.role)
      || (me.role === "hod" && a.kind === "department_logo" && !!me.department_id && a.department_id === me.department_id)
      || (me.role === "club_head" && a.kind === "club_logo" && !!me.club_id && a.club_id === me.club_id);
    if (!allowed) throw new Problem("You can only change logos for your own department or club.");
    if (a.kind === "department_logo" && !a.department_id) throw new Problem("Choose the department this logo belongs to.");
    if (a.kind === "club_logo" && !a.club_id) throw new Problem("Choose the club this logo belongs to.");
    const file = form.get("file");
    if (!(file instanceof File)) throw new Problem("Choose a picture first.");
    const img = await readImage(file, a.kind === "photo" ? "photo" : a.kind === "signature" ? "signature" : "logo", form.get("clear") === "true");
    const bucket = a.kind === "photo" ? "people" : a.kind === "signature" ? "signatures" : "brand";
    const path = `${a.kind}/${randomUUID()}.png`;
    const admin = adminDb();
    const up = await admin.storage.from(bucket).upload(path, img.data, { contentType: "image/png", cacheControl: "31536000" });
    if (up.error) throw new Problem("The picture didn't upload. Try again.");
    const { data, error } = await admin.from("assets").insert({ kind: a.kind, name: a.name, bucket, path, width: img.w, height: img.h, department_id: a.department_id, club_id: a.club_id, created_by: me.id }).select("id").single();
    check(error);
    const asset = data!.id;
    if (a.use) {
      if (a.kind === "department_logo") check((await admin.from("departments").update({ logo_asset_id: asset }).eq("id", a.department_id!)).error);
      if (a.kind === "club_logo") check((await admin.from("clubs").update({ logo_asset_id: asset }).eq("id", a.club_id!)).error);
      if (a.kind === "college_logo") check((await admin.from("institution").update({ logo_asset_id: asset }).eq("id", true)).error);
      if (a.kind === "letterhead") check((await admin.from("institution").update({ letterhead_asset_id: asset }).eq("id", true)).error);
    }
    fresh();
    return { ok: true, data: { id: asset, path } };
  } catch (e) {
    if (e instanceof Problem) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "The picture didn't upload. Try again." };
  }
}

/* ---- your own signature ---- */
export async function saveMySignature(form: FormData): Promise<Result> {
  try {
    const me = await getMe();
    if (!me?.active) throw new Problem("Sign in again to carry on.");
    const file = form.get("file");
    if (!(file instanceof File)) throw new Problem("Choose a picture first.");
    const img = await readImage(file, "signature");
    const path = `own/${randomUUID()}.png`, admin = adminDb();
    const up = await admin.storage.from("signatures").upload(path, img.data, { contentType: "image/png" });
    if (up.error) throw new Problem("The signature didn't upload. Try again.");
    const { data, error } = await admin.from("assets").insert({ kind: "signature", name: me.full_name || "Signature", bucket: "signatures", path, width: img.w, height: img.h, created_by: me.id }).select("id").single();
    check(error);
    check((await admin.from("profiles").update({ signature_asset_id: data!.id }).eq("id", me.id)).error);
    if (me.signature_asset_id) await admin.from("assets").update({ archived: true }).eq("id", me.signature_asset_id);
    fresh();
    return { ok: true, data: undefined };
  } catch (e) {
    if (e instanceof Problem) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "The signature didn't upload. Try again." };
  }
}
const forget = action(z.object({}), async (_, me) => {
  const admin = adminDb();
  check((await admin.from("profiles").update({ signature_asset_id: null }).eq("id", me.id)).error);
  if (me.signature_asset_id) check((await admin.from("assets").update({ archived: true }).eq("id", me.signature_asset_id)).error);
  fresh();
});
export async function removeMySignature() { return forget({}); }

const mayManage = async (assetId: string) => {
  const me = await getMe();
  const admin = adminDb();
  const { data: a } = await admin.from("assets").select("*").eq("id", assetId).maybeSingle();
  if (!me?.active || !a) throw new Problem("That file can't be found.");
  if (!isOffice(me.role) && !(me.role === "hod" && a.kind === "department_logo" && a.department_id === me.department_id && me.department_id)
    && !(me.role === "club_head" && a.kind === "club_logo" && a.club_id === me.club_id && me.club_id)) throw new Problem("You don't have permission to change that.");
  return { a, admin };
};
const clearAction = action(z.object({ id: uuid }), async (p) => {
  const { a, admin } = await mayManage(p.id);
  if (a.bucket !== "brand") throw new Problem("Only logos can have their background removed.");
  const { data: file, error: lost } = await admin.storage.from("brand").download(a.path);
  if (lost || !file) throw new Problem("The logo couldn't be opened. Try again.");
  const cut = await removeBackground(Buffer.from(await file.arrayBuffer()));
  if (!cut) throw new Problem("This logo has no plain background to remove.");
  const img = await readImage(new File([new Uint8Array(cut)], "logo.png", { type: "image/png" }), "logo");
  // A new file beside the old one: documents already issued keep pointing at what they were issued with.
  const path = `${a.kind}/${randomUUID()}.png`;
  const up = await admin.storage.from("brand").upload(path, img.data, { contentType: "image/png", cacheControl: "31536000" });
  if (up.error) throw new Problem("The new logo didn't upload. Try again.");
  check((await admin.from("assets").update({ path, width: img.w, height: img.h }).eq("id", a.id)).error);
  fresh();
});
export async function clearBackground(i: { id: string }) { return clearAction(i); }
const makeCurrentAction = action(z.object({ id: uuid }), async (p) => {
  const { a, admin } = await mayManage(p.id);
  if (a.kind === "department_logo" && a.department_id) check((await admin.from("departments").update({ logo_asset_id: a.id }).eq("id", a.department_id)).error);
  else if (a.kind === "club_logo" && a.club_id) check((await admin.from("clubs").update({ logo_asset_id: a.id }).eq("id", a.club_id)).error);
  else if (a.kind === "college_logo") check((await admin.from("institution").update({ logo_asset_id: a.id }).eq("id", true)).error);
  else if (a.kind === "letterhead") check((await admin.from("institution").update({ letterhead_asset_id: a.id }).eq("id", true)).error);
  fresh();
});
export async function makeCurrent(i: { id: string }) { return makeCurrentAction(i); }
const drop = action(z.object({ id: uuid }), async (p) => {
  const { a, admin } = await mayManage(p.id);
  // The file stays, because documents already issued still show it.
  check((await admin.from("assets").update({ archived: true }).eq("id", a.id)).error);
  await Promise.all([
    admin.from("departments").update({ logo_asset_id: null }).eq("logo_asset_id", a.id), admin.from("clubs").update({ logo_asset_id: null }).eq("logo_asset_id", a.id),
    admin.from("institution").update({ logo_asset_id: null }).eq("logo_asset_id", a.id), admin.from("institution").update({ letterhead_asset_id: null }).eq("letterhead_asset_id", a.id),
    admin.from("people").update({ photo_asset_id: null }).eq("photo_asset_id", a.id), admin.from("people").update({ signature_asset_id: null }).eq("signature_asset_id", a.id),
  ]);
  fresh();
});
export async function archiveAsset(i: { id: string }) { return drop(i); }

/* ---- the directory ---- */
const person = action(z.object({
  id: uuid.optional(), name: name("a name"), designation: name("a designation", 160), category: z.enum(keysOf(PERSON_CATEGORIES)), department_id: maybe, club_id: maybe,
  email: z.union([z.literal(""), z.email("Check the email address.")]), phone: text(30), photo_asset_id: maybe, signature_asset_id: maybe, profile_id: maybe,
}), async ({ id, ...p }) => {
  const supabase = await db();
  const { data, error } = id ? await supabase.from("people").update(p).eq("id", id).select("id") : await supabase.from("people").insert(p).select("id");
  if (error?.code === "23505") throw new Problem("That account is already linked to someone else in the directory.");
  check(error); changed(data); fresh();
  return data![0].id;
});
export async function savePerson(i: Parameters<typeof person>[0]) { return person(i); }
const leave = action(z.object({ id: uuid }), async (p) => {
  const { data, error } = await (await db()).from("people").update({ active: false, profile_id: null }).eq("id", p.id).select("id");
  check(error); changed(data); fresh();
});
export async function removePerson(i: { id: string }) { return leave(i); }

/* ---- the college ---- */
const college = action(z.object({
  name: name("the college's name", 200), short_name: text(20), address: text(300), city: text(120), phone: text(60), email: z.union([z.literal(""), z.email("Check the email address.")]), website: text(120),
  ref_format: text(80).refine((s) => s.includes("{SEQ}"), "The reference format needs {SEQ}, so that every number is different."),
}), async (p) => {
  const { data, error } = await (await db()).from("institution").update(p).eq("id", true).select("id");
  check(error); changed(data); fresh();
});
export async function saveCollege(i: Parameters<typeof college>[0]) { return college(i); }

const dept = action(z.object({ id: uuid.optional(), name: name("the department's name", 160), code }), async ({ id, ...p }) => {
  const s = await db();
  const { data, error } = id ? await s.from("departments").update(p).eq("id", id).select("id") : await s.from("departments").insert(p).select("id");
  check(error); changed(data); fresh();
});
export async function saveDepartment(i: Parameters<typeof dept>[0]) { return dept(i); }
const club = action(z.object({ id: uuid.optional(), name: name("the club's name", 160), code, department_id: maybe }), async ({ id, ...p }) => {
  const s = await db();
  const { data, error } = id ? await s.from("clubs").update(p).eq("id", id).select("id") : await s.from("clubs").insert(p).select("id");
  check(error); changed(data); fresh();
});
export async function saveClub(i: Parameters<typeof club>[0]) { return club(i); }
const dropUnit = action(z.object({ id: uuid, kind: z.enum(["departments", "clubs"]) }), async (p) => {
  const { data, error } = await (await db()).from(p.kind).delete().eq("id", p.id).select("id");
  check(error); changed(data); fresh();
});
export async function deleteUnit(i: Parameters<typeof dropUnit>[0]) { return dropUnit(i); }

const chain = action(z.object({
  id: uuid.optional(), name: name("a name"), is_default: z.boolean(),
  steps: z.array(z.object({ name: name("a name for every step", 80), role: z.enum(keysOf(ROLES)).nullable(), scope: z.enum(["department", "club", "college"]), profile_id: maybe })
    .refine((s) => s.role || s.profile_id, "Choose who reviews each step.")).max(8, "A route can have 8 steps."),
}), async ({ id, ...p }) => {
  const s = await db();
  if (p.is_default) check((await s.from("approval_chains").update({ is_default: false }).eq("is_default", true).neq("id", id ?? randomUUID())).error);
  const row = { ...p, steps: json(p.steps) };
  const { data, error } = id ? await s.from("approval_chains").update(row).eq("id", id).select("id") : await s.from("approval_chains").insert(row).select("id");
  check(error); changed(data); fresh();
});
export async function saveChain(i: Parameters<typeof chain>[0]) { return chain(i); }
const dropChain = action(z.object({ id: uuid }), async (p) => {
  const { data, error } = await (await db()).from("approval_chains").delete().eq("id", p.id).eq("is_default", false).select("id");
  check(error);
  if (!data?.length) throw new Problem("The standard route can't be deleted. Make another one standard first.");
  fresh();
});
export async function deleteChain(i: { id: string }) { return dropChain(i); }

/* ---- accounts ---- */
const access = action(z.object({ id: uuid, role: z.enum(keysOf(ROLES)), department_id: maybe, club_id: maybe, active: z.boolean() }), async (p) => {
  check((await (await db()).rpc("set_profile_access", { p_id: p.id, p_role: p.role, p_department_id: p.department_id as string, p_club_id: p.club_id as string, p_active: p.active })).error);
  fresh();
});
export async function setAccess(i: Parameters<typeof access>[0]) { return access(i); }
const pass = action(z.object({ club: uuid, from: uuid, to: uuid }), async (p) => {
  const { data, error } = await (await db()).rpc("hand_over_club", { p_club: p.club, p_from: p.from, p_to: p.to });
  check(error, "The club couldn't be handed over. Nothing has changed.");
  fresh();
  return data ?? 0;
});
/** Makes someone the new head of a club, and gives them its events. Answers how many. */
export async function handOver(i: Parameters<typeof pass>[0]) { return pass(i); }
/** Easy to read out, hard to guess: four blocks of four, without letters that look alike. */
const startingPassword = () => Array.from({ length: 4 }, () => Array.from(randomBytes(4), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("")).join("-");
const admins = (role: string) => { if (role !== "super_admin") throw new Problem("Only a Super Admin can do that."); };
const addAccount = action(z.object({ email: z.string().trim().toLowerCase().pipe(z.email("Enter a full email address.")), full_name: name("their name"), role: z.enum(keysOf(ROLES)), department_id: maybe, club_id: maybe }), async (p, me) => {
  admins(me.role);
  const password = startingPassword();
  const admin = adminDb();
  check((await admin.rpc("expect_account", { p_email: p.email })).error);
  const { data, error } = await admin.auth.admin.createUser({ email: p.email, password, email_confirm: true, user_metadata: { full_name: p.full_name } });
  if (error?.code === "email_exists") throw new Problem("Someone with that email already has an account.");
  if (error) { console.error("add account:", error); throw new Problem("The account couldn't be made. Check the email address."); }
  check((await (await db()).rpc("set_profile_access", { p_id: data.user.id, p_role: p.role, p_department_id: p.department_id as string, p_club_id: p.club_id as string, p_active: true })).error);
  fresh();
  return password;
});
export async function addPersonAccount(i: Parameters<typeof addAccount>[0]) { return addAccount(i); }
const renew = action(z.object({ id: uuid }), async (p, me) => {
  admins(me.role);
  if (p.id === me.id) throw new Problem("Change your own password under Your details.");
  const password = startingPassword();
  const { error } = await adminDb().auth.admin.updateUserById(p.id, { password });
  if (error) { console.error("renew password:", error); throw new Problem("The password couldn't be changed. Try again."); }
  return password;
});
export async function renewPassword(i: { id: string }) { return renew(i); }
