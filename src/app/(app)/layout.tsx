import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { AiWho } from "@/components/ai-who";
import { aiReady, helpers } from "@/lib/helpers";
import { getMaker } from "@/lib/maker";
import { requireMe } from "@/lib/session";
import { db } from "@/lib/supabase/server";
import { isMember, isOffice } from "@/lib/words";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireMe();
  const s = await db();
  const [{ data: reviews }, { data: i }, { count }, maker] = await Promise.all([s.rpc("my_reviews"), s.from("institution").select("short_name").single(), s.from("departments").select("id", { count: "exact", head: true }), getMaker()]);
  if (!me.welcomed || !me.full_name || (!me.department_id && count && !isOffice(me.role) && !isMember(me.role))) redirect("/welcome");
  return <AiWho value={helpers()}><Shell ai={aiReady()} me={{ name: me.full_name, role: me.role }} untold={!me.told_at && me.role !== "super_admin"} waiting={reviews?.length ?? 0} college={i?.short_name ?? ""} maker={maker}>{children}</Shell></AiWho>;
}
