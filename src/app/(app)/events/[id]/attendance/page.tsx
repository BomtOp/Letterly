import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Attendance } from "@/components/attendance";
import { Empty } from "@/components/empty";
import { Head } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { addDays } from "@/lib/calendar";
import { isOpen } from "@/lib/door";
import { when } from "@/lib/event";
import { attendanceOf } from "@/lib/events";
import { requireMe } from "@/lib/session";
import { adminDb, db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";
import { mayCertify } from "@/lib/words";

export const metadata: Metadata = { title: "Attendance" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, me = await requireMe();
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: e } = await (await db()).from("events").select("id, name, starts_on, ends_on, club_id").eq("id", id).eq("owner_id", me.id).maybeSingle();
  if (!e) notFound();
  const back = <Link href={`/events/${id}`} className="mb-3 inline-block font-bold underline decoration-ready decoration-2 underline-offset-4">{e.name}</Link>;
  if (!mayCertify(me, e.club_id)) return <>{back}<Head title="Attendance" /><div className="panel"><Empty title="Attendance is taken by someone else" action={<Button asChild variant="solid"><Link href={`/events/${id}`}>Go to the event</Link></Button>}>Faculty can take it, and so can the head of the club holding the event. An administrator sets who that is under Settings, People.</Empty></div></>;
  const [list, { data: door }] = await Promise.all([attendanceOf(id), adminDb().from("event_doors").select("open_until").eq("event_id", id).maybeSingle()]), now = today();
  // The days it was held, and any other day somebody signed in on.
  const days = new Set(list.map((c) => c.day));
  if (e.starts_on) for (let d = e.starts_on, n = 0; d <= (e.ends_on ?? e.starts_on) && n < 60; d = addDays(d, 1), n++) days.add(d);
  if (!days.size || isOpen(door)) days.add(now);
  return <>{back}<Head title="Attendance" under={when(e) || undefined} /><Attendance event={{ id, name: e.name }} list={list} open={isOpen(door)} today={now} days={[...days].sort()} /></>;
}
