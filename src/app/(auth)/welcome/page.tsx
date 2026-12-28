import type { Metadata } from "next";
import { ProfileForm } from "@/components/auth-forms";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
export const metadata: Metadata = { title: "Welcome" };
export default async function Page() {
  const me = await requireMe();
  const { data } = await (await db()).from("departments").select("id, name").order("name");
  return <ProfileForm first start={me} departments={data ?? []} hasSignature={!!me.signature_asset_id} student={me.role === "student" || me.role === "club_head"} member={me.role === "member"} />;
}
