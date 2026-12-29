import "server-only";
import { cache } from "react";
import { cleanContent } from "@/engine/clean";
import { exampleLayout, mergeLayout } from "@/engine/layout";
import type { DocumentData, TemplateField } from "@/engine/types";
import { contextFor, type College } from "./context";
import type { Database } from "./database.types";
import type { Profile } from "./session";
import { adminDb, db } from "./supabase/server";
import { today } from "./utils";

export type Template = Database["public"]["Tables"]["templates"]["Row"];

/** The college's own details, read once for each request. */
export const getCollege = cache(async (): Promise<College> => {
  const s = await db();
  const [i, departments, clubs, letterheads, assets] = await Promise.all([
    s.from("institution").select("*").single(), s.from("departments").select("*").order("name"), s.from("clubs").select("*").order("name"),
    s.from("letterheads").select("*").order("is_default", { ascending: false }).order("name"), s.from("assets").select("*").eq("archived", false).eq("bucket", "brand").order("created_at"),
  ]);
  return { institution: i.data!, departments: departments.data ?? [], clubs: clubs.data ?? [], letterheads: letterheads.data ?? [], assets: assets.data ?? [] };
});
export const getPeople = cache(async () => (await (await db()).from("people").select("*").eq("active", true).order("name")).data ?? []);
/** What people can start from. An event's own papers are made on its page instead. */
export const getTemplates = cache(async () => (await (await db()).from("templates").select("*").eq("archived", false).is("paper", null).order("pinned").order("collection").order("name")).data ?? []);

/** A template as it would look the moment this person starts writing with it. */
export function templateData(t: Template, c: College, me: Profile): DocumentData {
  const head = c.letterheads.find((l) => (t.letterhead_id ? l.id === t.letterhead_id : l.is_default));
  const layout = mergeLayout(head?.layout, t.layout);
  return {
    title: t.name, content: cleanContent(t.content), fields: t.fields as unknown as TemplateField[], values: {}, layout, date: today(), ref: null, files: {},
    context: contextFor(c, me, layout, { department_id: t.department_id ?? me.department_id, club_id: t.club_id ?? me.club_id }),
  };
}

/** Whose logos the examples carry: letterly is made for Byte Club and the Department of CSE. */
export const exampleUnits = (c: College) => ({ department_id: c.departments.find((d) => d.code === "CSE" && d.logo_asset_id)?.id, club_id: c.clubs.find((d) => d.code === "BYTE" && d.logo_asset_id)?.id });
/** The same template as a picture on a card. Only the picture carries the example logos: the letter that opens has the writer's own. */
export function templateCard(t: Template, c: College, me: Profile): DocumentData {
  const d = templateData(t, c, me), eg = exampleUnits(c), layout = exampleLayout(d.layout);
  return { ...d, layout, context: contextFor(c, me, layout, { department_id: t.department_id ?? eg.department_id ?? me.department_id, club_id: t.club_id ?? eg.club_id ?? me.club_id }) };
}

/** Short-lived links to directory photographs. */
export async function photoLinks(ids: (string | null)[]): Promise<Record<string, string>> {
  const want = [...new Set(ids.filter((x): x is string => !!x))];
  if (!want.length) return {};
  const { data: assets } = await (await db()).from("assets").select("id, path").in("id", want).eq("bucket", "people");
  if (!assets?.length) return {};
  const { data } = await adminDb().storage.from("people").createSignedUrls(assets.map((a) => a.path), 60 * 60 * 12);
  return Object.fromEntries((data ?? []).flatMap((d) => { const a = assets.find((x) => x.path === d.path); return a && d.signedUrl ? [[a.id, d.signedUrl]] : []; }));
}
/** Names only. Everyone who may open a document may know who wrote it. */
export async function profileNames(ids: (string | null)[]): Promise<Record<string, string>> {
  const want = [...new Set(ids.filter((x): x is string => !!x))];
  if (!want.length) return {};
  const { data } = await adminDb().from("profiles").select("id, full_name").in("id", want);
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name]));
}
