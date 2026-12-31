import type { Metadata } from "next";
import Link from "next/link";
import { DocumentFilters } from "@/components/doc/filters";
import { DocRow } from "@/components/doc/rows";
import { RowMenu } from "@/components/doc/row-menu";
import { Empty } from "@/components/empty";
import { Head } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { getCollege, profileNames } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { CATEGORIES, STATUSES, type Category, type Status } from "@/lib/words";

export const metadata: Metadata = { title: "Documents" };
const SIZE = 30, ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const college = getCollege();
  const me = await requireMe();
  const page = Math.max(1, Math.min(500, Number.parseInt(q.page ?? "1", 10) || 1));
  let find = (await db()).from("documents").select("id, title, status, category, updated_at, ref_no, owner_id, club_id, department_id, round, signed_copies(id)", { count: "exact" });
  if (q.whose === "mine") find = find.eq("owner_id", me.id);
  else if (ID.test(q.whose ?? "")) find = find.eq("owner_id", q.whose!);
  if (q.status === "under_review") find = find.in("status", ["submitted", "under_review"]);
  else if (q.status && Object.hasOwn(STATUSES, q.status)) find = find.eq("status", q.status as Status);
  if (q.signed) find = find.not("signed_copies", "is", null);
  if (q.category && Object.hasOwn(CATEGORIES, q.category)) find = find.eq("category", q.category as Category);
  if (ID.test(q.club ?? "")) find = find.eq("club_id", q.club!);
  if (ID.test(q.department ?? "")) find = find.eq("department_id", q.department!);
  // Commas, brackets and quotes mean something in this filter, and % and _ are wildcards, so none of them get through.
  for (const word of (q.q ?? "").replace(/[%_,()"\\*]/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 6)) find = find.or(`title.ilike.%${word}%,plain_text.ilike.%${word}%,ref_no.ilike.%${word}%`);
  const admin = me.role === "super_admin";
  const [{ data, count }, c, { data: people }] = await Promise.all([find.order("updated_at", { ascending: false }).range((page - 1) * SIZE, page * SIZE - 1), college, admin ? (await db()).from("profiles").select("id, full_name, email").neq("id", me.id).order("full_name") : { data: null }]);
  const names = await profileNames((data ?? []).map((d) => d.owner_id));
  const filtered = Object.entries(q).some(([k, v]) => v && k !== "page");
  const last = Math.max(1, Math.ceil((count ?? 0) / SIZE));
  const to = (n: number) => `/documents?${new URLSearchParams({ ...Object.fromEntries(Object.entries(q).filter((e): e is [string, string] => !!e[1])), page: String(n) })}`;
  return (
    <>
      <Head toy="folder" title="Documents" under={admin ? "Every letter and report, from first draft to signed copy, yours and everyone else's." : "Every letter and report, from first draft to signed copy. The Super Admin can open yours too."}><Button asChild variant="lead" className="max-lg:hidden"><Link href="/documents/new">New document</Link></Button></Head>
      <DocumentFilters value={{ q: q.q ?? "", status: q.status ?? "", category: q.category ?? "", club: q.club ?? "", department: q.department ?? "", whose: q.whose ?? "", signed: q.signed ?? "" }} clubs={c.clubs} departments={c.departments} people={(people ?? []).map((p) => ({ id: p.id, name: p.full_name || p.email }))} />
      <div className="panel overflow-hidden">
        {data?.length ? <ul className="divide-y divide-line">{data.map((d) => (
          <DocRow key={d.id} d={{ ...d, owner: d.owner_id === me.id ? null : names[d.owner_id], signed: d.signed_copies.length > 0, unit: c.clubs.find((x) => x.id === d.club_id)?.name ?? null }}
            menu={<RowMenu id={d.id} canDelete={d.owner_id === me.id && d.status === "draft" && d.round === 0} />} />
        ))}</ul> : filtered ? <Empty title="Nothing matches" action={<Button asChild><Link href="/documents">Clear filters</Link></Button>}>Try fewer words, or a different filter.</Empty>
          : <Empty title="No documents yet" action={<Button asChild><Link href="/documents/new">Start one</Link></Button>}>Everything you write stays here, from first draft to issued copy.</Empty>}
      </div>
      {last > 1 && <nav aria-label="Pages" className="mt-5 flex items-center justify-center gap-4 text-sm font-semibold">
        {page > 1 ? <Button asChild size="sm"><Link href={to(page - 1)}>Newer</Link></Button> : null}<span className="tnum text-mute">Page {page} of {last}</span>{page < last ? <Button asChild size="sm"><Link href={to(page + 1)}>Older</Link></Button> : null}
      </nav>}
    </>
  );
}
