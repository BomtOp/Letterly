import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth-forms";
import { googleReady } from "@/lib/google";
import { adminDb } from "@/lib/supabase/server";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const { count } = await adminDb().from("profiles").select("id", { count: "exact", head: true });
  if (count === 0) redirect("/setup");
  const [google, { data: i }] = await Promise.all([googleReady(), adminDb().from("institution").select("open_signup").single()]);
  const note = q.closed ? "This account has been closed. Ask an administrator if that's a mistake." : q.stopped === "new" ? "That Google account isn't on letterly, and new people can't join just now." : q.stopped ? "Google sign-in didn't finish. Try again." : undefined;
  return <SignInForm next={q.next} note={note} google={google} open={i?.open_signup} />;
}
