"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { cleanContent } from "@/engine/clean";
import { copyFields, MOST_COPIES } from "@/engine/copies";
import { mergeLayout } from "@/engine/layout";
import type { Context, TemplateField } from "@/engine/types";
import { received, action, check, Problem, type Result } from "@/lib/action";
import type { Database, Json } from "@/lib/database.types";
import { fileLinks, searchText } from "@/lib/documents";
import { readImage } from "@/lib/images";
import { tellAfterDecision, tellReviewers } from "@/lib/mail";
import { getMe, type Profile } from "@/lib/session";
import { adminDb, db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";
import { isMember, isOffice } from "@/lib/words";

type Patch = Database["public"]["Tables"]["documents"]["Update"];
const id = z.uuid("That document can't be found.");
const json = (x: unknown) => x as NonNullable<Json>;
const fresh = () => revalidatePath("/", "layout");

const create = action(z.object({ template_id: id, title: z.string().trim().max(200).optional() }), async (p, me) => {
  const supabase = await db();
  const { data: t } = await supabase.from("templates").select("*").eq("id", p.template_id).eq("archived", false).maybeSingle();
  if (!t) throw new Problem("That template is no longer available.");
  const { data: heads } = await supabase.from("letterheads").select("*").or(t.letterhead_id ? `id.eq.${t.letterhead_id}` : "is_default.eq.true");
  const head = heads?.[0];
  const { data, error } = await supabase.from("documents").insert({
    template_id: t.id, title: p.title || t.name, content: t.content, plain_text: "",
    layout: json(mergeLayout(head?.layout, t.layout)), letterhead_id: head?.id ?? null, doc_date: today(),
    department_id: t.department_id ?? me.department_id, club_id: t.club_id ?? me.club_id,
  } as never).select("id").single();
  check(error, "The document couldn't be started. Try again.");
  return data!.id;
});
export async function createDocument(i: Parameters<typeof create>[0]) { return create(i); }

const save = action(z.object({
  id, title: z.string().trim().min(1, "Give the document a name.").max(200).optional(), content: z.unknown().optional(),
  values: z.record(z.string().max(60), z.string().max(12000, "That answer is too long.")).optional(), layout: z.unknown().optional(),
  copies: z.object({ keys: z.array(z.string().max(60)).min(1).max(30), rows: z.array(z.array(z.string().max(500))).min(1).max(MOST_COPIES, `One document can make ${MOST_COPIES} copies.`) }).nullable().optional(),
  recipient_id: z.uuid().nullable().optional(), recipient_to: z.string().trim().max(160).optional(), club_id: z.uuid().nullable().optional(), club2_id: z.uuid().nullable().optional(), department_id: z.uuid().nullable().optional(), letterhead_id: z.uuid().nullable().optional(),
  date: z.iso.date("Choose a date.").optional(),
}), async (p) => {
  const supabase = await db();
  const patch: Patch = {};
  if (p.title !== undefined) patch.title = p.title;
  if (p.content !== undefined) patch.content = json(received(p.content));
  if (p.values !== undefined) patch.field_values = p.values;
  if (p.copies !== undefined) {
    if (p.copies) {
      const { keys, rows } = p.copies, { data: d } = await supabase.from("documents").select("fields").eq("id", p.id).maybeSingle();
      const allowed = copyFields((d?.fields ?? []) as unknown as TemplateField[]).map((f) => f.key);
      if (!keys.every((k) => allowed.includes(k)) || rows.some((r) => r.length !== keys.length)) throw new Problem("That list doesn't fit this document. Paste it again.");
    }
    patch.copies = p.copies;
  }
  if (p.layout !== undefined) patch.layout = json(mergeLayout(p.layout));
  if (p.recipient_id !== undefined) patch.recipient_id = p.recipient_id;
  if (p.recipient_to !== undefined) patch.recipient_to = p.recipient_to;
  if (p.club_id !== undefined) patch.club_id = p.club_id;
  if (p.club2_id !== undefined) patch.club2_id = p.club2_id;
  if (p.department_id !== undefined) patch.department_id = p.department_id;
  if (p.letterhead_id !== undefined) patch.letterhead_id = p.letterhead_id;
  if (p.date !== undefined) patch.doc_date = p.date;
  const { data: row, error } = await supabase.from("documents").update(patch).eq("id", p.id).select("*").maybeSingle();
  check(error);
  if (!row) throw new Problem("This document can't be edited any more. Reload the page to see where it is.");
  if (p.content !== undefined || p.values !== undefined || p.copies !== undefined) {
    await supabase.from("documents").update({ plain_text: searchText(row) }).eq("id", p.id);
  }
  return { context: row.context as Context, saved_at: row.updated_at };
});
export async function saveDocument(i: Parameters<typeof save>[0]) { return save(i); }

const one = (name: "withdraw_document") => action(z.object({ id }), async (p) => {
  check((await (await db()).rpc(name, { p_document: p.id })).error);
  fresh();
});
const withdraw = one("withdraw_document");
const submit = action(z.object({ id }), async (p) => {
  check((await (await db()).rpc("submit_document", { p_document: p.id })).error);
  after(() => tellReviewers(p.id));
  fresh();
});
export async function submitDocument(i: { id: string }) { return submit(i); }
export async function withdrawDocument(i: { id: string }) { return withdraw(i); }

const start = action(z.object({ id }), async (p) => { check((await (await db()).rpc("start_review", { p_document: p.id })).error); });
export async function startReview(i: { id: string }) { return start(i); }

const decide = action(z.object({ id, approve: z.boolean(), comment: z.string().max(2000) }), async (p) => {
  check((await (await db()).rpc("decide_document", { p_document: p.id, p_approve: p.approve, p_comment: p.comment })).error);
  after(() => tellAfterDecision(p.id));
  fresh();
});
export async function decideDocument(i: Parameters<typeof decide>[0]) { return decide(i); }

const issue = action(z.object({ id }), async (p) => {
  const { data, error } = await (await db()).rpc("issue_document", { p_document: p.id });
  check(error);
  fresh();
  return data as string;
});
export async function issueDocument(i: { id: string }) { return issue(i); }

const version = action(z.object({ id, label: z.string().max(120) }), async (p) => {
  const { data, error } = await (await db()).rpc("save_version", { p_document: p.id, p_label: p.label });
  check(error);
  fresh();
  return data as number;
});
export async function saveVersion(i: Parameters<typeof version>[0]) { return version(i); }
const restore = action(z.object({ id, version: z.number().int().positive() }), async (p) => {
  check((await (await db()).rpc("restore_version", { p_document: p.id, p_version: p.version })).error);
  fresh();
});
export async function restoreVersion(i: Parameters<typeof restore>[0]) { return restore(i); }

const duplicate = action(z.object({ id }), async (p, me) => {
  const supabase = await db();
  const { data: d } = await supabase.from("documents").select("*").eq("id", p.id).maybeSingle();
  if (!d) throw new Problem("That document can't be found.");
  if (!d.template_id) throw new Problem("The template this came from is gone, so it can't be copied.");
  const mine = me.role === "super_admin" || me.role === "management";
  const content = cleanContent(d.content);
  content.content = content.content.filter((n) => n.type !== "photo"); // Photographs belong to the event they were taken at.
  const { data, error } = await supabase.from("documents").insert({
    template_id: d.template_id, title: `${d.title} (copy)`.slice(0, 200), content: json(content), plain_text: d.plain_text,
    field_values: d.field_values, layout: d.layout, recipient_id: d.recipient_id, recipient_to: d.recipient_to, letterhead_id: d.letterhead_id, doc_date: today(),
    department_id: mine || isMember(me.role) ? d.department_id : me.department_id, club_id: d.club_id, club2_id: d.club2_id,
  } as never).select("id").single();
  check(error);
  fresh();
  return data!.id;
});
export async function duplicateDocument(i: { id: string }) { return duplicate(i); }

const remove = action(z.object({ id }), async (p) => {
  const admin = adminDb();
  const { data: files } = await (await db()).from("document_files").select("path").eq("document_id", p.id);
  const { data: signed } = await (await db()).from("signed_copies").select("path").eq("document_id", p.id);
  const { data, error } = await (await db()).from("documents").delete().eq("id", p.id).select("id");
  check(error);
  if (!data?.length) throw new Problem("Only drafts that were never submitted can be deleted.");
  const paths = [...(files ?? []), ...(signed ?? [])].map((f) => f.path);
  if (paths.length) await admin.storage.from("documents").remove(paths);
  fresh();
});
export async function deleteDocument(i: { id: string }) { return remove(i); }

/** Storage is shared by everyone, so someone from outside the college gets a fair share of it and no more. */
async function room(me: Profile) {
  if (!isMember(me.role)) return;
  const admin = adminDb(), mine = { count: "exact", head: true } as const;
  const [a, b] = await Promise.all([admin.from("document_files").select("id, documents!inner(owner_id)", mine).eq("documents.owner_id", me.id), admin.from("signed_copies").select("id, documents!inner(owner_id)", mine).eq("documents.owner_id", me.id)]);
  if (a.error || b.error || (a.count ?? 0) + (b.count ?? 0) >= 60) throw new Problem("Your letters hold 60 pictures and scans, which is the most one member can keep. Delete a letter you no longer need.");
}

/** Add a photograph to a draft. The picture goes in the document's own private folder. */
export async function addPhoto(form: FormData): Promise<Result<{ id: string; path: string; w: number; h: number; url: string }>> {
  try {
    const me = await getMe();
    const docId = id.parse(form.get("id"));
    const file = form.get("file");
    const { data: d } = await (await db()).from("documents").select("id, owner_id, status").eq("id", docId).maybeSingle();
    if (!me?.active || !d || d.owner_id !== me.id || !["draft", "rejected"].includes(d.status)) throw new Problem("You can only add photographs to your own drafts.");
    if (!(file instanceof File)) throw new Problem("Choose a picture first.");
    const admin = adminDb();
    const { count } = await admin.from("document_files").select("id", { count: "exact", head: true }).eq("document_id", docId);
    await room(me);
    if ((count ?? 0) >= 40) throw new Problem("A document can hold 40 photographs.");
    const img = await readImage(file, "enclosure");
    const path = `${docId}/${randomUUID()}.jpg`;
    const up = await admin.storage.from("documents").upload(path, img.data, { contentType: "image/jpeg" });
    if (up.error) throw new Problem("The photograph didn't upload. Try again.");
    const { data: row, error } = await admin.from("document_files").insert({ document_id: docId, path, width: img.w, height: img.h }).select("id").single();
    check(error);
    const links = await fileLinks({ x: { path, w: img.w, h: img.h } });
    return { ok: true, data: { id: row!.id, path, w: img.w, h: img.h, url: links[path] ?? "" } };
  } catch (e) {
    if (e instanceof Problem) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "The photograph didn't upload. Try again." };
  }
}

