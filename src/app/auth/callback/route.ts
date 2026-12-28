import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase/server";
import { localPath } from "@/lib/utils";

/** Google sends people back here with a one-time code, which only the browser that started can use. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, code = q.get("code");
  const to = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl.origin));
  if (code) {
    const { error } = await (await db()).auth.exchangeCodeForSession(code);
    if (!error) return to(localPath(q.get("next") ?? undefined));
    console.error("google:", error.code, error.message);
    return to("/signin?stopped=1");
  }
  // The database turned the new account away: joining is closed.
  return to(/saving new user/i.test(q.get("error_description") ?? "") ? "/signin?stopped=new" : "/signin?stopped=1");
}
