import { NextResponse } from "next/server";
import { toDocx } from "@/engine/docx";
import { getDocument, loadImages, toData } from "@/lib/documents";
import { getMe } from "@/lib/session";
import { safeFile } from "@/lib/utils";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())?.active) return NextResponse.json({ error: "Sign in to download this." }, { status: 401 });
  const found = await getDocument((await params).id);
  if (!found) return NextResponse.json({ error: "This document doesn't exist, or you can't open it." }, { status: 404 });
  try {
    const data = toData(found.row, found.files);
    const images = await loadImages(data);
    data.files = Object.fromEntries(Object.entries(data.files).filter(([, f]) => images.has(f.path)));
    const file = await toDocx(data, async (p) => { const b = images.get(p); if (!b) throw new Error(`missing picture ${p}`); return b; });
    const name = safeFile(data.title);
    return new NextResponse(new Uint8Array(file), {
      headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]/g, "_")}.docx"; filename*=UTF-8''${encodeURIComponent(name)}.docx`, "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    console.error("docx:", e);
    return NextResponse.json({ error: "The Word file couldn't be made. Try again in a moment." }, { status: 500 });
  }
}
