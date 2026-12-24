"use server";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cleanContent } from "@/engine/clean";
import { resolveField } from "@/engine/fields";
import { mergeLayout } from "@/engine/layout";
import { plainText } from "@/engine/markup";
import type { Context } from "@/engine/types";
import { received, action, check, Problem, type Result } from "@/lib/action";
import type { Database, Json } from "@/lib/database.types";
import { fileLinks, toData } from "@/lib/documents";
import { readImage } from "@/lib/images";
import { getMe } from "@/lib/session";
import { adminDb, db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";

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
    department_id: t.department_id ?? me.department_id, club_id: t.club_id ?? (["club_head", "student"].includes(me.role) ? me.club_id : null),
  } as never).select("id").single();
  check(error, "The document couldn't be started. Try again.");
  return data!.id;
});
export async function createDocument(i: Parameters<typeof create>[0]) { return create(i); }

const save = action(z.object({
  id, title: z.string().trim().min(1, "Give the document a name.").max(200).optional(), content: z.unknown().optional(),
  values: z.record(z.string().max(60), z.string().max(12000, "That answer is too long.")).optional(), layout: z.unknown().optional(),
  recipient_id: z.uuid().nullable().optional(), club_id: z.uuid().nullable().optional(), club2_id: z.uuid().nullable().optional(), department_id: z.uuid().nullable().optional(), letterhead_id: z.uuid().nullable().optional(),
  date: z.iso.date("Choose a date.").optional(),
}), async (p) => {
  const supabase = await db();
  const patch: Patch = {};
  if (p.title !== undefined) patch.title = p.title;
  if (p.content !== undefined) patch.content = json(received(p.content));
  if (p.values !== undefined) patch.field_values = p.values;
  if (p.layout !== undefined) patch.layout = json(mergeLayout(p.layout));
  if (p.recipient_id !== undefined) patch.recipient_id = p.recipient_id;
  if (p.club_id !== undefined) patch.club_id = p.club_id;
  if (p.club2_id !== undefined) patch.club2_id = p.club2_id;
  if (p.department_id !== undefined) patch.department_id = p.department_id;
  if (p.letterhead_id !== undefined) patch.letterhead_id = p.letterhead_id;
  if (p.date !== undefined) patch.doc_date = p.date;
  const { data: row, error } = await supabase.from("documents").update(patch).eq("id", p.id).select("*").maybeSingle();
  check(error);
  if (!row) throw new Problem("This document can't be edited any more. Reload the page to see where it is.");
  if (p.content !== undefined || p.values !== undefined) {
    const d = toData(row);
    await supabase.from("documents").update({ plain_text: plainText(d.content, (k) => resolveField(k, d).text) }).eq("id", p.id);
  }
  return { context: row.context as Context, saved_at: row.updated_at };
});
export async function saveDocument(i: Parameters<typeof save>[0]) { return save(i); }

const one = (name: "submit_document" | "withdraw_document") => action(z.object({ id }), async (p) => {
  check((await (await db()).rpc(name, { p_document: p.id })).error);
  fresh();
});
const submit = one("submit_document"), withdraw = one("withdraw_document");
export async function submitDocument(i: { id: string }) { return submit(i); }
export async function withdrawDocument(i: { id: string }) { return withdraw(i); }

const start = action(z.object({ id }), async (p) => { check((await (await db()).rpc("start_review", { p_document: p.id })).error); });
export async function startReview(i: { id: string }) { return start(i); }

const decide = action(z.object({ id, approve: z.boolean(), comment: z.string().max(2000) }), async (p) => {
  check((await (await db()).rpc("decide_document", { p_document: p.id, p_approve: p.approve, p_comment: p.comment })).error);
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
    field_values: d.field_values, layout: d.layout, recipient_id: d.recipient_id, letterhead_id: d.letterhead_id, doc_date: today(),
    department_id: mine ? d.department_id : me.department_id, club_id: mine || (me.role !== "student" && me.role !== "club_head") || d.club_id === me.club_id ? d.club_id : null, club2_id: d.club2_id,
  } as never).select("id").single();
  check(error);
  fresh();
  return data!.id;
});
export async function duplicateDocument(i: { id: string }) { return duplicate(i); }

const remove = action(z.object({ id }), async (p) => {
  const admin = adminDb();
  const { data: files } = await (await db()).from("document_files").select("path").eq("document_id", p.id);
  const { data, error } = await (await db()).from("documents").delete().eq("id", p.id).select("id");
  check(error);
  if (!data?.length) throw new Problem("Only drafts that were never submitted can be deleted.");
  if (files?.length) await admin.storage.from("documents").remove(files.map((f) => f.path));
  fresh();
});
export async function deleteDocument(i: { id: string }) { return remove(i); }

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
