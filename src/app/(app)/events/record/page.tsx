import type { Metadata } from "next";
import Link from "next/link";
import { Download, Printer } from "lucide-react";
import { Empty } from "@/components/empty";
import { RecordPick } from "@/components/record";
import { Head } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { money, when } from "@/lib/event";
import { spans, tally } from "@/lib/record";
import { clubYear } from "@/lib/records";
import { requireMe } from "@/lib/session";
import { today } from "@/lib/utils";

export const metadata: Metadata = { title: "Yearly record" };
export default async function Page({ searchParams }: { searchParams: Promise<{ club?: string; year?: string }> }) {
  const me = await requireMe(), ask = await searchParams, { span, club, events, everyone, college } = await clubYear(me, ask.club ?? me.club_id, ask.year), t = tally(events, today()), years = spans(today());
  const q = new URLSearchParams({ club: club?.id ?? "none", year: span.key }), n = (x: number) => x.toLocaleString("en-IN"), unfinished = t.over.filter((e) => e.attended === null || e.spent === null).length;
  return (
    <>
      <Link href="/events" className="mb-3 inline-block font-bold underline decoration-ready decoration-2 underline-offset-4">All events</Link>
      <Head title="Yearly record" under="Every event a club held in a year, who came and what it cost, in one PDF.">{t.over.length > 0 && <><Button asChild variant="lead"><a href={`/api/record?${q}`} download><Download aria-hidden />Download PDF</a></Button><Button asChild><a href={`/api/record?${q}&open`} target="_blank" rel="noreferrer"><Printer aria-hidden />Print</a></Button></>}</Head>
      <RecordPick club={club?.id ?? ""} year={span.key} clubs={college.clubs.map((c) => ({ value: c.id, label: c.name }))} years={(years.some((y) => y.key === span.key) ? years : [span, ...years]).map((y) => ({ value: y.key, label: y.label }))} />
      <p className="mb-6 max-w-[70ch] text-mute">{everyone ? `This has every ${club!.name} event, whoever wrote it down in letterly.` : `This has only the events you wrote down yourself.${club ? " The club's head and the college office see all of them." : ""}`}{t.coming ? ` ${t.coming === 1 ? "One event isn't" : `${t.coming} events aren't`} over yet, and ${t.coming === 1 ? "is" : "are"} left out.` : ""}</p>
      {t.over.length ? <>
        <dl className="panel mb-6 grid divide-line max-sm:divide-y sm:grid-cols-3 sm:divide-x">{[["Events held", n(t.over.length), ""], ["People who attended", n(t.attended), t.noCount.length ? `${t.noCount.length} not noted yet` : ""], ["Amount spent", money(t.spent), t.noCost.length ? `${t.noCost.length} not noted yet` : ""]].map(([k, v, more]) => <div key={k} className="px-6 py-5"><dt className="text-sm font-bold text-mute">{k}</dt><dd className="tnum mt-1 text-[28px] font-extrabold leading-tight">{v}</dd>{more && <dd className="text-sm text-mute">{more}</dd>}</div>)}</dl>
        {unfinished > 0 && <p className="mb-6 rounded-control border-2 border-ink bg-field-say p-3 text-sm font-semibold">{unfinished === 1 ? "One event is" : `${unfinished} events are`} missing a headcount or what was spent. The PDF says so, and leaves the gap out of the totals. Open an event of yours to fill it in under Afterwards.</p>}
        <ul className="panel divide-y divide-line overflow-hidden">{t.over.map((e) => (
          <li key={e.id} className="relative flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-4 hover:bg-sand-soft">
            <div className="min-w-0 flex-1 basis-60">{e.mine ? <Link href={`/events/${e.id}`} className="block truncate font-semibold after:absolute after:inset-0">{e.name}</Link> : <p className="truncate font-semibold">{e.name}</p>}<p className="truncate text-sm text-mute">{[when(e), e.venue, e.mine ? "" : `by ${e.written_by}`].filter(Boolean).join(", ")}</p></div>
            <p className="tnum text-sm font-semibold sm:w-36 sm:text-right">{e.attended !== null ? `${n(e.attended)} came` : <span className="text-mute">No headcount</span>}</p><p className="tnum text-sm font-semibold sm:w-32 sm:text-right">{e.spent !== null ? money(e.spent) : <span className="text-mute">Cost not noted</span>}</p>
          </li>))}</ul>
      </> : <div className="panel"><Empty who="club" title="Nothing here yet">No {club ? `${club.name} ` : ""}event in this year is over yet.</Empty></div>}
    </>
  );
}
