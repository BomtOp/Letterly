import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const APP = /^\/(home|documents|events|door|approvals|templates|brand|letterheads|directory|settings|account|play|welcome)(\/|$)/;

/** Keeps the session fresh, and sends people who aren't signed in to the sign-in page. Pages check again themselves. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (all, headers) => {
        for (const c of all) request.cookies.set(c.name, c.value);
        response = NextResponse.next({ request });
        for (const c of all) response.cookies.set(c.name, c.value, c.options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims && APP.test(request.nextUrl.pathname)) {
    const to = request.nextUrl.clone();
    to.pathname = "/signin";
    to.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    const away = NextResponse.redirect(to);
    for (const c of response.cookies.getAll()) away.cookies.set(c);
    return away;
  }
  return response;
}
/** Not the front page: it is a finished file, and this would make every visitor wait for a server. */
export const config = { matcher: ["/((?!$|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|webp|woff2)$).*)"] };
