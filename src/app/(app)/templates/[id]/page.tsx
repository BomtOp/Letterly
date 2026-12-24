import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TemplateEditor, type TemplateSettings } from "@/components/editor/template-editor";
import { mergeLayout } from "@/engine/layout";
import { parseMarkup } from "@/engine/markup";
import type { DocumentData } from "@/engine/types";
import { contextFor } from "@/lib/context";
import { getCollege, getPeople, templateData } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";
import { canMakeTemplates, isOffice, keysOf, ROLES } from "@/lib/words";
export const metadata: Metadata = { title: "Template" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMe();
  if (!canMakeTemplates(me.role) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const s = await db();
  const [college, people, { data: chains }] = await Promise.all([getCollege(), getPeople(), s.from("approval_chains").select("id, name, is_default").order("name")]);
  if (/^0{8}-/.test(id)) {
    const layout = mergeLayout(college.letterheads.find((l) => l.is_default)?.layout);
    const mine = { department_id: me.role === "hod" ? me.department_id : null, club_id: me.role === "club_head" ? me.club_id : null };
    const start: TemplateSettings = { name: "New template", description: "", category: "administrative", collection: me.role === "club_head" ? "club" : me.role === "hod" ? "department" : "faculty", letterhead_id: null, chain_id: null, needs_recipient: true, allowed_roles: keysOf(ROLES), ...mine };
    const data: DocumentData = { title: start.name, fields: [], values: {}, layout, date: today(), ref: null, files: {}, context: contextFor(college, me, layout, me),
      content: parseMarkup("**Date:** {{date}}\n\n**To**\n**{{recipient.designation}}**\n{{recipient.department}}\n{{institution.name}}\n{{institution.address}}\n{{institution.city}}\n\n**Subject: **\n\n**Respected Sir/Madam,**\n\nWrite the letter here.\n\n**Thanking you.**\n\nYours faithfully,\n\n**{{sender.name}}**\n{{sender.designation}}") };
    return <TemplateEditor key={id} start={start} initial={data} college={college} people={people} chains={chains ?? []} me={me} />;
  }
  const { data: t } = await s.from("templates").select("*").eq("id", id).maybeSingle();
  if (!t || !(isOffice(me.role) || (me.role === "hod" && t.department_id && t.department_id === me.department_id) || (me.role === "club_head" && t.club_id && t.club_id === me.club_id))) notFound();
  return <TemplateEditor key={id} start={t} initial={templateData(t, college, me)} college={college} people={people} chains={chains ?? []} me={me} />;
}
