import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocRow } from "@/components/doc/rows";
import { Empty } from "@/components/empty";
import { Head } from "@/components/shell";
import { getCollege, profileNames } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { isMember, isOffice } from "@/lib/words";

export const metadata: Metadata = { title: "Approvals" };
export default async function Page() {
  const me = await requireMe();
  if (isMember(me.role)) notFound();
  const s = await db();
  const cols = "id, title, status, category, updated_at, ref_no, owner_id, club_id, department_id" as const;
  const [c, { data: mine }, { data: ready }, { data: sent }, { data: acted }] = await Promise.all([
    getCollege(), s.rpc("my_reviews"), s.from("documents").select(cols).eq("status", "approved").order("approved_at").limit(50),
    s.from("documents").select(cols).eq("owner_id", me.id).in("status", ["submitted", "under_review", "rejected"]).order("updated_at", { ascending: false }).limit(50),
    s.from("approvals").select(`acted_at, documents!inner(${cols})`).eq("acted_by", me.id).order("acted_at", { ascending: false }).limit(20),
  ]);
  const issue = (ready ?? []).filter((d) => isOffice(me.role) || (me.role === "hod" && d.department_id === me.department_id) || (me.role === "faculty" && d.owner_id === me.id));
  const past = [...new Map((acted ?? []).map((a) => [a.documents.id, a.documents])).values()].filter((d) => !mine?.some((m) => m.id === d.id) && !issue.some((m) => m.id === d.id));
  const names = await profileNames([...(mine ?? []), ...issue, ...past].map((d) => d.owner_id));
  const group = (title: string, under: string, list: typeof issue) => list.length ? (
    <section className="mb-10"><h2 className="tape">{title}</h2><p className="mb-4 mt-3 text-mute">{under}</p>
      <ul className="panel divide-y divide-line overflow-hidden">{list.map((d) => <DocRow key={d.id} d={{ ...d, owner: d.owner_id === me.id ? null : names[d.owner_id], unit: c.clubs.find((x) => x.id === d.club_id)?.name }} />)}</ul></section>
  ) : null;
  const none = !mine?.length && !issue.length && !sent?.length;
  return (
    <>
      <Head toy="stamp" title="Approvals" under="Letters waiting for your yes, and where yours have got to." />
      {none && <div className="panel mb-10"><Empty who="hod" title="Nothing is waiting">Documents that need you, or that you&rsquo;ve sent, show up here.</Empty></div>}
      {group("Waiting for you", "Oldest first.", mine ?? [])}
      {group("Ready to issue", "Approved, and waiting for a reference number.", issue)}
      {group("Sent by you", "Where your documents have got to.", sent ?? [])}
      {group("Reviewed by you", "The last few you decided on.", past)}
    </>
  );
}
