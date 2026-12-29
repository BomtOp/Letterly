import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth-forms";
import { joining } from "@/lib/joining";
import { adminDb } from "@/lib/supabase/server";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const { count } = await adminDb().from("profiles").select("id", { count: "exact", head: true });
  if (count === 0) redirect("/setup");
  const note = q.closed ? "This account has been closed. Ask an administrator if that's a mistake." : q.stopped === "new" ? "That Google account isn't on letterly, and new people can't join just now." : q.stopped === "link" ? "That link didn't work here. If you've just confirmed your email, sign in below. Links work once, and only for a while." : q.stopped === "reset" ? "That link didn't work here. Links work once, only for a while, and only in the browser that asked for them. Ask for a new one below." : q.stopped ? "Google sign-in didn't finish. Try again." : undefined;
  return <SignInForm next={q.next} note={note} doors={await joining()} />;
}
