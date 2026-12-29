import "server-only";
import { contextFor } from "./context";
import { getCollege } from "./library";
import { readSpan, RECORD_LAYOUT, type Done } from "./record";
import type { Profile } from "./session";
import { db } from "./supabase/server";
import { today } from "./utils";
import { isOffice } from "./words";

/** A club's events in one year, as far as this person may see them, and whether that is all of them. */
export async function clubYear(me: Profile, club: string | null, year?: string | null) {
  const span = readSpan(year, today()), c = await getCollege(), unit = c.clubs.find((x) => x.id === club) ?? null;
  const { data, error } = await (await db()).rpc("events_between", { p_club: (unit?.id ?? null) as string, p_from: span.from, p_to: span.to });
  if (error) throw new Error(error.message);
  return { span, club: unit, events: data as unknown as Done[], everyone: !!unit && (isOffice(me.role) || (me.role === "club_head" && me.club_id === unit.id)), college: c, context: contextFor(c, me, RECORD_LAYOUT, { department_id: me.department_id ?? unit?.department_id, club_id: unit?.id }) };
}
