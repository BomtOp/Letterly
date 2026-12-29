import type { Metadata } from "next";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { CheckPage } from "../check";
import { readCode, spaced, TITLES, type Kind } from "@/lib/certificate";
import { when } from "@/lib/event";
import { adminDb } from "@/lib/supabase/server";
import { day } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Check a certificate", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const said = (await params).code, code = readCode(said), admin = adminDb();
  const [{ data: c, error }, { data: college }] = await Promise.all([
    code ? admin.from("certificates").select("name, kind, award, event_name, starts_on, ends_on, venue, club_name, given_by, given_post, taken_back, created_at").eq("code", code).maybeSingle() : { data: null, error: null }, admin.from("institution").select("name").maybeSingle()]);
  if (error) throw new Error("The code couldn't be checked."); // Never "not real" because the database was busy.
  const typed = code ? spaced(code) : /^[\w-]{1,40}$/.test(said) && said !== "none" ? said : "";
  if (!c || c.taken_back) return (
    <CheckPage typed={c ? "" : typed}><div className="flex items-start gap-3"><ShieldAlert aria-hidden className="mt-0.5 size-7 shrink-0 text-danger" /><div><h1 className="text-2xl">{c ? "This certificate was taken back" : "No certificate has this code"}</h1>
      <p className="mt-1.5 text-mute">{c ? "Whoever gave it has cancelled it, so it no longer counts. They may have made a corrected one with a new code." : "Check each character against the paper. If it still isn’t found, ask whoever gave you the certificate."}</p></div></div></CheckPage>);
  const rows: [string, string][] = [["Given to", c.name], ["For", c.kind === "participation" ? "Taking part" : c.award || "Their help"], ["Event", c.event_name], ["Held on", when(c)], ["Venue", c.venue], ["Organised by", c.club_name], ["Given by", [c.given_by, c.given_post].filter(Boolean).join(", ")], ["Made on", day(c.created_at)], ["Code", spaced(code!)]];
  return (
    <CheckPage><div className="flex items-center gap-3"><CheckCircle2 aria-hidden className="size-7 shrink-0 text-emerald-600" /><div><h1 className="text-2xl">This certificate is real</h1><p className="text-sm text-mute">{TITLES[c.kind as Kind]}{college?.name ? `, ${college.name}` : ""}</p></div></div>
      <dl className="mt-6 grid gap-3 border-t border-line pt-5 text-sm">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-6"><dt className="shrink-0 text-mute">{k}</dt><dd className="min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
      <p className="mt-5 text-sm text-mute">The name on the paper should match this one.</p></CheckPage>);
}
