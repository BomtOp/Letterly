"use client";
import { useRef, useState } from "react";
import { FileText, ImageIcon, LoaderCircle, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { useWho } from "./ai-who";
import { Button } from "./ui/button";
import { PAPERS } from "@/lib/papers";
import { READS, type Read } from "@/lib/read-file";
import { cn } from "@/lib/utils";

const ROOM = 3_400_000; // The host turns away requests over 4.5 MB, and the page goes along too.
/** Pictures small enough to go together. */
async function light(list: File[]): Promise<File[]> {
  if (list.reduce((n, f) => n + f.size, 0) <= ROOM) return list;
  return Promise.all(list.map(async (f) => {
    const p = await createImageBitmap(f), k = Math.min(1, 1100 / Math.max(p.width, p.height)), canvas = document.createElement("canvas");
    canvas.width = Math.round(p.width * k); canvas.height = Math.round(p.height * k);
    canvas.getContext("2d")!.drawImage(p, 0, 0, canvas.width, canvas.height);
    p.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.72));
    return blob ? new File([blob], f.name, { type: "image/jpeg" }) : f;
  }));
}
/** A request and what was attached to it, the way the server takes them. */
export async function pack(ask: Record<string, unknown>, files: Read[]): Promise<FormData> {
  const form = new FormData();
  let room = PAPERS.words;
  form.set("ask", JSON.stringify({ ...ask, papers: files.filter((f) => f.text).map((f) => { const text = f.text.slice(0, room); room -= text.length; return { name: f.name.replace(/[_-]+/g, " ").slice(0, 200), text }; }) }));
  for (const p of await light(files.flatMap((f) => f.pictures))) form.append("picture", p);
  return form;
}

export function useFiles() {
  const [list, setList] = useState<Read[]>([]), [reading, setReading] = useState(0);
  const now = useRef<Read[]>([]);
  const put = (next: Read[]) => { now.current = next; setList(next); };
  const add = async (files: File[]) => {
    if (!files.length) return;
    setReading((n) => n + files.length);
    const { readFile, Unread } = await import("@/lib/read-file");
    for (const f of files) {
      try {
        if (now.current.length >= PAPERS.files) throw new Unread(`Letterly reads ${PAPERS.files} files at a time. Take one off first.`);
        const got = await readFile(f);
        if ([...now.current, got].flatMap((x) => x.pictures).length > PAPERS.pictures) throw new Unread(`Letterly can look at ${PAPERS.pictures} pictures or scanned pages at a time, and ${f.name} goes over that.`);
        put([...now.current, got]);
        const long = now.current.reduce((n, x) => n + x.text.length, 0) > PAPERS.words;
        if (got.note || long) toast(got.note ?? "That's more than fits in one go, so the end of it won't be read.");
      } catch (e) {
        if (!(e instanceof Unread)) console.error(e);
        toast.error(e instanceof Unread ? e.message : `${f.name} couldn't be read. Try another copy of it.`);
      } finally { setReading((n) => n - 1); }
    }
  };
  /** Files pasted or dropped anywhere on the box they belong to. */
  const [over, setOver] = useState(false);
  const zone = {
    onPaste: (e: React.ClipboardEvent) => { const f = [...e.clipboardData.files]; if (f.length && !e.clipboardData.getData("text/plain")) { e.preventDefault(); void add(f); } },
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) setOver(false); },
    onDrop: (e: React.DragEvent) => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); } },
  };
  return { list, reading: reading > 0, over, zone, add, drop: (f: Read) => put(now.current.filter((x) => x !== f)) };
}
type Files = ReturnType<typeof useFiles>;

export function Attach({ files, disabled, size = "sm" }: { files: Files; disabled?: boolean; size?: "sm" | "md" }) {
  const input = useRef<HTMLInputElement>(null);
  return <>
    <Button size={size} disabled={disabled} onClick={() => input.current?.click()}><Paperclip aria-hidden />Add files or photos</Button>
    <input ref={input} type="file" aria-label="Files or photos for the AI to read" multiple hidden accept={READS} onChange={(e) => { void files.add([...(e.target.files ?? [])]); e.target.value = ""; }} />
  </>;
}
const size = (f: Read) => (f.pictures.length ? (f.text ? `text and ${f.pictures.length} scanned` : f.pictures.length > 1 ? `${f.pictures.length} pages` : "picture") : `${f.text.trim().split(/\s+/).length.toLocaleString("en-IN")} words`);
/** What is attached, and a plain warning where letterly can't hold names back. */
export function Attached({ files, disabled, className }: { files: Files; disabled?: boolean; className?: string }) {
  const { main } = useWho();
  if (!files.list.length && !files.reading) return null;
  return (
    <div className={cn("grid gap-2", className)}>
      {files.list.length > 0 && <ul aria-label="Attached" className="flex flex-wrap gap-2">{files.list.map((f, i) => (
        <li key={i} className="flex max-w-full items-center gap-2 rounded-[11px] border-2 border-ink bg-surface py-1 pl-2.5 pr-1 text-[13px] font-semibold animate-in fade-in zoom-in-95 duration-150">
          {f.pictures.length && !f.text ? <ImageIcon aria-hidden className="size-4 shrink-0" /> : <FileText aria-hidden className="size-4 shrink-0" />}
          <span className="min-w-0 truncate">{f.name}</span><span className="shrink-0 font-medium text-mute">{size(f)}</span>
          <button type="button" disabled={disabled} aria-label={`Take off ${f.name}`} onClick={() => files.drop(f)} className="grid size-7 shrink-0 place-items-center rounded-lg hover:bg-sand-soft disabled:opacity-45"><X aria-hidden className="size-4" /></button>
        </li>))}</ul>}
      <p role="status" className={files.reading ? "flex items-center gap-2 text-sm font-semibold" : "sr-only"}>{files.reading && <><LoaderCircle aria-hidden className="size-4 animate-spin" />Reading the file</>}</p>
      {files.list.some((f) => f.pictures.length) && <p className="text-[13px] font-semibold leading-snug">Photos and scanned pages go to {main}&rsquo;s AI as they are, names included. Leave out any with private details.</p>}
    </div>
  );
}
