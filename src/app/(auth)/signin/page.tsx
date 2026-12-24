import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/auth-forms";
import { adminDb } from "@/lib/supabase/server";
export const metadata: Metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const { count } = await adminDb().from("profiles").select("id", { count: "exact", head: true });
  if (count === 0) redirect("/setup");
  return <SignInForm next={q.next} note={q.closed ? "This account has been closed. Ask an administrator if that's a mistake." : undefined} />;
}
