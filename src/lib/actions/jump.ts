"use server";
import { z } from "zod";
import { action } from "@/lib/action";
import { db } from "@/lib/supabase/server";

/** What the search box can open: the last few documents, or the ones that match, and every template this person can start from. */
const look = action(z.object({ q: z.string().max(120) }), async ({ q }, me) => {
  const s = await db();
  let docs = s.from("documents").select("id, title, ref_no").order("updated_at", { ascending: false }).limit(q.trim() ? 8 : 5);
  if (!q.trim() && me.role === "super_admin") docs = docs.eq("owner_id", me.id); // They can open everyone's, so what comes up unasked is their own.
  // Commas, brackets and quotes mean something in this filter, and % and _ are wildcards, so none of them get through.
  for (const word of q.replace(/[%_,()"\\*]/g, " ").trim().split(/\s+/).filter(Boolean).slice(0, 6)) docs = docs.or(`title.ilike.%${word}%,plain_text.ilike.%${word}%,ref_no.ilike.%${word}%`);
  const [{ data: found }, { data: templates }] = await Promise.all([docs, s.from("templates").select("id, name").eq("archived", false).is("paper", null).contains("allowed_roles", [me.role]).order("pinned").order("name")]);
  return { docs: found ?? [], templates: templates ?? [] };
});
export async function lookUp(i: { q: string }) { return look(i); }
