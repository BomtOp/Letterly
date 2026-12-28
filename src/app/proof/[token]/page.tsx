import Link from "next/link";
import { Eye, ShieldAlert } from "lucide-react";
import { Pages } from "@/components/doc/page-view";
import { Wordmark } from "@/components/wordmark";
import { fileLinks, toData, type DocumentRow } from "@/lib/documents";
import { verifyProofToken } from "@/lib/proof";
import { adminDb } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ProofPage({ params }: { params: Promise<{ token: string }> }) {
  const verified = verifyProofToken((await params).token);
  if (!verified) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ground px-5">
        <div className="panel max-w-md p-7 text-center">
          <ShieldAlert className="mx-auto mb-3 size-8 text-danger" />
          <h1 className="text-2xl">Proof link expired</h1>
          <p className="mt-2 text-sm text-mute">This read-only preview link is invalid or has expired. Ask the writer to share a fresh link.</p>
          <Link href="/" className="mt-5 inline-block text-sm font-semibold underline underline-offset-4">Go to letterly.</Link>
        </div>
      </div>
    );
  }

  const admin = adminDb();
  const [{ data: row }, { data: files }] = await Promise.all([
    admin.from("documents").select("*").eq("id", verified.id).maybeSingle(),
    admin.from("document_files").select("id, path, width, height").eq("document_id", verified.id),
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

  const currentV = typeof (row.layout as Record<string, unknown> | null)?.proofVersion === "number"
    ? ((row.layout as Record<string, unknown>).proofVersion as number)
    : 1;
  if (verified.v !== currentV) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-ground px-5">
        <div className="panel max-w-md p-7 text-center">
          <ShieldAlert className="mx-auto mb-3 size-8 text-danger" />
          <h1 className="text-2xl">Proof link revoked</h1>
          <p className="mt-2 text-sm text-mute">The writer has turned off this proof link.</p>
          <Link href="/" className="mt-5 inline-block text-sm font-semibold underline underline-offset-4">Go to letterly.</Link>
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
          <Eye className="size-3.5" /> Read-only proof
        </span>
      </header>
      <main className="dots mx-auto px-4 py-8">
        <div className="mx-auto max-w-fit">
          <Pages data={data} links={links} />
        </div>
      </main>
    </div>
  );
}
