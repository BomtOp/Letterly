import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CheckPage } from "./check";
import { readCode } from "@/lib/certificate";
export const metadata: Metadata = { title: "Check a certificate" };
export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const said = [(await searchParams).code].flat()[0]?.trim() ?? "";
  if (said) redirect(`/certificate/${readCode(said) ?? encodeURIComponent(said.replace(/[^\w-]/g, "").slice(0, 40) || "none")}`);
  return <CheckPage />;
}
