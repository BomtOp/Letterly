import { NextResponse } from "next/server";
import { getDocument } from "@/lib/documents";
import { signProofToken } from "@/lib/proof";
import { getMe } from "@/lib/session";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())?.active) return NextResponse.json({ error: "Sign in to share a proof link." }, { status: 401 });
  const found = await getDocument((await params).id);
  if (!found) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const token = signProofToken(found.row.id, 7);
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  return NextResponse.json({ url: `${origin.replace(/\/$/, "")}/proof/${token}` });
}
