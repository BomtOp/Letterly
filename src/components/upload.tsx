"use client";
import { useRef, useState } from "react";
import { ImageUp } from "lucide-react";
import { toast } from "sonner";
import { Toggle } from "./ui/bits";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input } from "./ui/field";
import { Select } from "./ui/select";
import { PICTURES, plainPicture } from "@/lib/heic";
import { uploadAsset } from "@/lib/actions/library";
import { shrink } from "@/lib/shrink";
import { cn } from "@/lib/utils";
import type { AssetKind } from "@/lib/words";

/** A place to drop one picture. Shows it on the page's own white, as it will print. */
export function PictureBox({ file, onFile, hint }: { file: File | null; onFile: (f: File) => void; hint: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState("");
  const [over, setOver] = useState(false);
  const take = async (given?: File) => { if (!given) return; const f = await plainPicture(given); setSrc((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); }); onFile(f); };
  return (
    <button type="button" onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
      className={cn("grid min-h-40 w-full place-items-center rounded-[16px] border-[2.5px] border-dashed border-ink bg-surface p-5 text-center hover:bg-sand-soft", over && "border-ink bg-sand-soft", file && "border-solid")}>
      {file && src ? <img src={src} alt="The picture you chose" onError={() => { setSrc(""); toast.error("That file isn't a picture we can read. Use a PNG, JPG or WebP."); }} className="max-h-40 max-w-full object-contain" /> : <span><ImageUp className="mx-auto mb-2 size-6 text-mute" /><b className="block font-semibold">Choose a picture, or drop it here</b><span className="text-sm text-mute">{hint}</span></span>}
      <input ref={input} type="file" accept={PICTURES} hidden onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
    </button>
  );
}

export type Slot = { kind: AssetKind; title: string; name: string; department_id?: string; club_id?: string; hint?: string; units?: { label: string; options: { id: string; name: string }[]; field: "department_id" | "club_id" } };
export function UploadDialog({ slot, onClose }: { slot: Slot | null; onClose: () => void }) {
  return <Dialog open={!!slot} onOpenChange={(o) => !o && onClose()} title={slot?.title ?? ""}>{slot && <Form slot={slot} onClose={onClose} />}</Dialog>;
}
function Form({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState(slot.name);
  const [unit, setUnit] = useState("");
  const [clear, setClear] = useState(slot.kind !== "letterhead");
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const f = new FormData();
    f.set("kind", slot.kind); f.set("name", name); f.set("file", await shrink(file!)); f.set("use", "true"); f.set("clear", String(clear));
    if (slot.department_id) f.set("department_id", slot.department_id);
    if (slot.club_id) f.set("club_id", slot.club_id);
    if (slot.units) f.set(slot.units.field, unit);
    const r = await uploadAsset(f).catch(() => ({ ok: false as const, error: "The picture didn't upload. It may be too large." }));
    setBusy(false);
    if (r.ok) { toast("Uploaded. New documents will use it."); onClose(); } else toast.error(r.error);
  };
  return (
    <form onSubmit={send} className="grid gap-4 pb-2">
      <PictureBox file={file} onFile={(f) => { setFile(f); if (!name) setName(f.name.replace(/\.\w+$/, "").replace(/[-_]+/g, " ")); }} hint={slot.hint ?? "At least 1,000 pixels wide prints sharply. Up to 8 MB."} />
      {slot.units && <Field label={slot.units.label}>{(p) => <Select {...p} value={unit} onChange={setUnit} options={slot.units!.options.map((o) => ({ value: o.id, label: o.name }))} />}</Field>}
      <Field label="Name">{(p) => <Input {...p} value={name} required maxLength={120} onChange={(e) => setName(e.target.value)} />}</Field>
      {slot.kind !== "letterhead" && <Toggle label="Remove a plain background" checked={clear} onChange={setClear} />}
      <Button type="submit" variant="solid" className="justify-self-end" busy={busy} disabled={!file || !name.trim() || (!!slot.units && !unit)}>Upload</Button>
    </form>
  );
}
