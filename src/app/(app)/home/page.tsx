import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { AskBox } from "@/components/ai";
import { DocRow } from "@/components/doc/rows";
import { StartCard } from "@/components/doc/start";
import { ReportsDue } from "@/components/events";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { Doodle } from "@/components/doodle";
import { Lively } from "@/components/lively";
import { TodaysThrows } from "@/components/play";
import { Person } from "@/components/person";
import { Squiggle } from "@/components/squiggle";
import { StatusMark } from "@/components/status";
import { aiReady } from "@/lib/ai";
import { reportsDue } from "@/lib/events";
import { getCollege, getTemplates, profileNames, templateCard } from "@/lib/library";
import { lacking, signature } from "@/lib/personal";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { ago } from "@/lib/utils";
import { isMember, isOffice, STATUSES, type Status } from "@/lib/words";

export const metadata: Metadata = { title: "Home" };

export default async function Home() {
  const me = await requireMe();
  const s = await db();
  const [c, templates, { data: mine }, { data: reviews }, { data: statuses }, { data: used }, due] = await Promise.all([
    getCollege(), getTemplates(), s.from("documents").select("id, title, status, category, updated_at, ref_no, signed_copies(id)").eq("owner_id", me.id).order("updated_at", { ascending: false }).limit(6),
    s.rpc("my_reviews"), s.from("documents").select("status").eq("owner_id", me.id),
    s.from("documents").select("template_id").eq("owner_id", me.id).order("created_at", { ascending: false }).limit(40), reportsDue(me.id),
  ]);
  const can = templates.filter((t) => t.allowed_roles.includes(me.role));
  const recent = [...new Set((used ?? []).map((u) => u.template_id))].flatMap((id) => can.find((t) => t.id === id) ?? []);
  const picks = [...new Set([...can.filter((t) => t.pinned), ...recent, ...can])].slice(0, 4);
  const count = (x: Status) => (statuses ?? []).filter((d) => d.status === x).length;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const first = me.full_name.replace(/^(dr|prof|mr|mrs|ms|sri|smt)\.?\s+/i, "").split(" ")[0];
  const owners = reviews?.length ? await profileNames(reviews.map((r) => r.owner_id)) : {};

  let setup: { done: boolean; label: string; href: string }[] = [];
  if (me.role === "super_admin") {
    const { count: reviewers } = await s.from("profiles").select("id", { count: "exact", head: true }).in("role", ["hod", "management"]).eq("active", true);
    setup = [
      { done: !!c.institution.name, label: "Add your college's name and address", href: "/settings" },
      { done: !!c.institution.letterhead_asset_id, label: "Upload the official letterhead", href: "/brand" },
      { done: !!c.departments.length, label: "Add departments and clubs", href: "/settings?tab=departments" },
      { done: !!reviewers, label: "Give your HODs and management their roles", href: "/settings?tab=people" },
    ];
  }
  const left = setup.filter((x) => !x.done);

  return (
    <>
      <Lively role="group" aria-label="Today" className="panel halftone relative mb-6 min-h-56 overflow-hidden !bg-field-sand px-6 pb-8 pt-7 sm:px-9">
        <p className="relative font-bold">{hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}, {first}</p>
        <h1 className="shout relative mt-2.5 max-w-[11ch] text-[clamp(2.6rem,6.4vw,4.4rem)] max-sm:max-w-[8ch]">{reviews?.length ? `${reviews.length} ${reviews.length === 1 ? "letter needs" : "letters need"} your yes` : count("rejected") ? "A letter needs changes" : "What are you writing today?"}</h1>
        <Squiggle className="relative mt-4 w-24 text-trouble" />
        <Person who={me.role === "student" ? "hod" : "student"} holding says="Need a hand?" className="!absolute bottom-3 right-56 w-31 max-lg:hidden" />
        <Person who={me.role === "student" ? "student" : me.role === "hod" || me.role === "faculty" ? "hod" : me.role === "club_head" ? "club" : "principal"} wave says="Let's write!" late={90} className="!absolute bottom-3 right-4 w-31 sm:right-14 sm:w-37" />
        <Doodle of="plane" depth={26} late={160} className="right-[25rem] top-6 w-15 max-xl:hidden" /><Doodle of="spark" depth={12} late={260} className="right-5 top-5 w-11 max-sm:hidden" /><Doodle of="pen" depth={18} late={340} className="bottom-6 right-[27rem] w-14 max-xl:hidden" />
      </Lively>

      {aiReady() && <div className="mb-11"><AskBox as={signature(me, { department: c.departments.find((d) => d.id === me.department_id)?.name, club: c.clubs.find((x) => x.id === me.club_id)?.name })} lacks={lacking(me)} /></div>}

      {!!statuses?.length && !isMember(me.role) && (
        <ul className="mb-11 grid grid-cols-2 gap-4 lg:grid-cols-4">{(["draft", "under_review", "approved", "issued"] as const).map((x) => (
          <li key={x}><Link href={`/documents?status=${x}`} className="panel flex items-center gap-3.5 px-4 py-3.5 shadow-press transition-transform duration-90 hover:bg-sand-soft active:translate-1 active:shadow-none">
            <StatusMark status={x} className="size-9" /><span><b className="block font-loud text-[32px] font-normal leading-none">{x === "under_review" ? count("submitted") + count("under_review") : count(x)}</b><span className="text-sm font-semibold text-mute">{x === "under_review" ? "In review" : x === "draft" ? "Drafts" : STATUSES[x]}</span></span>
          </Link></li>
        ))}</ul>
      )}

      {left.length > 0 && (
        <section className="panel mb-11 p-6">
          <h2 className="text-[25px]">Set up letterly for your college</h2>
          <ol className="mt-3 grid gap-x-8 sm:grid-cols-2">
            {setup.map((x) => (
              <li key={x.href}><Link href={x.href} className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2.5 hover:bg-sand-soft">
                <span className={x.done ? "grid size-5.5 place-items-center rounded-full border-2 border-ink bg-ready" : "size-5.5 rounded-full border-2 border-dashed border-ink"}>{x.done && <Check className="size-3.5" strokeWidth={3} />}</span>
                <span className={x.done ? "text-mute" : "font-semibold"}>{x.label}</span>{!x.done && <ChevronRight className="ml-auto size-4 text-mute" />}
              </Link></li>
            ))}
          </ol>
        </section>
      )}

      {!!reviews?.length && (
        <section className="mb-10">
          <h2 className="tape mb-4">Waiting for you</h2>
          <ul className="panel divide-y divide-line overflow-hidden">
            {reviews.slice(0, 4).map((r) => (
              <li key={r.id} className="relative flex items-center gap-4 px-5 py-4 hover:bg-sand-soft">
                <StatusMark status={r.status} className="size-5" />
                <div className="min-w-0 flex-1"><Link href={`/documents/${r.id}`} className="block truncate font-semibold after:absolute after:inset-0">{r.title}</Link><p className="truncate text-sm text-mute">{owners[r.owner_id]}, sent {ago(r.submitted_at ?? r.updated_at)}</p></div>
                <ChevronRight className="size-4.5 text-mute" />
              </li>
            ))}
          </ul>
          {reviews.length > 4 && <Link href="/approvals" className="mt-3 inline-block font-bold underline decoration-ready decoration-2 underline-offset-4">See all {reviews.length}</Link>}
        </section>
      )}

      <ReportsDue list={due} />

      <section className="mb-11">
        <div className="mb-4 flex items-center justify-between"><h2 className="tape">{aiReady() ? "Or pick a template" : "Start something"}</h2><Link href="/documents/new" className="font-bold underline decoration-ready decoration-2 underline-offset-4">All templates</Link></div>
        <div className="tints grid grid-cols-2 gap-5 lg:grid-cols-4">{picks.map((t) => <StartCard key={t.id} id={t.id} name={t.name} data={templateCard(t, c, me)} />)}</div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="tape">Your documents</h2>
        </div>
        <div className="panel overflow-hidden">
          {mine?.length ? <ul className="divide-y divide-line">{mine.map((d) => <DocRow key={d.id} d={{ ...d, signed: d.signed_copies.length > 0 }} />)}</ul>
            : <Empty title="Your first letter starts here" action={<Button asChild><Link href="/documents/new">Choose a template</Link></Button>}>{isOffice(me.role) ? "Circulars, orders and letters you write will be listed here." : isMember(me.role) ? "Pick a template, answer a few questions, and download it." : "Pick a template, answer a few questions, and send it for approval."}</Empty>}
        </div>
        {(statuses?.length ?? 0) > 6 && <Link href="/documents" className="mt-3 inline-block font-bold underline decoration-ready decoration-2 underline-offset-4">See all {statuses!.length}</Link>}
      </section>

      <TodaysThrows />
    </>
  );
}
