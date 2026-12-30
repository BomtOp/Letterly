"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Eraser, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { PictureBox } from "./upload";
import { Segmented } from "./ui/bits";
import { Button } from "./ui/button";
import { removeMySignature, saveMySignature } from "@/lib/actions/library";
import { shrink } from "@/lib/shrink";

export async function sendSignature(file: File) {
  const f = new FormData();
  f.set("file", await shrink(file));
  return saveMySignature(f).catch(() => ({ ok: false as const, error: "The signature didn't upload. The picture may be too large." }));
}

/** One line of ink: from, bend, to, and how thick. */
type Bit = [number, number, number, number, number, number, number];
/** Everything done on the pad in order, so each step can be taken back, wiping it included. */
type Step = Bit[] | "wiped";
const inkOf = (steps: Step[]) => steps.slice(steps.lastIndexOf("wiped") + 1) as Bit[][];
function ink(k: CanvasRenderingContext2D, [ax, ay, bx, by, cx, cy, w]: Bit) {
  k.strokeStyle = "#151a3a"; k.lineCap = k.lineJoin = "round"; k.lineWidth = w;
  k.beginPath(); k.moveTo(ax, ay); k.quadraticCurveTo(bx, by, cx, cy); k.stroke();
}
type Pen = { x: number; y: number; w: number; t: number; mx: number; my: number };
/** Sign with a finger, a pen or the mouse. The line thins as the hand speeds up, as ink does. */
function SignaturePad({ onFile }: { onFile: (f: File | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), last = useRef<Pen | null>(null), line = useRef<Bit[]>([]), turn = useRef(0);
  const [steps, setSteps] = useState<Step[]>([]);
  const some = inkOf(steps).length > 0;
  useEffect(() => {
    const c = canvas.current!;
    // Big enough to print sharply, and kept through a change of window size.
    c.width = c.clientWidth * 3; c.height = c.clientHeight * 3;
  }, []);
  const spot = (e: { clientX: number; clientY: number }) => { const c = canvas.current!, r = c.getBoundingClientRect(); return { x: ((e.clientX - r.left) * c.width) / r.width, y: ((e.clientY - r.top) * c.height) / r.height }; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button || last.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = spot(e), dot: Bit = [p.x, p.y, p.x, p.y, p.x + 0.01, p.y, 6.8];
    ink(e.currentTarget.getContext("2d")!, dot); line.current = [dot];
    last.current = { ...p, w: 7, t: e.timeStamp, mx: p.x, my: p.y };
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const k = e.currentTarget.getContext("2d")!, all = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const v of all.length ? all : [e.nativeEvent]) {
      const a: Pen = last.current!, p = spot(v), far = Math.hypot(p.x - a.x, p.y - a.y);
      if (far < 2) continue;
      const speed = far / Math.max(1, v.timeStamp - a.t), w = a.w * 0.7 + Math.max(3.6, Math.min(8.5, 9 - speed * 0.9)) * 0.3;
      const mx = (a.x + p.x) / 2, my = (a.y + p.y) / 2;
      const bit: Bit = [a.mx, a.my, a.x, a.y, mx, my, w];
      ink(k, bit); line.current.push(bit);
      last.current = { ...p, w, t: v.timeStamp, mx, my };
    }
  };
  /** Hands over what is on the pad. A picture still being made for an older step is dropped. */
  const hand = (next: Step[]) => {
    const mine = ++turn.current, c = canvas.current!;
    setSteps(next);
    if (!inkOf(next).length) return onFile(null);
    const paper = document.createElement("canvas");
    paper.width = c.width; paper.height = c.height;
    const k = paper.getContext("2d")!;
    k.fillStyle = "#fff"; k.fillRect(0, 0, c.width, c.height); k.drawImage(c, 0, 0);
    paper.toBlob((b) => b && mine === turn.current && onFile(new File([b], "signature.png", { type: "image/png" })), "image/png");
  };
  const up = () => { if (!last.current) return; last.current = null; hand([...steps, line.current]); };
  const redraw = (next: Step[]) => {
    if (last.current) return;
    const c = canvas.current!, k = c.getContext("2d")!;
    k.clearRect(0, 0, c.width, c.height);
    for (const l of inkOf(next)) for (const b of l) ink(k, b);
    hand(next);
  };
  const undo = () => { if (steps.length) redraw(steps.slice(0, -1)); };
  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z" || !steps.length) return;
    if (e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable=true]")) return;
    e.preventDefault(); undo();
  });
  useEffect(() => { const on = (e: KeyboardEvent) => keys(e); addEventListener("keydown", on); return () => removeEventListener("keydown", on); }, []);
  return (
    <div className="grid gap-2">
    <div className="relative h-40 overflow-hidden rounded-[16px] border-[2.5px] border-ink bg-white">
      <span aria-hidden className="pointer-events-none absolute inset-x-6 bottom-10 border-t-2 border-dashed border-line-strong" />
      {!some && <span className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-sm text-mute">Sign on the line</span>}
      <canvas ref={canvas} aria-label="Sign here with a finger, a pen or the mouse" role="img" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="absolute inset-0 size-full cursor-crosshair touch-none" />
    </div>
    <div className="flex justify-end gap-2">
      <Button type="button" size="sm" disabled={!steps.length} onClick={undo}><Undo2 aria-hidden />Undo</Button>
      <Button type="button" size="sm" variant="ghost" disabled={!some} onClick={() => redraw([...steps, "wiped"])}><Eraser aria-hidden />Clear all</Button>
    </div>
    </div>
  );
}

/** Two ways to give a signature: write it here, or a picture of one on paper. */
export function SignaturePicker({ onFile }: { onFile: (f: File | null) => void }) {
  const [how, setHow] = useState<"draw" | "photo">("draw");
  const [file, setFile] = useState<File | null>(null);
  const take = (f: File | null) => { setFile(f); onFile(f); };
  return (
    <div className="grid gap-3">
      <Segmented label="How to add your signature" value={how} onChange={(v) => { if (v === how) return; setHow(v); take(null); }} options={[{ value: "draw", label: "Sign here" }, { value: "photo", label: "Use a photo" }]} />
      {how === "draw" ? <SignaturePad onFile={take} /> : <PictureBox file={file} onFile={take} hint="A photo of it on plain paper is fine. The paper is taken away." />}
    </div>
  );
}

/** Your own signature: see it, change it, or take it away. */
export function SignatureForm({ image }: { image?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const save = async () => {
    setBusy("save");
    const r = await sendSignature(file!);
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
      <SignaturePicker onFile={setFile} />
      <div className="flex gap-2"><Button variant="solid" busy={busy === "save"} disabled={!file} onClick={save}>Save signature</Button>{changing && <Button variant="ghost" onClick={() => { setChanging(false); setFile(null); }}>Cancel</Button>}</div>
    </div>
  );
}
