import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/auth-forms";
import { joining } from "@/lib/joining";
import { getMe } from "@/lib/session";
import { adminDb } from "@/lib/supabase/server";
export const metadata: Metadata = { title: "Create an account" };
export default async function Page() {
  const [me, { count }, doors] = await Promise.all([getMe(), adminDb().from("profiles").select("id", { count: "exact", head: true }), joining()]);
  if (count === 0) redirect("/setup");
  if (me?.active) redirect("/home");
  return <SignUpForm doors={doors} />;
}
