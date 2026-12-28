import { NextResponse } from "next/server";
import { getDocument } from "@/lib/documents";
import { signProofToken } from "@/lib/proof";
import { getMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import type { Json } from "@/lib/database.types";

/** Owner-only: create a 7-day read-only proof link. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me?.active) return NextResponse.json({ error: "Sign in to share a proof link." }, { status: 401 });
  const found = await getDocument((await params).id);
  if (!found) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  if (found.row.owner_id !== me.id) return NextResponse.json({ error: "Only the writer can create a proof link." }, { status: 403 });

  const layout = (found.row.layout as Record<string, unknown> | null) ?? {};
  const v = typeof layout.proofVersion === "number" ? layout.proofVersion : 1;
  const token = signProofToken(found.row.id, v, 7);
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  return NextResponse.json({ url: `${origin.replace(/\/$/, "")}/proof/${token}` });
}

/** Owner-only: revoke all active proof links for this document by bumping layout.proofVersion. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me?.active) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const found = await getDocument((await params).id);
  if (!found) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  if (found.row.owner_id !== me.id) return NextResponse.json({ error: "Only the writer can revoke proof links." }, { status: 403 });

  const layout = (found.row.layout as Record<string, unknown> | null) ?? {};
  const nextV = (typeof layout.proofVersion === "number" ? layout.proofVersion : 1) + 1;
  const { error } = await (await db())
    .from("documents")
    .update({ layout: { ...layout, proofVersion: nextV } as unknown as NonNullable<Json> })
    .eq("id", found.row.id)
    .eq("owner_id", me.id);
  if (error) return NextResponse.json({ error: "Couldn't revoke proof links." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
