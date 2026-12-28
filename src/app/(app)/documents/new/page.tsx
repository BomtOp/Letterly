import type { Metadata } from "next";
import { NewDocument } from "@/components/doc/new-document";
import { Head } from "@/components/shell";
import { aiReady } from "@/lib/ai";
import { isMember } from "@/lib/words";
import { getCollege, getTemplates, templateData } from "@/lib/library";
import { requireMe } from "@/lib/session";
export const metadata: Metadata = { title: "New document" };
export default async function Page() {
  const me = await requireMe();
  const [c, all] = await Promise.all([getCollege(), getTemplates()]);
  return <><Head title="New document" under="Pick a page. It opens as a draft, with your details already in it." />
    <NewDocument ai={aiReady() && !isMember(me.role)} cards={all.filter((t) => t.allowed_roles.includes(me.role)).map((t) => ({ id: t.id, name: t.name, description: t.description, collection: t.collection, pinned: !!t.pinned, data: templateData(t, c, me) }))} /></>;
}
