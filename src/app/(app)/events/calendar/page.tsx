import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { Empty } from "@/components/empty";
import { Head } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { longDate } from "@/engine/fields";
import { addMonths, clashing, onDay, readMonth, weeks, type OnCalendar } from "@/lib/calendar";
import { hours, when } from "@/lib/event";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { cn, today } from "@/lib/utils";
import { isMember } from "@/lib/words";

export const metadata: Metadata = { title: "Calendar" };
const MONTH = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
const named = (m: string) => MONTH.format(new Date(`${m}-01T00:00:00Z`));
export default async function Page({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const me = await requireMe(), now = today(), month = readMonth((await searchParams).m, now), grid = weeks(month);
  const { data, error } = await (await db()).rpc("calendar_between", { p_from: grid[0][0], p_to: grid.at(-1)![6] });
  if (error) throw new Error(error.message);
  const all = (data ?? []) as OnCalendar[], twice = clashing(all), listed = all.filter((e) => e.starts_on < `${addMonths(month, 1)}-01` && (e.ends_on ?? e.starts_on) >= `${month}-01`);
  const said = (e: OnCalendar) => [when(e), hours(e), e.venue, e.club, e.mine ? "yours" : `by ${e.written_by}`].filter(Boolean).join(", ");
  return (
    <>
      <Link href="/events" className="mb-3 inline-block font-bold underline decoration-ready decoration-2 underline-offset-4">All events</Link>
      <Head toy="popper" title={named(month)} under={isMember(me.role) ? "Your own events. An administrator can give you a role that sees the whole college's." : "Everything the clubs have planned, so that two of them don't book the same hall."}>
        <Button asChild size="icon"><Link href={`/events/calendar?m=${addMonths(month, -1)}`} aria-label={named(addMonths(month, -1))}><ChevronLeft aria-hidden /></Link></Button>{month !== now.slice(0, 7) && <Button asChild><Link href="/events/calendar">This month</Link></Button>}<Button asChild size="icon"><Link href={`/events/calendar?m=${addMonths(month, 1)}`} aria-label={named(addMonths(month, 1))}><ChevronRight aria-hidden /></Link></Button>
      </Head>
      <div className="panel mb-8 overflow-hidden max-md:hidden"><table className="w-full table-fixed border-collapse"><caption className="sr-only">{named(month)}</caption>
        <thead><tr>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <th key={d} scope="col" className="border-b-2 border-ink bg-sand-soft px-2.5 py-2 text-left text-sm font-bold">{d}</th>)}</tr></thead>
        <tbody>{grid.map((w) => <tr key={w[0]}>{w.map((d, i) => { const on = onDay(all, d); return (
          <td key={d} className={cn("h-28 border-line p-1.5 align-top", i && "border-l", w !== grid[0] && "border-t", !d.startsWith(month) && "bg-sunk")}>
            <span aria-current={d === now ? "date" : undefined} className={cn("tnum grid size-7 place-items-center text-sm font-bold", d === now ? "rounded-full border-2 border-ink bg-sand" : !d.startsWith(month) && "text-mute")}><span aria-hidden>{Number(d.slice(8))}</span><span className="sr-only">{longDate(d)}</span></span>
            <ul className="mt-1 grid grid-cols-[minmax(0,1fr)] gap-1">{on.slice(0, 3).map((e) => { const look = cn("block truncate rounded-[8px] border-[1.5px] border-ink px-1.5 py-0.5 text-[13px] font-semibold", twice.has(e.id) ? "bg-trouble" : e.mine ? "bg-sand" : "bg-surface"), text = <>{twice.has(e.id) && <TriangleAlert aria-label="Same place and time as another:" className="mr-1 inline size-3 -translate-y-px" />}{e.name}</>; return <li key={e.id} title={`${e.name}: ${said(e)}`}>{e.mine ? <Link href={`/events/${e.id}`} className={look}>{text}</Link> : <span className={look}>{text}</span>}</li>; })}{on.length > 3 && <li className="px-1.5 text-[13px] font-semibold text-mute">{on.length - 3} more, below</li>}</ul>
          </td>); })}</tr>)}</tbody></table></div>
      {listed.length ? <ul className="panel divide-y divide-line overflow-hidden" aria-label="Events this month">{listed.map((e) => (
        <li key={e.id} className="relative px-5 py-4 hover:bg-sand-soft">{e.mine ? <Link href={`/events/${e.id}`} className="font-semibold [overflow-wrap:anywhere] after:absolute after:inset-0">{e.name}</Link> : <p className="font-semibold [overflow-wrap:anywhere]">{e.name}</p>}<p className="text-sm text-mute [overflow-wrap:anywhere]">{said(e)}</p>{twice.has(e.id) && <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-danger"><TriangleAlert aria-hidden className="size-4" />Another event may be in the same place at this time</p>}</li>))}</ul>
        : <div className="panel"><Empty who="club" title="Nothing planned">No event has a date in {named(month)} yet.</Empty></div>}
    </>
  );
}
