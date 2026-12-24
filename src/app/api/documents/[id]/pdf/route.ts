import { NextResponse } from "next/server";
import { pageSize } from "@/engine/layout";
import { standaloneHtml } from "@/engine/standalone";
import { dataUrls, getDocument, getSigned, loadImages, toData } from "@/lib/documents";
import { htmlToPdf } from "@/lib/pdf";
import { getMe } from "@/lib/session";
import { safeFile } from "@/lib/utils";

export const maxDuration = 60;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())?.active) return NextResponse.json({ error: "Sign in to download this." }, { status: 401 });
  const found = await getDocument((await params).id);
  if (!found) return NextResponse.json({ error: "This document doesn't exist, or you can't open it." }, { status: 404 });
  try {
    const data = toData(found.row, found.files, await getSigned(found.row, true));
    const pdf = await htmlToPdf(await standaloneHtml(data, dataUrls(await loadImages(data))), pageSize(data.layout));
    const how = new URL(request.url).searchParams.has("open") ? "inline" : "attachment";
    const name = safeFile(data.title);
    return new NextResponse(new Uint8Array(pdf), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `${how}; filename="${name.replace(/[^\x20-\x7e]/g, "_")}.pdf"; filename*=UTF-8''${encodeURIComponent(name)}.pdf`, "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    console.error("pdf:", e);
    return NextResponse.json({ error: "The PDF couldn't be made. Try again in a moment." }, { status: 500 });
  }
}
