import type { Metadata } from "next";
import { Brand } from "@/components/brand";
import { Head } from "@/components/shell";
import { mergeLayout } from "@/engine/layout";
import { parseMarkup } from "@/engine/markup";
import { contextFor } from "@/lib/context";
import { exampleUnits, getCollege } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { today } from "@/lib/utils";
export const metadata: Metadata = { title: "Logos and letterheads" };
export default async function Page() {
  const me = await requireMe();
  const c = await getCollege();
  const content = parseMarkup("**Date:** {{date}}");
  const eg = exampleUnits(c);
  const heads = c.letterheads.map((l) => { const layout = mergeLayout(l.layout); return { id: l.id, name: l.name, standard: l.is_default, data: { title: l.name, content, fields: [], values: {}, layout, date: today(), ref: null, files: {}, context: contextFor(c, me, layout, { department_id: eg.department_id ?? me.department_id ?? c.departments[0]?.id, club_id: eg.club_id ?? me.club_id ?? c.clubs[0]?.id }) } }; });
  return <><Head toy="paint" title="Logos and letterheads" under="Placed on every letter for you." /><Brand college={c} heads={heads} role={me.role} mine={{ department: me.department_id, club: me.club_id }} /></>;
}
