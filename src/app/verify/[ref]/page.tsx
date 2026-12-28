import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, FileText, ShieldAlert } from "lucide-react";
import { Wordmark } from "@/components/wordmark";
import { sealed, sealId } from "@/lib/proof";
import { adminDb } from "@/lib/supabase/server";
import { day } from "@/lib/utils";
import { CATEGORIES } from "@/lib/words";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Verify a letter", robots: { index: false, follow: false } };

export default async function VerifyPage({ params }: { params: Promise<{ ref: string }> }) {
  const code = (await params).ref, id = sealId(code);
  const admin = adminDb();
  const { data: found } = id
    ? await admin
        .from("documents")
        .select("id, title, ref_no, status, category, doc_date, issued_at, context, round")
        .eq("id", id)
        .maybeSingle()
    : { data: null };
  const doc = found?.ref_no && sealed(code, found.id, found.ref_no) ? found : null;

  const approvals = doc
    ? (await admin
        .from("approvals")
        .select("name, acted_by_name, acted_at, status")
        .eq("document_id", doc.id)
        .eq("round", doc.round)
        .eq("status", "approved")
        .order("position")).data ?? []
    : [];

  const org = (doc?.context as { institution?: { name?: string } } | null)?.institution?.name;

  return (
    <main className="min-h-dvh bg-ground px-5 py-12">
      <div className="mx-auto max-w-lg">
        <Link href="/" className="mb-8 inline-block"><Wordmark /></Link>
        <div className="panel p-7">
          {doc && doc.status === "issued" ? (
            <>
              <div className="flex items-center gap-3 text-ink">
                <CheckCircle2 className="size-7 shrink-0 text-emerald-600" />
                <div>
                  <h1 className="text-2xl">Verified document</h1>
                  <p className="text-sm text-mute">Issued officially{org ? ` by ${org}` : ""}.</p>
                </div>
              </div>
              <dl className="mt-6 grid gap-3 border-t border-line pt-5 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-mute">Reference No.</dt><dd className="tnum font-bold">{doc.ref_no}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-mute">Title</dt><dd className="text-right font-semibold">{doc.title}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-mute">Category</dt><dd>{CATEGORIES[doc.category]}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-mute">Document date</dt><dd className="tnum">{day(doc.doc_date)}</dd></div>
                {doc.issued_at && <div className="flex justify-between gap-4"><dt className="text-mute">Issued on</dt><dd className="tnum">{day(doc.issued_at)}</dd></div>}
              </dl>
              {approvals.length > 0 && (
                <div className="mt-6 border-t border-line pt-5">
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-mute">Approved by</h2>
                  <ul className="grid gap-2 text-sm">
                    {approvals.map((a, i) => (
                      <li key={i} className="flex items-center justify-between rounded-control bg-ground px-3.5 py-2">
                        <span className="font-semibold">{a.acted_by_name || a.name}</span>
                        {a.acted_at && <span className="tnum text-xs text-mute">{day(a.acted_at)}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 size-7 shrink-0 text-danger" />
              <div>
                <h1 className="text-2xl">Not verified</h1>
                <p className="mt-1.5 text-sm text-mute">
                  This code doesn&rsquo;t match any letter issued on letterly. Ask whoever gave you the letter for the original.
                </p>
              </div>
            </div>
          )}
        </div>
        <p className="mt-6 flex items-center justify-center gap-2 text-xs text-mute">
          <FileText className="size-3.5" /> Powered by letterly.
        </p>
      </div>
    </main>
  );
}
