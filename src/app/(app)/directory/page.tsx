import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Directory } from "@/components/directory";
import { Head } from "@/components/shell";
import { getCollege, getPeople, photoLinks } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { isMember, isOffice } from "@/lib/words";
export const metadata: Metadata = { title: "Directory" };
export default async function Page() {
  const me = await requireMe();
  if (isMember(me.role)) notFound();
  const office = isOffice(me.role);
  const [college, people, accounts] = await Promise.all([getCollege(), getPeople(), office ? db().then((s) => s.from("profiles").select("id, full_name, email").eq("active", true).order("full_name")) : null]);
  return <><Head toy="bell" title="Directory" under="The people your letters are addressed to, and signed by." /><Directory people={people} photos={await photoLinks(people.map((p) => p.photo_asset_id))} college={college} office={office} accounts={accounts?.data ?? []} /></>;
}
