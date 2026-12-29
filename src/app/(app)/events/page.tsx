import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck, CalendarDays } from "lucide-react";
import { Empty } from "@/components/empty";
import { EventAsk, EventRowLink, NewEvent } from "@/components/events";
import { Head } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { lastDay, when } from "@/lib/event";
import { aiReady } from "@/lib/helpers";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";
export const metadata: Metadata = { title: "Events" };
export default async function Page() {
  const me = await requireMe(), ai = aiReady(), now = today();
  const { data } = await (await db()).from("events").select("id, name, starts_on, ends_on, venue, documents(id)").eq("owner_id", me.id).order("starts_on", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false });
  const all = (data ?? []).map((e) => ({ id: e.id, name: e.name, last: lastDay(e), under: [when(e) || "No date yet", e.venue].filter(Boolean).join(", "), papers: `${e.documents.length} ${e.documents.length === 1 ? "paper" : "papers"}` }));
  const coming = all.filter((e) => !e.last || e.last >= now), past = all.filter((e) => e.last && e.last < now);
  // The nearest is the one being worked on.
  coming.sort((a, b) => (a.last ?? "9999").localeCompare(b.last ?? "9999"));
  return (
    <>
      <Head toy="popper" title="Events" under="Say it once. The letter, the on-duty list, the budget and the report are written from the same facts, and follow when they change."><Button asChild><Link href="/events/calendar"><CalendarDays aria-hidden />Calendar</Link></Button><Button asChild><Link href="/events/record"><BookOpenCheck aria-hidden />Yearly record</Link></Button><NewEvent club={me.club_id} lead={!ai} /></Head>
      {ai && <div className="mb-11"><EventAsk /></div>}
      {!all.length && <div className="panel"><Empty who="club" title="No events yet">Start one above, and its papers will be kept together here.</Empty></div>}
      {([["Coming up", coming], ["Over", past]] as const).map(([name, list]) => list.length > 0 && <section key={name} className="mb-10"><h2 className="tape mb-4">{name}</h2><ul className="panel divide-y divide-line overflow-hidden">{list.map((e) => <EventRowLink key={e.id} e={e} />)}</ul></section>)}
    </>
  );
}
