import { NextResponse } from "next/server";
import { pageSize } from "@/engine/layout";
import { standaloneHtml } from "@/engine/standalone";
import { dataUrls, getDocument, getSigned, loadImages, toData } from "@/lib/documents";
import { htmlToPdf, warmUp } from "@/lib/pdf";
import { signVerifyToken } from "@/lib/proof";
import { download } from "@/lib/download";
import { getMe } from "@/lib/session";

export const maxDuration = 60;

const WATERMARK: Partial<Record<string, string>> = {
  draft: "DRAFT",
  rejected: "DRAFT",
  submitted: "FOR REVIEW",
  under_review: "FOR REVIEW",
};

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())?.active) return NextResponse.json({ error: "Sign in to download this." }, { status: 401 });
  if (new URL(request.url).searchParams.has("warm")) {
    await warmUp().catch((e) => console.error("pdf warm-up:", e));
    return new Response(null, { status: 204 });
  }
  const found = await getDocument((await params).id);
  if (!found) return NextResponse.json({ error: "This document doesn't exist, or you can't open it." }, { status: 404 });
  try {
    const data = toData(found.row, found.files, await getSigned(found.row, true));
    if (data.layout.watermark) data.watermark = WATERMARK[found.row.status];
    if (found.row.status === "issued" && found.row.ref_no) {
      const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
      data.verifyUrl = `${origin.replace(/\/$/, "")}/verify/${signVerifyToken(found.row.id, found.row.ref_no)}`;
    }
    const pdf = await htmlToPdf(await standaloneHtml(data, dataUrls(await loadImages(data))), pageSize(data.layout));
    const how = new URL(request.url).searchParams.has("open") ? "inline" : "attachment";
    return download(pdf, data.title, "pdf", "application/pdf", how);
  } catch (e) {
    console.error("pdf:", e);
    return NextResponse.json({ error: "The PDF couldn't be made. Try again in a moment." }, { status: 500 });
  }
}
