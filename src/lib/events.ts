import "server-only";
import type { Database } from "./database.types";
import type { Cost, Facts, Student } from "./event";
import { reportDue } from "./event";
import { db } from "./supabase/server";
import { today } from "./utils";

export type EventRow = Database["public"]["Tables"]["events"]["Row"];
export const facts = (e: EventRow): Facts => ({
  name: e.name, starts_on: e.starts_on, ends_on: e.ends_on, start_time: e.start_time, end_time: e.end_time, venue: e.venue, people: e.people, participants: e.participants,
  speaker: e.speaker, speaker_post: e.speaker_post, purpose: e.purpose, about: e.about, needs: e.needs, budget: e.budget as unknown as Cost[], students: e.students as unknown as Student[], club_id: e.club_id, attended: e.attended, spent: e.spent,
});
/** Events that are over and still have no finished report, the latest first. */
export async function reportsDue(me: string) {
  const { data } = await (await db()).from("events").select("id, name, starts_on, ends_on, no_report, documents(id, paper, status, signed_copies(id))").eq("owner_id", me).eq("no_report", false).lte("starts_on", today()).order("starts_on", { ascending: false }).limit(20);
  return (data ?? []).flatMap((e) => {
    const ago = reportDue(e, today()), report = e.documents.find((d) => d.paper === "report");
    return ago === null || (report && (!["draft", "rejected"].includes(report.status) || report.signed_copies.length)) ? [] : [{ id: e.id, name: e.name, ago, started: !!report }];
  });
}
