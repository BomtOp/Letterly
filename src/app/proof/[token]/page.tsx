import type { Metadata } from "next";
import Link from "next/link";
import { Eye, ShieldAlert } from "lucide-react";
import { Pages } from "@/components/doc/page-view";
import { Wordmark } from "@/components/wordmark";
import { fileLinks, toData, type DocumentRow } from "@/lib/documents";
import { adminDb } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Proof", robots: { index: false, follow: false } };

export default async function ProofPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = adminDb();
  const { data: link } = /^[0-9a-f]{32}$/.test(token) ? await admin.from("proof_links").select("document_id").eq("key", token).gt("expires_at", new Date().toISOString()).maybeSingle() : { data: null };
  if (!link) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ground px-5">
        <div className="panel max-w-md p-7 text-center">
          <ShieldAlert aria-hidden className="mx-auto mb-3 size-8 text-danger" />
          <h1 className="text-2xl">This link doesn&rsquo;t work any more</h1>
          <p className="mt-2 text-sm text-mute">It ran out after 7 days, or the writer turned it off. Ask them for a new one.</p>
          <Link href="/" className="mt-5 inline-block text-sm font-semibold underline underline-offset-4">Go to letterly.</Link>
        </div>
      </div>
    );
  }
  const [{ data: row }, { data: files }] = await Promise.all([
    admin.from("documents").select("*").eq("id", link.document_id).maybeSingle(),
    admin.from("document_files").select("id, path, width, height").eq("document_id", link.document_id),
  ]);

  if (!row) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ground px-5">
        <div className="panel max-w-md p-7 text-center">
          <h1 className="text-2xl">Document not found</h1>
          <p className="mt-2 text-sm text-mute">This draft may have been deleted.</p>
        </div>
      </div>
    );
  }

  const fileMap = Object.fromEntries((files ?? []).map((f) => [f.id, { path: f.path, w: f.width, h: f.height }]));
  const data = toData(row as DocumentRow, fileMap);
  if (row.status !== "issued" && row.status !== "approved") data.watermark = "PROOF";
  const links = await fileLinks(fileMap);

  return (
    <div className="min-h-dvh bg-sunk">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b-2 border-ink bg-surface px-5">
        <Link href="/"><Wordmark /></Link>
        <span className="flex items-center gap-1.5 rounded-full border border-ink/20 bg-sand-soft px-3 py-1 text-xs font-bold text-ink">
          <Eye aria-hidden className="size-3.5" /> Read-only proof
        </span>
      </header>
      <main className="dots mx-auto px-4 py-8">
        <h1 className="sr-only">{data.title}</h1>
        <div className="mx-auto w-full max-w-[880px]">
          <Pages data={data} links={links} />
        </div>
      </main>
    </div>
  );
}
