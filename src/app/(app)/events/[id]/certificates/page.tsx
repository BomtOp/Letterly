import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Certificates } from "@/components/certificates";
import { Empty } from "@/components/empty";
import { Head } from "@/components/shell";
import { Button } from "@/components/ui/button";
import type { Kind } from "@/lib/certificate";
import { certificateContext, checkSite, designLinks, readDesign, readSigners } from "@/lib/certificates";
import { whoCame } from "@/lib/attendance";
import { attendanceOf } from "@/lib/events";
import type { Student } from "@/lib/event";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { mayCertify } from "@/lib/words";

export const metadata: Metadata = { title: "Certificates" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, me = await requireMe();
  if (!z.uuid().safeParse(id).success) notFound();
  const s = await db(), [{ data: e }, { data: given }, { data: rows }] = await Promise.all([
    s.from("events").select("id, name, starts_on, ends_on, venue, students, signers, design_id, club_id, clubs(name)").eq("id", id).eq("owner_id", me.id).maybeSingle(),
    s.from("certificates").select("id, code, name, roll, kind, award, taken_back").eq("event_id", id).order("created_at", { ascending: false }).order("name").limit(1000), s.from("certificate_designs").select("*").order("created_at"),
  ]);
  if (!e) notFound();
  const designs = (rows ?? []).map(readDesign), h = await headers(), host = h.get("host") ?? "";
  const back = <Link href={`/events/${id}`} className="mb-3 inline-block font-bold underline decoration-ready decoration-2 underline-offset-4">{e.name}</Link>, go = <Button asChild variant="solid"><Link href={`/events/${id}`}>Go to the event</Link></Button>;
  if (!mayCertify(me, e.club_id)) return <>{back}<Head title="Certificates" /><div className="panel"><Empty title="Certificates come from someone else" action={go}>Faculty can give them, and so can the head of the club holding the event. An administrator sets who that is under Settings, People.</Empty></div></>;
  if (!e.starts_on) return <>{back}<Head title="Certificates" /><div className="panel"><Empty title="Add the date first" action={go}>Every certificate carries the date of its event.</Empty></div></>;
  const [context, links, list] = await Promise.all([certificateContext(me, e.club_id), designLinks(designs), attendanceOf(id)]);
  return <>{back}<Head toy="popper" title="Certificates" under="Pick a design, add the names, and print one for everybody. Each carries a code that proves it is real." />
    <Certificates event={{ id, name: e.name, starts_on: e.starts_on, ends_on: e.ends_on, venue: e.venue, club_name: e.clubs?.name ?? "" }} given={(given ?? []).map((g) => ({ id: g.id, code: g.code, name: g.name, roll: g.roll, kind: g.kind as Kind, award: g.award, off: g.taken_back }))}
      came={whoCame(list)} duty={e.students as unknown as Student[]} context={context} signers={readSigners(e.signers)} designs={designs} design={e.design_id} links={links} site={checkSite(`${host.startsWith("localhost") ? "http" : "https"}://${host}`)} /></>;
}
