import "server-only";
import { env } from "./env";
import { adminDb } from "./supabase/server";

/** How people can get in just now. Asked of Supabase and the college's settings, so each way in appears by itself once it works. */
export async function joining(): Promise<{ google: boolean; open: boolean; email: boolean; /** A mailbox is connected, so links can be sent. */ mail: boolean }> {
  const [auth, { data: i }] = await Promise.all([signInSettings(), adminDb().from("institution").select("open_signup, email_signup").single()]);
  const google = auth?.external?.google === true, email = !!i?.open_signup && i.email_signup;
  return { google, email, mail: !!i?.email_signup, open: !!i?.open_signup && (google || email) };
}
async function signInSettings() {
  try {
    const r = await fetch(`${env.url}/auth/v1/settings`, { headers: { apikey: env.key }, next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
    return r.ok ? ((await r.json()) as { external?: { google?: boolean } }) : null;
  } catch { return null; }
}
