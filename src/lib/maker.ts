import "server-only";
import { unstable_cache } from "next/cache";
import { assetRef } from "./context";
import { brandUrl, small } from "./assets";
import { adminDb } from "./supabase/server";

export type Maker = { name: string; club: string | null; department: string | null };
/**
 * Who built this: the name of the first Super Admin, and nothing else about them, because the front page is public.
 */
export const getMaker = unstable_cache(async (): Promise<Maker | null> => {
  const s = adminDb();
  const [{ data: p }, { data: club }, { data: dep }, { data: assets }] = await Promise.all([
    s.from("profiles").select("full_name").eq("role", "super_admin").eq("active", true).order("created_at").limit(1).maybeSingle(),
    s.from("clubs").select("logo_asset_id").eq("code", "BYTE").maybeSingle(), s.from("departments").select("logo_asset_id").eq("code", "CSE").maybeSingle(),
    s.from("assets").select("*").eq("bucket", "brand").eq("archived", false),
  ]);
  if (!p?.full_name) return null;
  const logo = (id: string | null | undefined) => { const a = assetRef(assets?.find((x) => x.id === id)); return a && small(brandUrl(a.path), 640); };
  return { name: p.full_name, club: logo(club?.logo_asset_id), department: logo(dep?.logo_asset_id) };
}, ["maker-2"], { revalidate: 60 });
