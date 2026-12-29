import "server-only";
import { cache } from "react";
import type { Database } from "./database.types";
import { cleanContent } from "@/engine/clean";
import { readCopies } from "@/engine/copies";
import { resolveField } from "@/engine/fields";
import { mergeLayout, placeMarks } from "@/engine/layout";
import { plainText } from "@/engine/markup";
import type { Context, DocumentData, TemplateField, Values } from "@/engine/types";
import { adminDb, db } from "./supabase/server";
import { day } from "./utils";

export type DocumentRow = Database["public"]["Tables"]["documents"]["Row"];
export type Abilities = Partial<Record<"edit" | "withdraw" | "review" | "override" | "issue", boolean>> & { unstaffed?: string | null };

export function toData(row: DocumentRow, files: DocumentData["files"] = {}, signed?: DocumentData["signed"]): DocumentData {
  return {
    title: row.title, content: cleanContent(row.content), fields: row.fields as unknown as TemplateField[], values: row.field_values as Values, copies: readCopies(row.copies),
    layout: mergeLayout(row.layout), context: row.context as Context, date: row.doc_date, ref: row.ref_no, files, signed,
  };
}

/** The words a search looks through. Everyone who got a copy can be found. */
export function searchText(row: DocumentRow): string {
  const d = toData(row), names = d.copies?.rows.slice(1).map((r) => r.join(" ")).join(" ") ?? "";
  return `${plainText(d.content, (k) => resolveField(k, d).text)} ${names}`.trim().slice(0, 40000);
}

export const getDocument = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await db();
  const [{ data: row }, { data: files }, { data: can }] = await Promise.all([
    supabase.from("documents").select("*").eq("id", id).maybeSingle(),
    supabase.from("document_files").select("id, path, width, height").eq("document_id", id),
    supabase.rpc("document_abilities", { p_document: id }),
  ]);
  if (!row) return null;
  return { row, can: (can ?? {}) as Abilities, files: Object.fromEntries((files ?? []).map((f) => [f.id, { path: f.path, w: f.width, h: f.height }])) as DocumentData["files"] };
});

/** Short-lived links to a document's photographs, for people who can already open the document. */
export async function fileLinks(files: DocumentData["files"]): Promise<Record<string, string>> {
  const paths = Object.values(files).map((f) => f.path);
  if (!paths.length) return {};
  const { data } = await adminDb().storage.from("documents").createSignedUrls(paths, 60 * 60 * 6);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}

/** The signed paper copies kept with a letter, newest first, with short-lived links. */
export async function getSignedCopies(id: string): Promise<{ id: string; name: string; by: string; at: string; url: string }[]> {
  const { data } = await (await db()).from("signed_copies").select("*").eq("document_id", id).order("created_at", { ascending: false });
  if (!data?.length) return [];
  const { data: links } = await adminDb().storage.from("documents").createSignedUrls(data.map((c) => c.path), 60 * 60 * 6);
  return data.map((c) => ({ id: c.id, name: c.name, by: c.added_by_name, at: c.created_at, url: links?.find((l) => l.path === c.path)?.signedUrl ?? "" }));
}

/** A profile's own signature, as a picture to put on a page. Ask only for the person signed in, or for the writer of a finished PDF. */
export async function ownSignature(asset: string | null): Promise<string | undefined> {
  if (!asset) return;
  const admin = adminDb();
  const { data: a } = await admin.from("assets").select("path").eq("id", asset).eq("bucket", "signatures").eq("archived", false).maybeSingle();
  const { data } = a ? await admin.storage.from("signatures").download(a.path) : { data: null };
  return data ? `data:image/png;base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}` : undefined;
}

/**
 * Who has signed. Apart from the writer's own, a signature only ever appears for someone who approved this round of this document while signed in as
 * themselves, and the picture itself never leaves the server except inside a finished PDF.
 */
export async function getSigned(row: DocumentRow, withImages: boolean): Promise<NonNullable<DocumentData["signed"]>> {
  const out: NonNullable<DocumentData["signed"]> = {};
  const admin = adminDb();
  // The writer signs their own letter by writing it. Nobody else can edit it, so nobody else can put their signature on one.
  const { data: owner } = await admin.from("profiles").select("full_name, signature_asset_id").eq("id", row.owner_id).maybeSingle();
  if (owner?.signature_asset_id) {
    const image = withImages ? await ownSignature(owner.signature_asset_id) : undefined;
    if (image || !withImages) out.sender = { image, name: owner.full_name, on: "" };
  }
  if (row.status !== "approved" && row.status !== "issued") return out;
  const { data: steps } = await admin.from("approvals").select("role, acted_by, acted_by_name, acted_at, override")
    .eq("document_id", row.id).eq("round", row.round).eq("status", "approved").order("position");
  const ids = [...new Set((steps ?? []).flatMap((s) => (s.acted_by ? [s.acted_by] : [])))];
  if (!steps || !ids.length) return out;
  const { data: people } = await admin.from("people").select("id, name, profile_id, signature:assets!people_signature_asset_id_fkey(path, archived)").in("profile_id", ids).eq("active", true);
  for (const s of steps) {
    const person = people?.find((p) => p.profile_id === s.acted_by);
    let image: string | undefined;
    if (withImages && person?.signature && !person.signature.archived) {
      const { data } = await admin.storage.from("signatures").download(person.signature.path);
      if (data) image = `data:image/png;base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
    }
    const mark = { image, name: s.acted_by_name ?? "", on: day(s.acted_at!) };
    if (person) out[person.id] ??= mark;
    // A Super Admin standing in for a step didn't sign as that office.
    if (s.role && !s.override) out[`role:${s.role}`] ??= mark;
  }
  return out;
}

// Logos and letterheads never change under the same name, so a server that has read one keeps it.
const kept = new Map<string, Buffer>();
/** Every picture a finished document needs, read once on the server. */
export async function loadImages(d: DocumentData): Promise<Map<string, Buffer>> {
  const c = d.context;
  const brand = [c.letterhead, c.college_logo, ...placeMarks(d.layout, c)].flatMap((a) => (a ? [a.path] : []));
  const used = new Set(d.content.content.filter((n) => n.type === "photo").map((n) => String(n.attrs?.id)));
  const files = Object.entries(d.files).filter(([id]) => used.has(id)).map(([, f]) => f.path);
  return readFiles([...[...new Set(brand)].map((p) => ["brand", p] as const), ...files.map((p) => ["documents", p] as const)]);
}
export async function readFiles(list: (readonly ["brand" | "documents", string])[]): Promise<Map<string, Buffer>> {
  const admin = adminDb(), out = new Map<string, Buffer>();
  await Promise.all(list.map(async ([bucket, path]) => {
    const had = bucket === "brand" ? kept.get(path) : undefined;
    if (had) { out.set(path, had); return; }
    const { data } = await admin.storage.from(bucket).download(path);
    if (!data) return;
    const b = Buffer.from(await data.arrayBuffer());
    out.set(path, b);
    if (bucket === "brand") { if (kept.size >= 24) kept.delete(kept.keys().next().value!); kept.set(path, b); }
  }));
  return out;
}
export const dataUrls = (images: Map<string, Buffer>) =>
  new Map([...images].map(([p, b]) => [p, `data:image/${b[0] === 0xff ? "jpeg" : "png"};base64,${b.toString("base64")}`]));
