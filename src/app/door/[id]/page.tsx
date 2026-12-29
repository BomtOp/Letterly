import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { DoorScreen } from "@/components/attendance";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { mayCertify } from "@/lib/words";
export const metadata: Metadata = { title: "Sign in here" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, me = await requireMe();
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: e } = await (await db()).from("events").select("id, name, club_id, clubs(name)").eq("id", id).eq("owner_id", me.id).maybeSingle();
  if (!e || !mayCertify(me, e.club_id)) notFound();
  return <DoorScreen id={e.id} name={e.name} club={e.clubs?.name ?? ""} />;
}
