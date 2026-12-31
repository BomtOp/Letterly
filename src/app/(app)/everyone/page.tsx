import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { Head } from "@/components/shell";
import { Avatar } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { ago, cn } from "@/lib/utils";
import { ROLES } from "@/lib/words";

export const metadata: Metadata = { title: "Everyone" };
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** Who is writing, how much and when. Each name opens that person's letters. */
export default async function Page() {
  const me = await requireMe();
  if (me.role !== "super_admin") notFound();
  const { data, error } = await (await db()).rpc("everyone");
  if (error) throw new Error(error.message);
  const people = data.filter((p) => p.id !== me.id), writing = people.filter((p) => p.letters), quiet = people.filter((p) => !p.letters), held = people.filter((p) => p.hidden);
  return (
    <>
      <Head toy="folder" title="Everyone" under="Who is writing, and what they have saved. You can open any letter and download it. Only its writer can change it."><Button asChild><Link href="/documents">See every letter</Link></Button></Head>
      {held.length > 0 && <p className="mb-5 rounded-[16px] border-2 border-ink bg-field-say px-4 py-3 font-medium">{held.length === 1 ? "One person hasn't" : `${held.length} people haven't`} opened letterly since this was added. Their drafts show up here once they do and are told that you can see them.</p>}
      {writing.length ? <ul className="panel divide-y divide-line overflow-hidden">{writing.map((p) => (
        <li key={p.id} className="relative flex items-center gap-3.5 px-5 py-3.5 transition-colors duration-100 hover:bg-sand-soft">
          <Avatar name={p.full_name || p.email} className={cn(!p.active && "opacity-45")} />
          <div className="min-w-0 flex-1">
            <Link href={`/documents?whose=${p.id}`} className="block truncate font-bold outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-4 focus-visible:after:outline-ink">{p.full_name || p.email}</Link>
            <p className="truncate text-sm text-mute">{ROLES[p.role]}{!p.active && ", closed"}<span className="max-sm:hidden">, {p.email}</span></p>
          </div>
          <div className="shrink-0 text-right text-sm"><b className="tnum block">{many(p.letters, "letter")}</b><span className="tnum text-mute">{p.hidden ? many(p.hidden, "hidden draft") : p.drafts ? many(p.drafts, "draft") : "No drafts"}</span></div>
          <time dateTime={p.last_at} className="hidden w-26 shrink-0 text-right text-sm text-mute sm:block" suppressHydrationWarning>{ago(p.last_at)}</time>
          <ChevronRight aria-hidden className="size-4.5 shrink-0 text-mute" />
        </li>
      ))}</ul> : <p className="panel px-5 py-8 text-center font-medium">Nobody else has written anything yet.</p>}
      {quiet.length > 0 && <p className="mt-5 text-mute"><b className="text-ink">Nothing written yet:</b> {quiet.map((p) => p.full_name || p.email).join(", ")}</p>}
    </>
  );
}
