import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { getMe } from "@/lib/session";

type At = { params: Promise<{ id: string }> };
const no = (error: string, status: number) => NextResponse.json({ error }, { status });

/** A link anyone can read the letter with for 7 days. Only its writer can make one: the table's own rule sees to it. */
export async function POST(request: Request, { params }: At) {
  if (!(await getMe())?.active) return no("Sign in to share a proof link.", 401);
  const { id } = await params, links = (await db()).from("proof_links");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return no("That document can't be found.", 404);
  // One that has run out is replaced. One that still works is handed out again, so links already sent keep working.
  await links.delete().eq("document_id", id).lt("expires_at", new Date(Date.now() + 864e5).toISOString());
  const kept = (await links.select("key").eq("document_id", id).maybeSingle()).data ?? (await links.insert({ document_id: id }).select("key").single()).data;
  if (!kept) return no("Only the writer can share a proof link.", 403);
  return NextResponse.json({ url: `${(process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin).replace(/\/$/, "")}/proof/${kept.key}` });
}

/** Turns the link off for good. A new one gets a new address. */
export async function DELETE(_: Request, { params }: At) {
  if (!(await getMe())?.active) return no("Sign in first.", 401);
  const { data, error } = await (await db()).from("proof_links").delete().eq("document_id", (await params).id).select("document_id");
  return error ? no("The link couldn't be turned off. Try again.", 500) : NextResponse.json({ off: data.length > 0 });
}
