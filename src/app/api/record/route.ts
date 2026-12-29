import { NextResponse } from "next/server";
import { pageSize } from "@/engine/layout";
import { standaloneHtml } from "@/engine/standalone";
import { dataUrls, loadImages } from "@/lib/documents";
import { download } from "@/lib/download";
import { htmlToPdf } from "@/lib/pdf";
import { recordData } from "@/lib/record";
import { clubYear } from "@/lib/records";
import { getMe } from "@/lib/session";
import { today } from "@/lib/utils";

export const maxDuration = 60;
/** The year's record of a club, as a PDF. */
export async function GET(request: Request) {
  const me = await getMe(), ask = new URL(request.url).searchParams;
  if (!me?.active) return NextResponse.json({ error: "Sign in to download this." }, { status: 401 });
  try {
    const { span, club, events, context } = await clubYear(me, ask.get("club"), ask.get("year"));
    const data = recordData({ club: club?.name ?? me.full_name, span, events, context, today: today() });
    return download(await htmlToPdf(await standaloneHtml(data, dataUrls(await loadImages(data))), pageSize(data.layout)), data.title, "pdf", "application/pdf", ask.has("open") ? "inline" : "attachment");
  } catch (e) {
    console.error("record:", e);
    return NextResponse.json({ error: "The PDF couldn't be made. Try again in a moment." }, { status: 500 });
  }
}
