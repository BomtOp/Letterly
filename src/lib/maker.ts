import "server-only";
import { unstable_cache } from "next/cache";
import { assetRef } from "./context";
import { brandUrl, small } from "./assets";
import { adminDb } from "./supabase/server";

export type Maker = { name: string; about: string[]; club: string | null; department: string | null };
/**
 * Who built this: the first Super Admin, in their own words from Your details. This is on the public front page,
 * so it never carries a roll number, a phone number or an email address.
 */
export const getMaker = unstable_cache(async (): Promise<Maker | null> => {
  const s = adminDb();
  const [{ data: p }, { data: club }, { data: dep }, { data: assets }] = await Promise.all([
    s.from("profiles").select("full_name, designation, year_section").eq("role", "super_admin").eq("active", true).order("created_at").limit(1).maybeSingle(),
    s.from("clubs").select("logo_asset_id").eq("code", "BYTE").maybeSingle(), s.from("departments").select("logo_asset_id").eq("code", "CSE").maybeSingle(),
    s.from("assets").select("*").eq("bucket", "brand").eq("archived", false),
  ]);
  if (!p?.full_name) return null;
  const logo = (id: string | null | undefined) => { const a = assetRef(assets?.find((x) => x.id === id)); return a && small(brandUrl(a.path), 640); };
  return { name: p.full_name, about: [p.designation, p.year_section].filter(Boolean), club: logo(club?.logo_asset_id), department: logo(dep?.logo_asset_id) };
}, ["maker"], { revalidate: 60 });
