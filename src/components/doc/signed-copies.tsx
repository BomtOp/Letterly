"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FileCheck2, ImageUp, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { PICTURES } from "@/lib/heic";
import { addSignedCopy, removeSignedCopy } from "@/lib/actions/documents";
import { shrink } from "@/lib/shrink";
import { day } from "@/lib/utils";

export type SignedCopy = { id: string; name: string; by: string; at: string; url: string };
/** The paper that was signed by hand, scanned or photographed, kept with its letter. */
export function SignedCopies({ id, list, canAdd }: { id: string; list: SignedCopy[]; canAdd: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drop, setDrop] = useState<SignedCopy | null>(null);
  const add = async (files: File[]) => {
    setBusy(true);
    let added = 0;
    for (const file of files) {
      const form = new FormData();
      form.set("id", id); form.set("file", file.type === "application/pdf" ? file : await shrink(file));
      const r = file.type === "application/pdf" && file.size > 4_000_000 ? { ok: false as const, error: `${file.name} is over 4 MB. Scan it at a lower quality, or add photos of the pages.` }
        : await addSignedCopy(form).catch(() => ({ ok: false as const, error: `${file.name} didn't upload. Check your connection and try again.` }));
      if (r.ok) added++; else toast.error(r.error);
    }
    setBusy(false);
    if (added) { toast("Signed copy added"); router.refresh(); }
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
      {list.map((c) => (
        <div key={c.id} className="flex items-center gap-3 rounded-control border-2 border-ink py-2 pl-3 pr-1.5 text-sm">
          <FileCheck2 className="size-5 shrink-0" />
          <a href={c.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 leading-tight hover:underline"><b className="block truncate font-semibold">{c.name}</b><span className="block truncate text-[13px] text-mute">{c.by}, {day(c.at)}</span></a>
          {canAdd && <button type="button" aria-label={`Remove ${c.name}`} onClick={() => setDrop(c)} className="grid size-8 shrink-0 place-items-center rounded-lg text-mute hover:bg-sand-soft hover:text-ink"><X className="size-4" /></button>}
        </div>
      ))}
      {canAdd && <>
        {!list.length && <p className="text-sm text-mute">Signed on paper? Add a scan or a photo and it stays with this letter.</p>}
        <Button size="sm" busy={busy} className="justify-self-start" onClick={() => input.current?.click()}>{!busy && <ImageUp />}Add the signed copy</Button>
        <input ref={input} type="file" accept={`application/pdf,${PICTURES}`} multiple hidden onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void add(f); }} />
      </>}
      <Dialog open={!!drop} onOpenChange={(o) => !o && setDrop(null)} title="Remove this signed copy?" description="The scan is deleted for good. The letter stays."
        footer={<><Button onClick={() => setDrop(null)}>Keep it</Button><Button variant="danger" busy={busy} onClick={async () => { setBusy(true); const r = await removeSignedCopy({ id: drop!.id }); setBusy(false); setDrop(null); if (r.ok) router.refresh(); else toast.error(r.error); }}>Remove</Button></>} />
    </div>
  );
}
