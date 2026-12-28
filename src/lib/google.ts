import "server-only";
import { env } from "./env";

/** Whether Google sign-in has been set up in Supabase. Asked rather than configured, so the button appears by itself. */
export async function googleReady(): Promise<boolean> {
  try {
    const r = await fetch(`${env.url}/auth/v1/settings`, { headers: { apikey: env.key }, next: { revalidate: 60 }, signal: AbortSignal.timeout(4000) });
    return r.ok && ((await r.json()) as { external?: { google?: boolean } }).external?.google === true;
  } catch { return false; }
}