/** Whoever wrote a letter, or works in the office once it has been sent, keeps its signed paper copy. Anyone else who can open the letter can only look. */
const keeper = (me: Profile, d: { owner_id: string; status: string }) => d.owner_id === me.id || (isOffice(me.role) && d.status !== "draft");

export async function addSignedCopy(form: FormData): Promise<Result> {
  try {
    const me = await getMe();
    const docId = id.parse(form.get("id"));
    const file = form.get("file");
    const { data: d } = await (await db()).from("documents").select("id, owner_id, status").eq("id", docId).maybeSingle();
    if (!me?.active || !d || !keeper(me, d)) throw new Problem("Only the writer or the office can add a signed copy.");
    if (!(file instanceof File) || !file.size) throw new Problem("Choose a scan or a photo first.");
    const admin = adminDb();
    const { count } = await admin.from("signed_copies").select("id", { count: "exact", head: true }).eq("document_id", docId);
    await room(me);
    if ((count ?? 0) >= 10) throw new Problem("A letter can keep 10 signed copies.");
    const raw = file.size <= 8 * 1024 * 1024 ? Buffer.from(await file.arrayBuffer()) : null;
    const pdf = raw?.subarray(0, 5).toString("latin1") === "%PDF-";
    if (!pdf && file.type === "application/pdf") throw new Problem("That file isn't a PDF we can keep. Scan it again, or add a photo.");
    const path = `${docId}/signed/${randomUUID()}.${pdf ? "pdf" : "jpg"}`;
    const up = await admin.storage.from("documents").upload(path, pdf ? raw! : (await readImage(file, "enclosure")).data, { contentType: pdf ? "application/pdf" : "image/jpeg" });
    if (up.error) throw new Problem("The signed copy didn't upload. Try again.");
    const name = file.name.replace(/\.\w+$/, "").trim().slice(0, 200) || "Signed copy";
    const { error } = await admin.from("signed_copies").insert({ document_id: docId, path, name, added_by: me.id, added_by_name: me.full_name });
    if (error) await admin.storage.from("documents").remove([path]);
    check(error);
    await admin.from("document_events").insert({ document_id: docId, actor_id: me.id, actor_name: me.full_name, action: "signed_added", detail: name });
    fresh();
    return { ok: true, data: undefined };
  } catch (e) {
    if (e instanceof Problem) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "The signed copy didn't upload. Try again." };
  }
}
const unsign = action(z.object({ id }), async (p, me) => {
  const { data: c } = await (await db()).from("signed_copies").select("document_id, path, name, document:documents(owner_id, status)").eq("id", p.id).maybeSingle();
  if (!c?.document || !keeper(me, c.document)) throw new Problem("Only the writer or the office can remove a signed copy.");
  const admin = adminDb();
  check((await admin.from("signed_copies").delete().eq("id", p.id)).error);
  await admin.storage.from("documents").remove([c.path]);
  await admin.from("document_events").insert({ document_id: c.document_id, actor_id: me.id, actor_name: me.full_name, action: "signed_removed", detail: c.name });
  fresh();
});
export async function removeSignedCopy(i: { id: string }) { return unsign(i); }
