import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Database } from "./database.types";
import { db } from "./supabase/server";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export const getMe = cache(async (): Promise<Profile | null> => {
  const supabase = await db();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return null;
  const { data: me } = await supabase.from("profiles").select("*").eq("id", data.claims.sub).maybeSingle();
  return me;
});

export async function requireMe(): Promise<Profile> {
  const me = await getMe();
  if (!me) redirect("/signin");
  if (!me.active) redirect("/signin?closed=1");
  return me;
}
