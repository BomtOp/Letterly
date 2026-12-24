import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LetterheadEditor } from "@/components/editor/letterhead-editor";
import { mergeLayout } from "@/engine/layout";
import { getCollege, getPeople } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { today } from "@/lib/utils";
import { isOffice } from "@/lib/words";
export const metadata: Metadata = { title: "Letterhead" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe();
  if (!isOffice(me.role)) notFound();
  const [college, people] = await Promise.all([getCollege(), getPeople()]);
  // The zero id means a new one, starting from the standard letterhead.
  const fresh = /^0{8}-/.test(id);
  const l = college.letterheads.find((x) => (fresh ? x.is_default : x.id === id));
  if (!l && !fresh) notFound();
  return <LetterheadEditor key={id} id={fresh ? undefined : id} start={{ name: fresh ? "New letterhead" : l!.name, layout: mergeLayout(l?.layout), is_default: !fresh && l!.is_default }} college={college} people={people} me={me} date={today()} />;
}
