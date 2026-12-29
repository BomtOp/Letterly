import type { Metadata } from "next";
import { NewDocument } from "@/components/doc/new-document";
import { Head } from "@/components/shell";
import { aiReady } from "@/lib/ai";
import { getCollege, getTemplates, templateCard } from "@/lib/library";
import { lacking, signature } from "@/lib/personal";
import { requireMe } from "@/lib/session";
export const metadata: Metadata = { title: "New document" };
export default async function Page({ searchParams }: { searchParams: Promise<{ ask?: string }> }) {
  const me = await requireMe(), { ask } = await searchParams;
  const [c, all] = await Promise.all([getCollege(), getTemplates()]);
  return <><Head toy="bulb" title="New document" under={aiReady() ? "Say what you need, or pick a page yourself. Either way it opens as a draft with your details in it." : "Pick a page. It opens as a draft, with your details already in it."} />
    <NewDocument as={signature(me, { department: c.departments.find((d) => d.id === me.department_id)?.name, club: c.clubs.find((x) => x.id === me.club_id)?.name })} lacks={lacking(me)} ai={aiReady()} ask={typeof ask === "string" ? ask.slice(0, 4000) : ""} cards={all.filter((t) => t.allowed_roles.includes(me.role)).map((t) => ({ id: t.id, name: t.name, description: t.description, collection: t.collection, pinned: !!t.pinned, data: templateCard(t, c, me) }))} /></>;
}
