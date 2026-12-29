import { NextResponse } from "next/server";
import { certificatesHtml, paper, type Batch } from "@/engine/certificate-file";
import { IN_ONE } from "@/lib/certificate";
import { certificateContext, checkSite, readCertificate, readDesign, readSigners } from "@/lib/certificates";
import { dataUrls, readFiles } from "@/lib/documents";
import { download } from "@/lib/download";
import { htmlToPdf } from "@/lib/pdf";
import { getMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";

export const maxDuration = 60;
const no = (error: string, status: number) => NextResponse.json({ error }, { status });

/** An event's certificates as one PDF, a page each. `part` picks the next few hundred of a long list, and `one` a single person's. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe(), { id } = await params, ask = new URL(request.url).searchParams, one = ask.get("one"), part = Math.max(1, Math.min(100, Number(ask.get("part")) || 1));
  if (!me?.active) return no("Sign in to download this.", 401);
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(id) || (one && !uuid.test(one))) return no("That event can't be found.", 404);
  const s = await db(), { data: e } = await s.from("events").select("name, club_id, signers, certificate_designs(*)").eq("id", id).eq("owner_id", me.id).maybeSingle();
  if (!e) return no("That event can't be found.", 404);
  const list = s.from("certificates").select("*").eq("event_id", id).eq("taken_back", false).order("created_at").order("name").order("id");
  const { data } = await (one ? list.eq("id", one) : list.range((part - 1) * IN_ONE, part * IN_ONE - 1));
  if (!data?.length) return no("There are no certificates here yet.", 404);
  try {
    const context = await certificateContext(me, e.club_id), base = { title: one ? `${data[0].name}, ${e.name} certificate` : `${e.name} certificates${part > 1 ? `, part ${part}` : ""}`, site: checkSite(new URL(request.url).origin), certificates: data.map(readCertificate) };
    const batch: Batch = e.certificate_designs ? { ...base, design: readDesign(e.certificate_designs) } : { ...base, design: null, signers: readSigners(e.signers), context };
    const brand = [context.letterhead, context.club?.logo, context.department?.logo].flatMap((a) => (a ? [a.path] : []));
    const images = await readFiles(batch.design ? [["documents", batch.design.path]] : brand.map((p) => ["brand", p]));
    if (batch.design && !images.size) return no("The design's picture couldn't be read. Try again in a moment.", 500);
    return download(await htmlToPdf(await certificatesHtml(batch, dataUrls(images)), paper(batch)), base.title, "pdf", "application/pdf", ask.has("open") ? "inline" : "attachment");
  } catch (err) {
    console.error("certificates:", err);
    return no("The PDF couldn't be made. Try again in a moment.", 500);
  }
}
