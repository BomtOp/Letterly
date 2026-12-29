import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { EventForm, type PaperRow } from "@/components/events";
import { Head } from "@/components/shell";
import { addDays } from "@/lib/calendar";
import { when } from "@/lib/event";
import { facts } from "@/lib/events";
import { getCollege } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";
import { isMember, mayCertify } from "@/lib/words";
type Props = { params: Promise<{ id: string }> };
const load = cache(async (id: string) => {
  if (!z.uuid().safeParse(id).success) return null;
  const me = await requireMe();
  return (await (await db()).from("events").select("*, documents(id, paper, title, status, updated_at)").eq("id", id).eq("owner_id", me.id).maybeSingle()).data;
});
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: (await load((await params).id))?.name ?? "Event" }; }
export default async function Page({ params }: Props) {
  const e = await load((await params).id);
  if (!e) notFound();
  const me = await requireMe(), c = await getCollege(), f = facts(e);
  const given = mayCertify(me, e.club_id) ? (await (await db()).from("certificates").select("id", { count: "exact", head: true }).eq("event_id", e.id).eq("taken_back", false)).count ?? 0 : null;
  const s = await db(), now = today();
  const [{ data: near }, { data: list }] = await Promise.all([s.rpc("calendar_between", { p_from: addDays(now, -180), p_to: addDays(now, 180) }), s.from("attendance").select("id").eq("event_id", e.id).limit(1)]);
  const venues = [...new Map((near ?? []).filter((x) => x.venue.trim() && x.id !== e.id).map((x) => [x.venue.trim().toLowerCase(), x.venue.trim()])).values()].sort().slice(0, 60);
  return <><Link href="/events" className="mb-3 inline-block font-bold underline decoration-ready decoration-2 underline-offset-4">All events</Link><Head title={e.name} under={[when(f), f.venue].filter(Boolean).join(", ") || "Add the date and the venue, and its papers fill themselves in."} /><EventForm id={e.id} start={f} papers={e.documents as PaperRow[]} clubs={c.clubs.map((x) => ({ id: x.id, name: x.name }))} today={today()} noReport={e.no_report} given={given} venues={venues} came={list?.length ? e.attended : null} shared={isMember(me.role) ? null : e.on_calendar} /></>;
}
