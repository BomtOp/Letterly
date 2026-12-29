import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SettingsView, type Chain } from "@/components/settings";
import { Head } from "@/components/shell";
import { getCollege } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { isOffice } from "@/lib/words";
export const metadata: Metadata = { title: "Settings" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const me = await requireMe();
  if (!isOffice(me.role)) notFound();
  const s = await db();
  const { tab } = await searchParams;
  const [college, { data: chains }, { data: accounts }] = await Promise.all([getCollege(), s.from("approval_chains").select("*").order("is_default", { ascending: false }).order("name"), s.from("profiles").select("*").order("active", { ascending: false }).order("full_name")]);
  return <><Head toy="gear" title="Settings" under="The college, its departments and clubs, who approves what, and who can sign in." /><SettingsView tab={(["departments", "routes", "people"] as const).find((t) => t === tab) ?? "college"} college={college} chains={(chains ?? []) as unknown as Chain[]} accounts={accounts ?? []} me={me} /></>;
}
