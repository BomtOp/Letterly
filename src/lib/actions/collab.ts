"use server";
import { z } from "zod";
import { action, check } from "@/lib/action";
import { db } from "@/lib/supabase/server";
import { notify } from "@/lib/notify";

const comment = action(z.object({ document_id: z.uuid(), body: z.string().trim().min(1, "Write a comment first.").max(2000) }), async (p, me) => {
  const supabase = await db();
  const { data, error } = await (supabase.from as unknown as (t: string) => ReturnType<typeof supabase.from>)("document_comments")
    .insert({ document_id: p.document_id, author_id: me.id, author_name: me.full_name || me.email, body: p.body } as never)
    .select("id, author_name, body, created_at")
    .single();
  check(error, "Couldn't post your comment.");
  void notify({ type: "commented", documentId: p.document_id, title: "", actor: me.full_name || me.email, detail: p.body });
  return data;
});
export async function addComment(i: Parameters<typeof comment>[0]) { return comment(i); }

const delegate = action(z.object({ to_profile_id: z.uuid(), ends_at: z.string().optional().nullable() }), async (p, me) => {
  const supabase = await db();
  const { error } = await (supabase.from as unknown as (t: string) => ReturnType<typeof supabase.from>)("approval_delegations")
    .upsert({ from_profile_id: me.id, to_profile_id: p.to_profile_id, ends_at: p.ends_at || null } as never, { onConflict: "from_profile_id" });
  check(error, "Couldn't save delegation.");
});
export async function setDelegation(i: Parameters<typeof delegate>[0]) { return delegate(i); }

const clearDel = action(z.object({}), async (_p, me) => {
  const supabase = await db();
  const { error } = await (supabase.from as unknown as (t: string) => ReturnType<typeof supabase.from>)("approval_delegations")
    .delete()
    .eq("from_profile_id", me.id);
  check(error, "Couldn't remove delegation.");
});
export async function clearDelegation() { return clearDel({}); }

const makeEvent = action(z.object({ name: z.string().trim().min(2).max(160), event_date: z.string().optional().nullable() }), async (p, me) => {
  const supabase = await db();
  const { data, error } = await (supabase.from as unknown as (t: string) => ReturnType<typeof supabase.from>)("events")
    .insert({ name: p.name, event_date: p.event_date || null, created_by: me.id } as never)
    .select("id, name, event_date")
    .single();
  check(error, "Couldn't create event dossier.");
  return data;
});
export async function createEventDossier(i: Parameters<typeof makeEvent>[0]) { return makeEvent(i); }
