"use client";
import { useState } from "react";
import { toast } from "sonner";
import { PictureBox } from "./upload";
import { Button } from "./ui/button";
import { removeMySignature, saveMySignature } from "@/lib/actions/library";
import { shrink } from "@/lib/shrink";

/** Your own signature: see it, change it, or take it away. */
export function SignatureForm({ image }: { image?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const save = async () => {
    setBusy("save");
    const f = new FormData();
    f.set("file", await shrink(file!));
    const r = await saveMySignature(f).catch(() => ({ ok: false as const, error: "The signature didn't upload. The picture may be too large." }));
    setBusy(null);
    if (!r.ok) return void toast.error(r.error);
    setFile(null); setChanging(false); toast("Signature saved. Your letters now carry it.");
  };
  const remove = async () => {
    setBusy("remove");
    const r = await removeMySignature();
    setBusy(null);
    if (r.ok) toast("Signature removed"); else toast.error(r.error);
  };
  if (image && !changing) return (
    <div className="grid gap-4">
      <img src={image} alt="Your signature" className="h-24 max-w-full justify-self-start object-contain object-left" />
      <div className="flex gap-2"><Button size="sm" onClick={() => setChanging(true)}>Change</Button><Button size="sm" variant="danger" busy={busy === "remove"} onClick={remove}>Remove</Button></div>
    </div>
  );
  return (
    <div className="grid gap-4">
      <PictureBox file={file} onFile={setFile} hint="A photo of it on plain paper is fine. The paper is taken away." />
      <div className="flex gap-2"><Button variant="solid" busy={busy === "save"} disabled={!file} onClick={save}>Save signature</Button>{changing && <Button variant="ghost" onClick={() => { setChanging(false); setFile(null); }}>Cancel</Button>}</div>
    </div>
  );
}
