import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SetUpForm } from "@/components/auth-forms";
import { adminDb } from "@/lib/supabase/server";
export const metadata: Metadata = { title: "Set up" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const { count } = await adminDb().from("profiles").select("id", { count: "exact", head: true });
  if (count) redirect("/signin");
  return <SetUpForm />;
}
