"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Copy, Download, Ellipsis, FileType2, Printer, Share, Sparkles, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Pages } from "./page-view";
import { useWarmPdf } from "./warm-pdf";
import { HistoryPanel, type Version } from "../editor/history-panel";
import { CopiesTable } from "../editor/copies";
import { Polish } from "../editor/fields-panel";
import { useAsk, Working } from "../ai";
import { sumUp } from "@/lib/actions/ai";
import { SignedCopies, type SignedCopy } from "./signed-copies";
import { StatusTag } from "../status";
import { ThemeButton } from "../theme";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, Textarea } from "../ui/field";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import type { DocumentData } from "@/engine/types";
import { cheer } from "@/lib/burst";
import { decideDocument, duplicateDocument, issueDocument, startReview, withdrawDocument } from "@/lib/actions/documents";
import type { Abilities } from "@/lib/documents";
import { sharePdf, useCanShare } from "@/lib/share";
import { cn, dayTime } from "@/lib/utils";
import type { Status } from "@/lib/words";

export type Step = { name: string; status: "pending" | "approved" | "rejected" | "skipped" | "withdrawn"; who: string; at: string | null; comment: string; override: boolean };
export type Event = { id: number; who: string; text: string; detail: string; at: string };

export function Viewer({ id, data, links, status, can, owner, steps, events, versions, mine, signs, ai }: { ai: boolean;
  id: string; data: DocumentData; links: Record<string, string>; status: Status; can: Abilities; owner: string; steps: Step[]; events: Event[]; versions: Version[]; mine: boolean; signs: { list: SignedCopy[]; canAdd: boolean };
}) {
  const router = useRouter();
  useWarmPdf(id);
  const canShare = useCanShare();
  const [note, setNote] = useState("");
  const [ask, setAsk] = useState<"back" | "issue" | "withdraw" | null>(null);
  const [busy, setBusy] = useState("");
  const opened = useRef(false);
  useEffect(() => { if (can.review && status === "submitted" && !opened.current) { opened.current = true; void startReview({ id }); } }, [can.review, status, id]);
  const run = async <T,>(name: string, go: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, then: (d: T) => void) => {
    setBusy(name);
    const r = await go();
    setBusy("");
    if (r.ok) { setAsk(null); then(r.data); } else toast.error(r.error);
  };
  const decide = (approve: boolean) => run(approve ? "yes" : "no", () => decideDocument({ id, approve, comment: note }), () => { toast(approve ? "Approved" : "Sent back for changes"); if (approve) cheer(); setNote(""); router.refresh(); });
  const { busy: reading, run: ask2 } = useAsk();
  const [gist, setGist] = useState<{ summary: string; look: string[] } | null>(null);
  const current = steps.findIndex((s) => s.status === "pending");
  return (
    <div className="relative flex h-dvh flex-col overflow-clip bg-surface">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b-[2.5px] border-ink bg-surface pl-2 pr-3 sm:gap-3 sm:pl-3">
        <Button asChild variant="ghost" className="shrink-0 px-2.5"><Link href={mine || status === "draft" ? "/documents" : "/approvals"}><ArrowLeft aria-hidden /><span className="max-md:sr-only"><span className="sr-only">Back to </span>{mine || status === "draft" ? "Documents" : "Approvals"}</span></Link></Button><span aria-hidden className="h-6 w-0.5 shrink-0 rounded-full bg-line max-md:hidden" />
        <div className="min-w-0 flex-1 leading-tight"><h1 className="quiet truncate text-[17px] leading-snug tracking-[-0.012em]">{data.title}</h1><p className="truncate text-[13px] text-mute">{owner}{data.ref && <span className="tnum">, {data.ref}</span>}</p></div>
        <StatusTag status={status} className="mr-1 hidden sm:inline-flex" />
        <ThemeButton className="max-sm:hidden" /><Menu trigger={<Button variant="ghost" size="icon" aria-label="More" busy={busy === "copy"}>{busy !== "copy" && <Ellipsis />}</Button>}>
          {canShare && <MenuItem onSelect={() => void sharePdf(id)}><Share />Share the PDF</MenuItem>}
          <MenuItem asChild><a href={`/api/documents/${id}/pdf?open`} target="_blank" rel="noreferrer"><Printer />Open to print</a></MenuItem>
          <MenuItem asChild><a href={`/api/documents/${id}/docx`} download><FileType2 />{data.copies ? "First copy for Word" : "Download for Word"}</a></MenuItem>
          <MenuItem onSelect={() => run("copy", () => duplicateDocument({ id }), (d) => router.push(`/documents/${d}`))}><Copy />Write another like this</MenuItem>
          {can.withdraw && <><MenuLine /><MenuItem onSelect={() => setAsk("withdraw")}><Undo2 />Take it back</MenuItem></>}
        </Menu>
        <Button asChild variant={(status === "issued" || (status === "approved" && !can.issue)) ? "lead" : "plain"}><a href={`/api/documents/${id}/pdf`} download><Download />PDF</a></Button>
        {can.issue && <Button variant="lead" onClick={() => setAsk("issue")}>Issue</Button>}
      </header>
      <main id="main" className="whole min-h-0 flex-1 overflow-y-auto lg:flex lg:overflow-hidden">
        <div tabIndex={0} role="group" aria-label="The page" className="dots min-w-0 flex-1 bg-sunk px-3 py-6 sm:px-9 sm:py-9 lg:overflow-y-auto"><Pages data={data} links={links} /></div>
        <section aria-label="About this document" className="bigger border-ink bg-surface max-lg:border-t-[2.5px] lg:w-[23.5rem] lg:overflow-y-auto lg:border-l-[2.5px]">
          {(can.review || can.override) && (
            <section className="border-b border-line p-5">
              <h2 className="text-[25px]">{can.review ? "Your decision" : "Decide for them"}</h2>
              {!can.review && <p className="mt-1 text-sm text-mute">It&rsquo;s waiting for {steps[current]?.name}. As a Super Admin you can step in, and the record will say so. Their signature won&rsquo;t be used.</p>}
              {ai && <div className="mt-3.5 grid gap-2.5 rounded-[16px] border-2 border-ink bg-field-say p-4">
                {gist ? <div aria-live="polite" className="text-sm"><h3 className="quiet text-sm font-bold">In short</h3><p className="mt-1">{gist.summary}</p>{gist.look.length > 0 && <><h3 className="quiet mt-3 text-sm font-bold">Worth a look</h3><ul className="mt-1 grid list-disc gap-1 pl-4">{gist.look.map((x) => <li key={x}>{x}</li>)}</ul></>}<p className="mt-3 text-[13px]">Written by AI. Read the letter before you decide.</p></div>
                  : <><Button size="sm" className="justify-self-start" busy={!!reading} onClick={() => ask2("gist", () => sumUp({ id }), setGist)}>{!reading && <Sparkles aria-hidden />}Sum it up for me</Button><Working on={!!reading}>Reading the letter. This takes a few seconds.</Working></>}
              </div>}
              <Field label="Comment" optional hint="Needed if you send it back." className="mt-3.5" action={ai && note.trim().length > 1 ? <Polish text={note} onDone={setNote} label="Comment" /> : undefined}>{(p) => <Textarea {...p} value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} />}</Field>
              <div className="mt-4 grid grid-cols-2 gap-2.5"><Button busy={busy === "no"} disabled={!!busy} onClick={() => (note.trim() ? decide(false) : setAsk("back"))}>Send back</Button><Button variant="lead" busy={busy === "yes"} disabled={!!busy} onClick={() => decide(true)}>Approve</Button></div>
            </section>
          )}
          {data.copies && <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-b border-line p-5"><div><h2 className="quiet text-[15px]">{data.copies.rows.length} {data.copies.rows.length === 1 ? "copy" : "copies"}</h2><p className="mt-0.5 text-sm text-mute">The page shows the first. The PDF has one for each row.</p></div><CopiesTable copies={data.copies} fields={data.fields} /></section>}
          {(signs.list.length > 0 || (signs.canAdd && status !== "submitted" && status !== "under_review")) && <section className="grid grid-cols-[minmax(0,1fr)] gap-3 border-b border-line p-5"><h2 className="quiet text-[15px]">Signed copy</h2><SignedCopies id={id} {...signs} /></section>}
          {steps.length > 0 && (
            <section className="border-b border-line p-5">
              <h2 className="quiet mb-4 text-[15px]">Approval</h2>
              <ol>{steps.map((s, i) => (
                <li key={i} className="relative flex gap-3.5 pb-5 last:pb-0">
                  {i < steps.length - 1 && <span aria-hidden className={cn("absolute bottom-0 left-[10px] top-6 w-0.5", s.status === "approved" ? "bg-ink" : "bg-line")} />}
                  <Dot s={s} on={i === current} />
                  <div className="min-w-0 text-sm"><b className={cn("block", s.status === "pending" && i !== current && "text-mute")}>{s.name}</b>
                    <p className="text-mute">{s.status === "approved" ? <>Approved by {s.who}{s.override && " as Super Admin"}<br />{dayTime(s.at!)}</> : s.status === "rejected" ? <>Sent back by {s.who}<br />{dayTime(s.at!)}</> : s.status === "skipped" ? "Passed over, because the writer holds this post" : s.status === "withdrawn" ? "Not reached" : i === current ? "Waiting" : "Next"}</p>
                    {s.comment && <p className="mt-1.5 rounded-control bg-ground px-3 py-2">{s.comment}</p>}</div>
                </li>
              ))}</ol>
            </section>
          )}
          <section className="border-b border-line p-5"><h2 className="quiet mb-3 text-[15px]">What happened</h2>
            <ol className="grid gap-3">{events.map((e) => <li key={e.id} className="text-sm"><b className="font-semibold">{e.who}</b> {e.text}<span className="block text-[13px] text-mute">{dayTime(e.at)}{e.detail && `. ${e.detail}`}</span></li>)}</ol></section>
          {versions.length > 0 && <section className="grid gap-2 p-5"><h2 className="quiet text-[15px]">Versions</h2><HistoryPanel id={id} versions={versions} links={links} /></section>}
        </section>
      </main>
      <Dialog open={ask === "back"} onOpenChange={(o) => !o && setAsk(null)} title="What needs to change?" footer={<><Button onClick={() => setAsk(null)}>Cancel</Button><Button variant="solid" disabled={!note.trim()} busy={busy === "no"} onClick={() => decide(false)}>Send back</Button></>}>
        <Textarea aria-label="What needs to change" autoFocus value={note} maxLength={2000} onChange={(e) => setNote(e.target.value)} rows={4} placeholder="Add the invitation from the host college." />
      </Dialog>
      <Dialog open={ask === "issue"} onOpenChange={(o) => !o && setAsk(null)} title="Issue this document?" description="It gets the next reference number and can't be changed after this." footer={<><Button onClick={() => setAsk(null)}>Not yet</Button><Button variant="lead" busy={busy === "issue"} onClick={() => run("issue", () => issueDocument({ id }), (n) => { toast(`Issued as ${n}`); cheer(); router.refresh(); })}>Issue</Button></>} />
      <Dialog open={ask === "withdraw"} onOpenChange={(o) => !o && setAsk(null)} title="Take this back?" description="It becomes a draft again, and approvals so far are cleared." footer={<><Button onClick={() => setAsk(null)}>Leave it</Button><Button variant="solid" busy={busy === "withdraw"} onClick={() => run("withdraw", () => withdrawDocument({ id }), () => router.refresh())}>Take it back</Button></>} />
    </div>
  );
}
function Dot({ s, on }: { s: Step; on: boolean }) {
  const ring = "z-1 mt-px grid size-5.5 shrink-0 place-items-center rounded-full border-2";
  if (s.status === "approved") return <span className={cn(ring, "border-ink bg-ready")}><svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="#1b1830" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M2.500 6.500l2.500 2.500 4.500-5.500" /></svg></span>;
  if (s.status === "rejected") return <span className={cn(ring, "border-ink bg-trouble text-xs font-extrabold")}>!</span>;
  return <span className={cn(ring, "bg-surface", on ? "border-ink" : "border-line-strong border-dashed")}>{on && <span className="size-2 rounded-full bg-ink" />}</span>;
}
