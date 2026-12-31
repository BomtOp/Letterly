import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DocumentEditor } from "@/components/editor/document-editor";
import type { Version } from "@/components/editor/history-panel";
import { Viewer } from "@/components/doc/viewer";
import { cleanContent } from "@/engine/clean";
import { mergeLayout } from "@/engine/layout";
import type { Context, Values } from "@/engine/types";
import { aiReady } from "@/lib/ai";
import { fileLinks, getDocument, getSigned, getSignedCopies, ownSignature, toData } from "@/lib/documents";
import { getCollege, getPeople, photoLinks, profileNames } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { isOffice } from "@/lib/words";

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: (await getDocument((await params).id))?.row.title ?? "Document" }; }

const SAID: Record<string, string> = {
  created: "started this", version_saved: "saved a version", version_restored: "went back to an earlier version", submitted: "sent it for approval", withdrawn: "took it back", review_started: "opened it to review",
  signed_added: "added the signed copy", signed_removed: "removed a signed copy", step_approved: "approved it", rejected: "sent it back", approved: "gave the last approval", issued: "issued it",
};

export default async function Page({ params }: Props) {
  const { id } = await params;
  const me = await requireMe();
  const found = await getDocument(id);
  if (!found) notFound();
  const { row, can, files } = found;
  const s = await db();
  const [links, { data: vs }, { data: steps }, { data: events }, signedCopies] = await Promise.all([
    fileLinks(files), s.from("document_versions").select("*").eq("document_id", id).order("version", { ascending: false }).limit(30),
    s.from("approvals").select("*").eq("document_id", id).eq("round", row.round).order("position"), s.from("document_events").select("*").eq("document_id", id).order("id", { ascending: false }).limit(60), getSignedCopies(id),
  ]);
  const data = toData(row, files), signs = { list: signedCopies, canAdd: row.owner_id === me.id || (isOffice(me.role) && row.status !== "draft") };
  const versions: Version[] = (vs ?? []).map((v) => {
    const x = v.snapshot as Record<string, unknown>;
    return { version: v.version, label: v.label, by: v.created_by_name, at: v.created_at, data: { ...data, copies: null, title: String(x.title), content: cleanContent(x.content), values: x.field_values as Values, layout: mergeLayout(x.layout), context: x.context as Context, date: String(x.doc_date), ref: (x.ref_no as string) ?? null } };
  });
  if (can.edit) {
    const [college, people, signature, event] = await Promise.all([getCollege(), getPeople(), ownSignature(me.signature_asset_id), row.event_id ? s.from("events").select("id, name").eq("id", row.event_id).maybeSingle() : null]);
    const back = row.status === "rejected" ? steps?.find((a) => a.status === "rejected") : undefined;
    return <DocumentEditor key={id} id={id} savedAt={row.updated_at} initial={data} signature={signature} links={links} college={college} people={people} photos={await photoLinks(people.map((p) => p.photo_asset_id))} me={me} ai={aiReady()} needsRecipient={row.needs_recipient}
      canDelete={row.status === "draft" && row.round === 0} start={{ recipient_id: row.recipient_id, recipient_to: row.recipient_to, club_id: row.club_id, club2_id: row.club2_id, department_id: row.department_id, letterhead_id: row.letterhead_id }} versions={versions} signs={signs}
      event={event?.data ?? undefined} changes={back ? { who: back.acted_by_name ?? "The reviewer", text: back.comment } : undefined} unstaffed={can.unstaffed} />;
  }
  const [owner, signed] = await Promise.all([profileNames([row.owner_id]), getSigned(row, false)]);
  if (signed.sender && row.owner_id === me.id) signed.sender.image = await ownSignature(me.signature_asset_id);
  return <Viewer ai={aiReady()} id={id} data={{ ...data, signed }} links={links} status={row.status} can={can} owner={owner[row.owner_id] ?? ""} mine={row.owner_id === me.id} versions={versions} signs={signs}
    steps={(steps ?? []).map((a) => ({ name: a.name, status: a.status, who: a.acted_by_name ?? "", at: a.acted_at, comment: a.comment, override: a.override }))}
    events={(events ?? []).map((e) => ({ id: e.id, who: e.actor_name || "Letterly", text: SAID[e.action] ?? e.action, detail: e.detail, at: e.at }))} />;
}
