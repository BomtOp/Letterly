import "server-only";
import { mergeLayout } from "@/engine/layout";
import type { Context } from "@/engine/types";
import { readItems, type Certificate, type Design, type Kind, type Signer } from "./certificate";
import { contextFor } from "./context";
import type { Database } from "./database.types";
import { getCollege } from "./library";
import type { Profile } from "./session";
import { adminDb } from "./supabase/server";

type T = Database["public"]["Tables"];
export const readSigners = (x: unknown): Signer[] => (Array.isArray(x) ? x : []).slice(0, 3).map((s) => ({ post: String(s?.post ?? "").slice(0, 80), name: String(s?.name ?? "").slice(0, 80) }));
export const readDesign = (d: T["certificate_designs"]["Row"]): Design => { const page = { width: Number(d.width), height: Number(d.height) }; return { id: d.id, name: d.name, path: d.path, ...page, items: readItems(d.items, page) }; };
export const readCertificate = (c: T["certificates"]["Row"]): Certificate => ({ code: c.code, name: c.name, roll: c.roll, kind: c.kind as Kind, award: c.award, event_name: c.event_name, starts_on: c.starts_on, ends_on: c.ends_on, venue: c.venue, club_name: c.club_name });
/** The college's banner and the logos letterly's own design carries. */
export async function certificateContext(me: Profile, club: string | null): Promise<Context> {
  const c = await getCollege(), layout = mergeLayout(c.letterheads.find((l) => l.is_default)?.layout);
  const full = contextFor(c, me, layout, { department_id: me.department_id ?? c.clubs.find((x) => x.id === club)?.department_id, club_id: club });
  return { institution: full.institution, letterhead: full.letterhead, club: full.club, department: full.department };
}
export async function designLinks(list: Design[]): Promise<Record<string, string>> {
  if (!list.length) return {};
  const { data } = await adminDb().storage.from("documents").createSignedUrls(list.map((d) => d.path), 60 * 60 * 6);
  return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
}
/** Letterly's own address, for what is printed or scanned. */
export const siteAt = (from?: string) => (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : from ?? "")).replace(/\/$/, "");
/** The address printed beside a code. */
export const checkSite = (from?: string) => `${siteAt(from)}/certificate`;
