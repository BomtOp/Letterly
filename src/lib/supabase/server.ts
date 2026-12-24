import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { env } from "@/lib/env";

/** Acts as the person who is signed in, so row level security decides what comes back. */
export async function db() {
  const jar = await cookies();
  return createServerClient<Database>(env.url, env.key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        try { for (const c of all) jar.set(c.name, c.value, c.options); } catch { /* Pages can't set cookies; the proxy refreshes them. */ }
      },
    },
  });
}

/** Skips row level security. Check who is asking before every use. */
export const adminDb = () => createClient<Database>(env.url, env.secret, { auth: { persistSession: false, autoRefreshToken: false } });
