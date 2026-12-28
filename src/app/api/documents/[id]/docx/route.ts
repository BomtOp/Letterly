import { NextResponse } from "next/server";
import { toDocx } from "@/engine/docx";
import { getDocument, loadImages, toData } from "@/lib/documents";
import { download } from "@/lib/download";
import { cropTo } from "@/lib/images";
import { getMe } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getMe())?.active) return NextResponse.json({ error: "Sign in to download this." }, { status: 401 });
  const found = await getDocument((await params).id);
  if (!found) return NextResponse.json({ error: "This document doesn't exist, or you can't open it." }, { status: 404 });
  try {
    const data = toData(found.row, found.files);
    const images = await loadImages(data);
    data.files = Object.fromEntries(Object.entries(data.files).filter(([, f]) => images.has(f.path)));
    const file = await toDocx(data, async (p, crop) => { const b = images.get(p); if (!b) throw new Error(`missing picture ${p}`); return crop ? cropTo(b, crop) : b; });
    return download(file, data.title, "docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  } catch (e) {
    console.error("docx:", e);
    return NextResponse.json({ error: "The Word file couldn't be made. Try again in a moment." }, { status: 500 });
  }
}
