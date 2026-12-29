import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/supabase/server";
import { localPath } from "@/lib/utils";

/** Google, and the link in a confirmation email, bring people back here with a one-time code. Only the browser that started can use it. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, code = q.get("code"), from = q.get("from"), stopped = from === "email" ? "link" : from === "reset" ? "reset" : "1";
  const to = (path: string) => NextResponse.redirect(new URL(path, request.nextUrl.origin));
  if (code) {
    const { error } = await (await db()).auth.exchangeCodeForSession(code);
    if (!error) return to(localPath(q.get("next") ?? undefined));
    console.error("coming back:", error.code, error.message);
    return to(`/signin?stopped=${stopped}`);
  }
  // The database turned the new account away: joining is closed.
  return to(/saving new user/i.test(q.get("error_description") ?? "") ? "/signin?stopped=new" : `/signin?stopped=${stopped}`);
}
