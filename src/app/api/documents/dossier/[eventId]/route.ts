import { NextResponse } from "next/server";
import JSZip from "jszip";
import { pageSize } from "@/engine/layout";
import { standaloneHtml } from "@/engine/standalone";
import { dataUrls, getSigned, loadImages, toData, type DocumentRow } from "@/lib/documents";
import { htmlToPdf } from "@/lib/pdf";
import { db } from "@/lib/supabase/server";
import { getMe } from "@/lib/session";

export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  if (!(await getMe())?.active) return NextResponse.json({ error: "Sign in to download this dossier." }, { status: 401 });
  const eventId = (await params).eventId;
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) return NextResponse.json({ error: "Invalid event." }, { status: 400 });

  const supabase = await db();
  const { data: docs } = await supabase
    .from("documents")
    .select("*")
    .eq("event_id" as never, eventId)
    .order("created_at");

  if (!docs?.length) return NextResponse.json({ error: "No documents linked to this event yet." }, { status: 404 });

  const zip = new JSZip();
  const indexRows = ["Title,Category,Status,Reference No.,Date"];

  for (let i = 0; i < docs.length; i++) {
    const row = docs[i] as DocumentRow;
    const { data: files } = await supabase.from("document_files").select("id, path, width, height").eq("document_id", row.id);
    const fileMap = Object.fromEntries((files ?? []).map((f) => [f.id, { path: f.path, w: f.width, h: f.height }]));
    const data = toData(row, fileMap, await getSigned(row, true));
    const pdf = await htmlToPdf(await standaloneHtml(data, dataUrls(await loadImages(data))), pageSize(data.layout));
    const safeName = `${String(i + 1).padStart(2, "0")}-${row.title.replace(/[^a-z0-9-_ ]/gi, "").trim().slice(0, 60) || "document"}.pdf`;
    zip.file(safeName, pdf);
    indexRows.push(`"${row.title.replace(/"/g, '""')}",${row.category},${row.status},"${row.ref_no ?? ""}",${row.doc_date}`);
  }

  zip.file("index.csv", indexRows.join("\r\n"));
  const out = await zip.generateAsync({ type: "nodebuffer" });

  return new NextResponse(new Uint8Array(out), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="event-dossier-${eventId.slice(0, 8)}.zip"`,
      "cache-control": "private, no-store",
    },
  });
}
