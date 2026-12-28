import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { getMe } from "@/lib/session";
import { CATEGORIES, STATUSES } from "@/lib/words";

const csv = (v: unknown) => {
  const s = String(v ?? "").replace(/"/g, '""');
  return /[",\r\n]/.test(s) ? `"${s}"` : s;
};

export async function GET(request: Request) {
  if (!(await getMe())?.active) return NextResponse.json({ error: "Sign in to export the register." }, { status: 401 });
  const sp = new URL(request.url).searchParams;
  const supabase = await db();
  let q = supabase
    .from("documents")
    .select("ref_no, title, category, status, doc_date, issued_at, submitted_at, approved_at, plain_text, department:departments(name), club:clubs(name)")
    .order("doc_date", { ascending: false })
    .limit(2000);

  const status = sp.get("status");
  if (status && status !== "all") q = q.eq("status", status as never);
  const category = sp.get("category");
  if (category && category !== "all") q = q.eq("category", category as never);
  const from = sp.get("from");
  if (from) q = q.gte("doc_date", from);
  const to = sp.get("to");
  if (to) q = q.lte("doc_date", to);
  const search = sp.get("q")?.trim();
  if (search) q = q.or(`title.ilike.%${search}%,ref_no.ilike.%${search}%,plain_text.ilike.%${search}%`);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: "Couldn't export the register." }, { status: 500 });

  const header = ["Reference No.", "Title", "Category", "Status", "Document Date", "Issued On", "Department", "Club"];
  const rows = (data ?? []).map((r) => [
    r.ref_no ?? "",
    r.title,
    CATEGORIES[r.category] ?? r.category,
    STATUSES[r.status]?.label ?? r.status,
    r.doc_date,
    r.issued_at ? r.issued_at.slice(0, 10) : "",
    (r.department as { name?: string } | null)?.name ?? "",
    (r.club as { name?: string } | null)?.name ?? "",
  ]);

  const body = [header, ...rows].map((row) => row.map(csv).join(",")).join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="letterly-register-${stamp}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
