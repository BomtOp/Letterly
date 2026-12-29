import { NextResponse } from "next/server";
import { qrSvg } from "@/engine/qr";
import { siteAt } from "@/lib/certificates";
import { codeNow, isOpen } from "@/lib/door";
import { getMe } from "@/lib/session";
import { adminDb, db } from "@/lib/supabase/server";
import { today } from "@/lib/utils";

/** What the screen at the door shows just now: a code that has only seconds to live, and how many are in. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe(), { id } = await params, no = (status: number) => NextResponse.json({ error: "That event can't be found." }, { status });
  if (!me?.active) return no(401);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return no(404);
  const s = await db(), [{ data: e, error }, { count }] = await Promise.all([s.from("events").select("id").eq("id", id).eq("owner_id", me.id).maybeSingle(), s.from("attendance").select("id", { count: "exact", head: true }).eq("event_id", id).eq("day", today())]);
  if (error) return no(500);
  if (!e) return no(404);
  const { data: door, error: bad } = await adminDb().from("event_doors").select("code, secret, open_until").eq("event_id", id).maybeSingle();
  if (bad) return no(500);
  const open = isOpen(door), url = new URL(request.url);
  return NextResponse.json({ open, count: count ?? 0, svg: open && door ? qrSvg(`${siteAt(`${url.protocol}//${request.headers.get("host") ?? url.host}`)}/here/${door.code}?t=${codeNow(door.secret)}`) : "" }, { headers: { "Cache-Control": "no-store" } });
}
