import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Head } from "@/components/shell";
import { TemplateLibrary } from "@/components/doc/template-library";
import { Button } from "@/components/ui/button";
import { getCollege, templateCard } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { canMakeTemplates, isOffice } from "@/lib/words";
export const metadata: Metadata = { title: "Templates" };
export default async function Page() {
  const me = await requireMe();
  const [c, { data }] = await Promise.all([getCollege(), (await db()).from("templates").select("*").order("pinned").order("collection").order("name")]);
  const may = canMakeTemplates(me.role);
  const cards = (data ?? []).map((t) => ({
    id: t.id, name: t.name, description: t.description, collection: t.collection, pinned: !!t.pinned, archived: t.archived, usable: !t.paper && t.allowed_roles.includes(me.role), data: templateCard(t, c, me),
    editable: isOffice(me.role) || (me.role === "hod" && !!t.department_id && t.department_id === me.department_id) || (me.role === "club_head" && !!t.club_id && t.club_id === me.club_id),
  })).filter((t) => !t.archived || t.editable);
  return <><Head toy="scissors" title="Templates" under={may ? "Change the wording once, and every new letter follows." : "Everything you can write from."}>{may && <Button asChild><Link href="/templates/00000000-0000-0000-0000-000000000000"><Plus />New template</Link></Button>}</Head><TemplateLibrary cards={cards} copy={may} /></>;
}
