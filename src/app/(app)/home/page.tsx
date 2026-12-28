import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { DocRow } from "@/components/doc/rows";
import { StartCard } from "@/components/doc/start";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { StatusMark } from "@/components/status";
import { getCollege, getTemplates, profileNames, templateData } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { ago } from "@/lib/utils";
import { isOffice, STATUSES, type Status } from "@/lib/words";

export const metadata: Metadata = { title: "Home" };
const FOR: Record<string, string[]> = {
  student: ["leave-letter", "on-duty-request", "bonafide-request", "permission-letter"], club_head: ["event-proposal", "event-permission", "sponsorship-request", "event-report"],
  faculty: ["on-duty-request", "event-report", "meeting-notice", "department-letter"], hod: ["official-circular", "meeting-notice", "department-letter", "bonafide-certificate"],
};

export default async function Home() {
  const me = await requireMe();
  const s = await db();
  const [c, templates, { data: mine }, { data: reviews }, { data: statuses }] = await Promise.all([
    getCollege(), getTemplates(), s.from("documents").select("id, title, status, category, updated_at, ref_no, signed_copies(id)").eq("owner_id", me.id).order("updated_at", { ascending: false }).limit(6),
    s.rpc("my_reviews"), s.from("documents").select("status").eq("owner_id", me.id),
  ]);
  const can = templates.filter((t) => t.allowed_roles.includes(me.role));
  const { data: used } = await s.from("documents").select("template_id").eq("owner_id", me.id).order("created_at", { ascending: false }).limit(40);
  const recent = [...new Set((used ?? []).map((u) => u.template_id))].flatMap((id) => can.find((t) => t.id === id) ?? []);
  const picks = [...new Set([...recent, ...(FOR[me.role] ?? FOR.hod).flatMap((slug) => can.find((t) => t.slug === slug) ?? []), ...can])].slice(0, 4);
  const count = (x: Status) => (statuses ?? []).filter((d) => d.status === x).length;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  const first = me.full_name.replace(/^(dr|prof|mr|mrs|ms|sri|smt)\.?\s+/i, "").split(" ")[0];
  const owners = reviews?.length ? await profileNames(reviews.map((r) => r.owner_id)) : {};

  let setup: { done: boolean; label: string; href: string }[] = [];
  if (me.role === "super_admin") {
    const [{ count: people }, { count: reviewers }] = await Promise.all([
      s.from("people").select("id", { count: "exact", head: true }).eq("active", true), s.from("profiles").select("id", { count: "exact", head: true }).in("role", ["hod", "management"]).eq("active", true)]);
    setup = [
      { done: !!c.institution.name, label: "Add your college's name and address", href: "/settings" },
      { done: !!c.institution.letterhead_asset_id, label: "Upload the official letterhead", href: "/brand" },
      { done: !!c.departments.length, label: "Add departments and clubs", href: "/settings?tab=departments" },
      { done: !!people, label: "Add the people letters are addressed to", href: "/directory" },
      { done: !!reviewers, label: "Give your HODs and management their roles", href: "/settings?tab=people" },
    ];
  }
  const left = setup.filter((x) => !x.done);

  return (
    <>
      <h1 className="text-[32px] sm:text-[36px]">{hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}, {first}</h1>
      <p className="mb-9 mt-1.5 text-mute">{reviews?.length ? `${reviews.length} ${reviews.length === 1 ? "document is" : "documents are"} waiting for your review.` : count("rejected") ? "One of your documents needs changes before it can go on." : "What are you writing today?"}</p>

      {left.length > 0 && (
        <section className="panel mb-10 p-6">
          <h2 className="text-lg">Set up letterly for your college</h2>
          <ol className="mt-3 grid gap-x-8 sm:grid-cols-2">
            {setup.map((x) => (
              <li key={x.href}><Link href={x.href} className="-mx-2 flex items-center gap-3 rounded-control px-2 py-2.5 hover:bg-ground">
                <span className={x.done ? "grid size-5.5 place-items-center rounded-full bg-ink text-white" : "size-5.5 rounded-full border-[1.5px] border-dashed border-mute"}>{x.done && <Check className="size-3.5" strokeWidth={3} />}</span>
                <span className={x.done ? "text-mute" : "font-semibold"}>{x.label}</span>{!x.done && <ChevronRight className="ml-auto size-4 text-mute" />}
              </Link></li>
            ))}
          </ol>
        </section>
      )}

      {!!reviews?.length && (
        <section className="mb-10">
          <h2 className="mb-3.5 text-xl">Waiting for you</h2>
          <ul className="panel divide-y divide-line overflow-hidden">
            {reviews.slice(0, 4).map((r) => (
              <li key={r.id} className="relative flex items-center gap-4 px-5 py-4 hover:bg-ground">
                <StatusMark status={r.status} className="size-5" />
                <div className="min-w-0 flex-1"><Link href={`/documents/${r.id}`} className="block truncate font-semibold after:absolute after:inset-0">{r.title}</Link><p className="truncate text-sm text-mute">{owners[r.owner_id]}, sent {ago(r.submitted_at ?? r.updated_at)}</p></div>
                <ChevronRight className="size-4.5 text-mute" />
              </li>
            ))}
          </ul>
          {reviews.length > 4 && <Link href="/approvals" className="mt-3 inline-block font-semibold underline decoration-line-strong underline-offset-4">See all {reviews.length}</Link>}
        </section>
      )}

      <section className="mb-11">
        <div className="mb-3.5 flex items-baseline justify-between"><h2 className="text-xl">Start something</h2><Link href="/documents/new" className="text-sm font-semibold text-mute hover:text-ink">All templates</Link></div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{picks.map((t) => <StartCard key={t.id} id={t.id} name={t.name} data={templateData(t, c, me)} />)}</div>
      </section>

      <section>
        <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
          <h2 className="text-xl">Your documents</h2>
          {!!statuses?.length && <p className="flex flex-wrap gap-x-5 gap-y-1">{(["draft", "under_review", "approved", "issued"] as const).map((x) => {
            const n = x === "under_review" ? count("submitted") + count("under_review") : count(x);
            return n ? <Link key={x} href={`/documents?status=${x}`} className="flex items-center gap-1.5 text-sm font-semibold text-mute hover:text-ink"><StatusMark status={x} className="size-4" /><span className="tnum">{n}</span> {x === "under_review" ? "in review" : STATUSES[x].toLowerCase()}</Link> : null;
          })}</p>}
        </div>
        <div className="panel overflow-hidden">
          {mine?.length ? <ul className="divide-y divide-line">{mine.map((d) => <DocRow key={d.id} d={{ ...d, signed: d.signed_copies.length > 0 }} />)}</ul>
            : <Empty title="Your first letter starts here" action={<Button asChild><Link href="/documents/new">Choose a template</Link></Button>}>{isOffice(me.role) ? "Circulars, orders and letters you write will be listed here." : "Pick a template, answer a few questions, and send it for approval."}</Empty>}
        </div>
        {(statuses?.length ?? 0) > 6 && <Link href="/documents" className="mt-3 inline-block font-semibold underline decoration-line-strong underline-offset-4">See all {statuses!.length}</Link>}
      </section>
    </>
  );
}
