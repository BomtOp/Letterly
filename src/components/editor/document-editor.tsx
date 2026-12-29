"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWarmPdf } from "../doc/warm-pdf";
import { WarmLink } from "../warm-link";
import { ArrowLeft, ArrowRight, Check, ChevronDown, CloudOff, Download, Ellipsis, Eye, History, ImagePlus, LayoutGrid, Link2, Link2Off, LoaderCircle, PanelsTopLeft, Printer, Send, Share, Sparkles, SpellCheck, TextCursorInput, Trash2, TriangleAlert, FileText, FileType2 } from "lucide-react";
import { toast } from "sonner";
import { NodeSelection } from "@tiptap/pm/state";
import { useCanvas } from "./canvas";
import { makeSignSpace, placeMyName } from "./nodes";
import { alignPhoto } from "./photo-tools";
import { Toolbar } from "./toolbar";
import { CopiesCard, CopiesDialog } from "./copies";
import { SignedCopies, type SignedCopy } from "../doc/signed-copies";
import { FieldInput, fieldsDone, PersonPicker } from "./fields-panel";
import { LayoutPanel, Section } from "./layout-panel";
import { WritePanel } from "./write-panel";
import { Describe, LeftOver } from "../ai";
import { PICTURES } from "@/lib/heic";
import { writeAnswer } from "@/lib/actions/ai";
import { HistoryPanel, type Version } from "./history-panel";
import { ThemeButton } from "../theme";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, Input } from "../ui/field";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { Select } from "../ui/select";
import { addMark, mergeLayout } from "@/engine/layout";
import { copyFields, copyValues } from "@/engine/copies";
import { asked, missing, resolveField, spoken, unnamed } from "@/engine/fields";
import { nextSpots, photoSize, spotOf, textWidth } from "@/engine/photos";
import { fieldKeys } from "@/engine/markup";
import { preflightCheck } from "@/engine/preflight";
import { autoArrangePhotos } from "@/engine/collage";
import { clearOfflineDraft, loadOfflineDraft, saveOfflineDraft } from "@/lib/offline";
import type { Copies, DocContent, DocumentData, Layout, TemplateField, Values } from "@/engine/types";
import { fetchFile, sharePdf, useCanShare } from "@/lib/share";
import { shrink } from "@/lib/shrink";
import { takeOff } from "@/lib/burst";
import { addPhoto, deleteDocument, saveDocument, submitDocument } from "@/lib/actions/documents";
import { contextFor, type College, type Person, type Profile } from "@/lib/context";
import { cn } from "@/lib/utils";
import { isMember, isOffice } from "@/lib/words";

type Props = {
  id: string; /** When it was last saved. */ savedAt: string; initial: DocumentData; signature?: string; links: Record<string, string>; college: College; people: Person[]; photos: Record<string, string>; me: Profile; ai: boolean; needsRecipient: boolean; canDelete: boolean;
  start: { recipient_id: string | null; recipient_to: string; club_id: string | null; club2_id: string | null; department_id: string | null; letterhead_id: string | null }; versions: Version[]; signs: { list: SignedCopy[]; canAdd: boolean }; changes?: { who: string; text: string }; /** The event this paper is written from. */ event?: { id: string; name: string }; unstaffed?: string | null;
};
type Patch = Omit<Parameters<typeof saveDocument>[0], "id">;
const TABS = [{ id: "fill", label: "Fill in", icon: TextCursorInput }, { id: "page", label: "Page", icon: FileText }, { id: "write", label: "AI help", icon: Sparkles }, { id: "layout", label: "Layout", icon: PanelsTopLeft }, { id: "history", label: "History", icon: History }] as const;
type Tab = (typeof TABS)[number]["id"];

export function DocumentEditor({ id, savedAt, initial, signature, links: firstLinks, college, people, photos, me, ai, needsRecipient, canDelete, start, versions, signs, changes, event, unstaffed }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState<DocContent>(initial.content);
  const [values, setValues] = useState<Values>(initial.values);
  const [layout, setLayout] = useState<Layout>(initial.layout);
  const [date, setDate] = useState(initial.date);
  const [pick, setPick] = useState(start);
  const [files, setFiles] = useState(initial.files);
  const [links, setLinks] = useState(firstLinks);
  const [tab, setTab] = useState<Tab>(initial.fields.length || needsRecipient ? "fill" : "page");
  const [copies, setCopies] = useState<Copies | null>(initial.copies ?? null);
  const [listing, setListing] = useState(false);
  const canShare = useCanShare();
  const [checked, setChecked] = useState(false);
  const [check, setCheck] = useState(0);
  const [ask, setAsk] = useState<"send" | "delete" | null>(null);
  const [busy, setBusy] = useState("");
  const [proofMode, setProofMode] = useState(false);
  const pictures = useRef<HTMLInputElement>(null);
  useWarmPdf(id);

  const data = useMemo<DocumentData>(() => ({
    title, content, fields: initial.fields, values, layout, date, ref: null, files, signed: signature ? { sender: { image: signature, on: "" } } : undefined,
    context: contextFor(college, me, layout, { ...pick, recipient: people.find((p) => p.id === pick.recipient_id), people }),
  }), [title, content, initial.fields, values, layout, date, files, signature, college, me, pick, people]);

  /* Saving: changes gather for a moment, then go in order, one request at a time. */
  const patch = useRef<Patch>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const going = useRef<Promise<boolean> | null>(null);
  const [state, setState] = useState<"saved" | "saving" | "failed">("saved");
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    while (going.current) await going.current;
    if (!Object.keys(patch.current).length) return true;
    const sending = patch.current;
    patch.current = {};
    setState("saving");
    going.current = saveDocument({ id, ...sending }).then((r) => {
      if (r.ok) {
        if (!Object.keys(patch.current).length) void clearOfflineDraft(id);
        setState(Object.keys(patch.current).length ? "saving" : "saved");
        return true;
      }
      patch.current = { ...sending, ...patch.current };
      setState("failed"); void saveOfflineDraft(id, patch.current); toast.error(r.error, { id: "save" });
      return false;
    }, () => { patch.current = { ...sending, ...patch.current }; setState("failed"); void saveOfflineDraft(id, patch.current); return false; });
    const sent = going.current;
    const ok = await sent;
    if (going.current === sent) going.current = null;
    return ok;
  }, [id]);
  const change = useCallback((p: Patch) => {
    patch.current = { ...patch.current, ...p };
    setState("saving");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }, [flush]);
  // Changes that never reached the server the last time this was open here.
  useEffect(() => {
    void loadOfflineDraft(id).then((kept) => {
      if (!kept) return;
      if (kept.at < Date.parse(savedAt)) return void clearOfflineDraft(id); // It has been saved from somewhere else since.
      toast("Changes you made here last time weren't saved.", { id: "kept", duration: Infinity, action: { label: "Put them back", onClick: () => void saveDocument({ ...(kept.patch as Patch), id }).then(async (r) => { if (!r.ok) return void toast.error(r.error); await clearOfflineDraft(id); location.reload(); }) }, cancel: { label: "Discard", onClick: () => void clearOfflineDraft(id) } });
    });
  }, [id, savedAt]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (Object.keys(patch.current).length || going.current) { void flush(); e.preventDefault(); } };
    const back = () => void flush();
    addEventListener("beforeunload", warn); addEventListener("online", back);
    return () => { removeEventListener("beforeunload", warn); removeEventListener("online", back); void flush().then(() => dispatchEvent(new Event("letter-saved"))); };
  }, [flush]);

  const setValue = (key: string, v: string) => setValues((old) => { const next = { ...old, [key]: v }; change({ values: next }); return next; });
  const onCopies = (c: Copies | null) => {
    setCopies(c); setListing(false);
    if (!c) return change({ copies: null });
    // The page shows the first person's copy, so what is on it is what they will get.
    const next = { ...values, ...copyValues(c, 0) };
    setValues(next); change({ copies: c, values: next });
  };
  const setPicked = (p: Partial<typeof pick>) => { setPick((o) => ({ ...o, ...p })); change(p); };
  const onClubs = (p: { club_id?: string | null; club2_id?: string | null }) => {
    const next = { ...pick, ...p };
    if (!next.club_id || next.club2_id === next.club_id) next.club2_id = null;
    setPicked({ club_id: next.club_id, club2_id: next.club2_id });
    // The second logo stands beside the first, and leaves with its club.
    const at = layout.marks.findIndex((m) => m.slot === "club"), has = layout.marks.some((m) => m.slot === "club2");
    if (next.club2_id && !has && at >= 0) onLayout({ ...layout, marks: addMark(layout, contextFor(college, me, layout, next), { slot: "club2" }, at + 1) });
    else if (!next.club2_id && has) onLayout({ ...layout, marks: layout.marks.filter((m) => m.slot !== "club2") });
  };
  const onLayout = (l: Layout) => { setLayout(l); change({ layout: l }); };
  const onLetterhead = (letterhead_id: string) => {
    // A new letterhead replaces the top of the page, not the choices made for this letter.
    const head = mergeLayout(college.letterheads.find((l) => l.id === letterhead_id)?.layout);
    const next = { ...head, orientation: layout.orientation, signatures: layout.signatures, marks: layout.marks, size: layout.size };
    setLayout(next); setPick((o) => ({ ...o, letterhead_id })); change({ letterhead_id, layout: next });
  };
  const onPick = useCallback((key: string) => {
    if (key.startsWith("sender.") || key.startsWith("institution.")) { toast(key.startsWith("sender.") ? "That comes from your details." : "That comes from the college's settings.", key.startsWith("sender.") ? { action: { label: "Open", onClick: () => router.push("/account") } } : undefined); return; }
    setTab("fill");
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(key)}"], [data-group="${CSS.escape(key.split(".")[0])}"] :is(button, input)`);
      el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, [router]);
  const { editor, node: canvas } = useCanvas({ data, links, content: initial.content, onChange: (c) => { setContent(c); change({ content: c }); }, onPick, onLayout, onPhoto: (list) => void addPhotos(list) });

  const onSign = () => {
    if (!editor) return;
    if (!signature) return void toast("Add your signature to your details first.", { action: { label: "Open", onClick: () => router.push("/account") } });
    if (!layout.sign) onLayout({ ...layout, sign: true });
    if (layout.signatures.some((s) => s.person_id === "sender") && content.content.some((n) => n.type === "signatures")) return void toast("Your signature is already in the space for signatures.");
    placeMyName(editor);
  };

  const left = missing(data, needsRecipient);
  // A rewritten page may no longer have a place for every answer.
  const questions = asked(initial.fields, content);
  const named = spoken(content), nameless = unnamed(data);
  const need = questions.filter((f) => f.required).length + (needsRecipient ? 1 : 0) + named.length;
  const done = fieldsDone(questions, values) + (needsRecipient && data.context.recipient ? 1 : 0) + named.length - nameless.length;
  const mine = [...new Set(fieldKeys(content))].filter((k) => k.startsWith("sender.") && !resolveField(k, data).text);
  const uses = (g: string) => fieldKeys(content).some((k) => k.startsWith(g));
  const photoCount = content.content.filter((n) => n.type === "photo").length;
  const clubs = college.clubs;
  const tabs = TABS;
  const goTo = onPick, addValues = (v: Values) => setValues((old) => { const next = { ...old, ...v }; change({ values: next }); return next; });
  const checkIt = () => { setAsk(null); setTab("write"); setCheck((n) => n + 1); };
  const first = needsRecipient && !data.context.recipient ? { key: "recipient.name", label: "Who it’s addressed to" } : nameless.length ? { key: `${nameless[0]}.name`, label: nameless[0] === "club" ? "Which club" : "Which department" } : questions.find((f) => f.required && !copies?.keys.includes(f.key) && !values[f.key]?.trim());
  const partners = college.clubs.filter((c) => c.id !== pick.club_id), partner = partners.find((c) => c.id === pick.club2_id);
  const needReviewer = !!unstaffed;
  const alone = needReviewer || isMember(me.role); // Nobody to send it to, so the PDF is the way out.

  const clubField = <>
                {clubs.length > 0 && <Field label="Club" optional={!named.includes("club")} error={checked && nameless.includes("club") ? "This letter names the club, so pick one." : undefined} hint={layout.marks.some((m) => m.slot === "club") ? "Its logo goes at the top of the letter." : undefined}>{(p) => <div data-group="club"><Select {...p} value={pick.club_id ?? ""} none="No club" onChange={(v) => onClubs({ club_id: v || null })} options={clubs.map((c) => ({ value: c.id, label: c.name }))} /></div>}</Field>}
                {pick.club_id && partners.length > 0 && <Field label="Together with" optional hint={partner && !partner.logo_asset_id ? `${partner.name} has no logo yet. Add it under Logos.` : "For a letter from two clubs. Both names and logos go on it."}>{(p) => <Select {...p} value={pick.club2_id ?? ""} none="No other club" onChange={(v) => onClubs({ club2_id: v || null })} options={partners.map((c) => ({ value: c.id, label: c.name }))} />}</Field>}
  </>;

  const tryDownload = async (kind: "pdf" | "docx" | "print") => {
    // The window has to open now, or the browser treats it as a pop-up.
    const win = kind === "print" ? window.open("", "_blank") : null;
    setBusy(kind);
    if (!(await flush())) { win?.close(); setBusy(""); return; }
    try {
      const file = await fetchFile(id, kind === "docx" ? "docx" : "pdf");
      const href = URL.createObjectURL(file);
      if (win) win.location.href = href;
      else { const a = document.createElement("a"); a.href = href; a.download = file.name; a.click(); }
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch (e) { win?.close(); toast.error((e instanceof Error && e.message) || "The download didn't work. Try again."); }
    setBusy("");
  };
  const trySend = () => {
    if (left.length) { setChecked(true); setTab("fill"); toast(`Still needed: ${left.slice(0, 3).join(", ")}${left.length > 3 ? ` and ${left.length - 3} more` : ""}`); return; }
    setAsk("send");
  };
  const send = async () => {
    setBusy("send");
    if (await flush()) {
      const r = await submitDocument({ id });
      if (r.ok) { setAsk(null); toast("Sent for approval"); takeOff(); router.refresh(); } else toast.error(r.error);
    }
    setBusy("");
  };
  async function addPhotos(list: File[], last = false) {
    if (!editor || !list.length) return;
    // Below the paragraph or photograph the cursor is at, or at the end when nobody has clicked on the page yet.
    const { selection: sel, doc } = editor.state, end = doc.content.size;
    let at = last || (!editor.isFocused && sel.to <= 1) ? end : sel instanceof NodeSelection ? sel.to : sel.$to.depth ? sel.$to.after(1) : sel.to;
    // New ones take after the ones already there.
    const like = content.content.find((n) => n.type === "photo" && n.attrs?.width && !n.attrs.at)?.attrs;
    // Beside photographs placed by hand they get pages of their own, so they don't land on top of one.
    const beside = doc.resolve(Math.min(at, end)).nodeBefore, byHand = beside?.type.name === "photo" && !!spotOf(beside.attrs);
    const used = Math.max(0, ...content.content.map((n) => spotOf(n.attrs)?.page ?? 0)), added: { w: number; h: number }[] = [];
    const t = toast.loading(list.length > 1 ? `Adding ${list.length} photographs` : "Adding the photograph");
    let first = -1, done = 0;
    for (const file of list) {
      if (list.length > 1) toast.loading(`Adding photograph ${++done} of ${list.length}`, { id: t });
      const form = new FormData();
      form.set("id", id); form.set("file", await shrink(file));
      const r = await addPhoto(form).catch(() => ({ ok: false as const, error: `${file.name} didn't upload. Check your connection and try again.` }));
      if (!r.ok) { toast.error(r.error); continue; }
      const p = r.data;
      setLinks((l) => ({ ...l, [p.path]: p.url })); setFiles((f) => ({ ...f, [p.id]: { path: p.path, w: p.w, h: p.h } }));
      added.push(p);
      const size = byHand ? nextSpots(added, used, layout).at(-1)! : like ? { width: like.width, ratio: like.ratio ?? null } : { width: Math.min(100, Math.round((photoSize(undefined, p, layout).w / textWidth(layout)) * 1000) / 10) };
      at = Math.min(at, editor.state.doc.content.size);
      // An empty line waiting for something to go in it gives up its place.
      const spare = editor.state.doc.resolve(at).nodeBefore, over = first < 0 && spare?.type.name === "paragraph" && !spare.childCount && editor.state.doc.childCount > 1 ? spare.nodeSize : 0;
      editor.commands.insertContentAt({ from: at - over, to: at }, { type: "photo", attrs: { id: p.id, alt: file.name.replace(/\.\w+$/, ""), ...size } });
      at -= over;
      if (first < 0) first = at;
      at += 1;
    }
    toast.dismiss(t);
    if (first >= 0) { setTab("page"); editor.commands.setNodeSelection(first); setTimeout(() => (editor.view.nodeDOM(first) as HTMLElement | null)?.scrollIntoView({ block: "center" }), 120); }
  }

  const saved = state === "saved" ? <><Check className="size-4" />Saved</> : state === "saving" ? <><LoaderCircle className="size-4 animate-spin" />Saving</> : <button onClick={() => void flush()} className="flex items-center gap-1.5 font-semibold text-danger"><CloudOff className="size-4" />Not saved. Try again</button>;
  return (
    <div className="relative flex h-dvh flex-col overflow-clip bg-surface">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b-[2.5px] border-ink bg-surface pl-2 pr-3 sm:gap-3 sm:pl-3">
        <Button asChild variant="ghost" className="shrink-0 px-2.5"><WarmLink href="/documents"><ArrowLeft aria-hidden /><span className="max-md:sr-only"><span className="sr-only">Back to </span>Documents</span></WarmLink></Button><span aria-hidden className="h-6 w-0.5 shrink-0 rounded-full bg-line max-md:hidden" />
        <h1 className="sr-only">{title || "Document"}</h1><input aria-label="Document name" value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); if (e.target.value.trim()) change({ title: e.target.value }); }} onBlur={() => { if (!title.trim()) setTitle(initial.title); }}
          className="h-9 min-w-0 flex-1 truncate rounded-lg border border-transparent px-2 text-[17px] font-bold tracking-[-0.012em] outline-none hover:border-line focus:border-ink lg:max-w-md" />
        <span role="status" className="hidden items-center gap-1.5 text-sm text-mute sm:flex">{saved}</span>
        <div className="ml-auto flex items-center gap-2">
          <ThemeButton className="max-sm:hidden" /><Menu trigger={<Button variant="ghost" size="icon" aria-label="More" busy={busy === "docx" || busy === "print"}>{busy === "docx" || busy === "print" ? null : <Ellipsis />}</Button>}>
            <MenuItem onSelect={() => setProofMode((v) => !v)}><Eye />{proofMode ? "Show the blanks again" : "See it as it prints"}</MenuItem>
            <MenuItem onSelect={async () => {
              if (!(await flush())) return;
              const r = await fetch(`/api/documents/${id}/proof`, { method: "POST" });
              const j = await r.json().catch(() => null);
              if (!r.ok || !j?.url) { toast.error(j?.error || "Couldn't create proof link."); return; }
              const copied = await navigator.clipboard.writeText(j.url).then(() => true, () => false);
              toast(copied ? "Link copied. Anyone who has it can read this letter for up to 7 days." : j.url, copied ? undefined : { duration: 20000 });
            }}><Link2 />Copy a link to read it</MenuItem>
            <MenuItem onSelect={async () => {
              const r = await fetch(`/api/documents/${id}/proof`, { method: "DELETE" });
              if (!r.ok) { toast.error("The link couldn't be turned off. Try again."); return; }
              toast((await r.json()).off ? "The link is off. Nobody can read this letter with it now." : "This letter has no link to turn off.");
            }}><Link2Off />Turn the link off</MenuItem>
            {Object.keys(files).length > 1 && <MenuItem onSelect={() => {
              if (!editor) return;
              const arranged = autoArrangePhotos(content, files);
              editor.commands.setContent(arranged, { emitUpdate: true });
              toast("Arranged photos into a clean layout");
            }}><LayoutGrid />Auto-arrange photos</MenuItem>}
            <MenuLine />
            {canShare && <MenuItem onSelect={async () => { if (await flush()) await sharePdf(id); }}><Share />Share the PDF</MenuItem>}
            <MenuItem onSelect={() => tryDownload("print")}><Printer />Open to print</MenuItem>
            <MenuItem onSelect={() => tryDownload("docx")}><FileType2 />{copies ? "First copy for Word" : "Download for Word"}</MenuItem>
            {needReviewer && !isMember(me.role) && <><MenuLine /><MenuItem disabled className="max-w-72"><Send className="shrink-0" /><span>Send for approval<span className="block text-[13px]">Nobody on letterly holds &ldquo;{unstaffed}&rdquo; yet, so print this and have it signed.</span></span></MenuItem></>}
            {canDelete && <><MenuLine /><MenuItem danger onSelect={() => setAsk("delete")}><Trash2 />Delete draft</MenuItem></>}
          </Menu>
          <Button variant={alone ? "lead" : "plain"} busy={busy === "pdf"} onClick={() => tryDownload("pdf")} aria-label="Download PDF">{busy !== "pdf" && <Download />}<span className={cn(!alone && "max-sm:hidden")}>PDF</span></Button>
          {!alone && <Button variant="lead" onClick={trySend}><Send /><span className="max-sm:sr-only">Send for approval</span></Button>}
        </div>
      </header>

      <main id="main" className="whole flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", tab !== "page" && "max-lg:hidden", proofMode && "[&_.chip]:!bg-transparent [&_.chip]:!shadow-none [&_.doc-break]:opacity-0")}>
          <Toolbar editor={editor} fields={initial.fields} onPhoto={addPhotos} onSign={onSign} onAlign={(a) => editor && alignPhoto(editor, data, a)} onCheck={ai ? checkIt : undefined} />
          {canvas}
        </div>
        <section aria-label="Questions and tools" className={cn("flex min-h-0 flex-col border-ink max-lg:flex-1 lg:w-[23.5rem] lg:border-l-[2.5px]", tab === "page" && "max-lg:hidden")}>
          <div role="tablist" aria-label="Document tools" className="hidden h-12 shrink-0 items-center gap-1 border-b border-line px-3 lg:flex">
            {tabs.filter((t) => t.id !== "page").map((t) => {
              const on = tab === t.id || (tab === "page" && t.id === "fill");
              return <button key={t.id} role="tab" aria-selected={on} onClick={() => setTab(t.id)} className={cn("h-8.5 flex-1 rounded-[9px] px-2 text-sm font-semibold text-mute hover:text-ink", on && "bg-sand text-ink shadow-[inset_0_0_0_2px_var(--ink)] hover:bg-sand")}>{t.label}</button>;
            })}
          </div>
          <div className="bigger relative min-h-0 flex-1 overflow-y-auto">
            {event && <p className="m-4 mb-0 rounded-[14px] border-2 border-ink bg-field-say px-3.5 py-2.5 text-sm">Written from <Link href={`/events/${event.id}`} className="font-bold underline underline-offset-4 [overflow-wrap:anywhere]">{event.name}</Link>. Change its date, venue or budget there and every paper follows.</p>}
            {changes && <div className="m-4 mb-0 flex gap-3 rounded-[16px] border-2 border-ink bg-sand-soft p-4"><TriangleAlert className="mt-0.5 size-5 shrink-0" /><p className="text-sm"><b className="block">{changes.who} asked for changes</b>{changes.text}</p></div>}
            <div hidden={tab !== "fill" && tab !== "page"}>
              <div className="grid gap-4.5 p-5">
                {ai && <LeftOver id={id} />}
                {need > 0 && <p className="flex items-center gap-3 text-sm font-semibold"><span className="h-3.5 flex-1 overflow-hidden rounded-full border-2 border-ink bg-surface"><span className="block h-full bg-ready transition-[width] duration-300 ease-out-quick" style={{ width: `${(done / need) * 100}%` }} /></span><span className="tnum text-mute">{done} of {need}</span></p>}
                {need > 0 && (first
                  ? <button onClick={() => goTo(first.key)} className="-mt-1.5 flex items-center gap-2 justify-self-start rounded-md text-left text-sm font-bold underline decoration-ready decoration-2 underline-offset-4">{done ? "Next" : "Start here"}: {first.label}<ArrowRight aria-hidden className="size-4 shrink-0" /></button>
                  : <div className="rounded-[16px] border-2 border-ink bg-field-ready p-4"><p className="flex items-center gap-2 text-sm font-bold"><Check aria-hidden className="size-4" />Everything needed is filled in</p><p className="mt-0.5 text-sm">{alone ? "Read it through, then download the PDF." : "Read it through, then send it for approval."}</p>
                    <div className="mt-3 flex flex-wrap gap-2">{ai && <Button size="sm" onClick={checkIt}><SpellCheck aria-hidden />Check it with AI</Button>}{alone ? <Button size="sm" variant="lead" busy={busy === "pdf"} onClick={() => tryDownload("pdf")}>Download the PDF</Button> : <Button size="sm" variant="lead" onClick={trySend}>Send for approval</Button>}</div></div>)}
                {ai && questions.length > 0 && <details open={!done} className="group rounded-[16px] border-2 border-ink bg-field-say p-4"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-md text-sm font-bold [&::-webkit-details-marker]:hidden"><Sparkles aria-hidden className="size-4" />Fill this in with AI<ChevronDown aria-hidden className="ml-auto size-4 transition-transform group-open:rotate-180" /></summary>
                  <div className="mt-3"><Describe id={id} onValues={addValues} rows={3} /></div></details>}
                {(needsRecipient || uses("recipient.")) && <Field label="To" error={checked && needsRecipient && !data.context.recipient ? "Say who this is addressed to." : undefined}>{(p) => <div data-group="recipient">{people.length
                  ? <PersonPicker {...p} people={people} photos={photos} departments={college.departments} value={pick.recipient_id} none={needsRecipient ? undefined : "Nobody"} typed={pick.recipient_to} onTyped={(recipient_to) => setPicked({ recipient_id: null, recipient_to })} onChange={(recipient_id) => setPicked({ recipient_id, recipient_to: "" })} />
                  : <Input {...p} value={pick.recipient_to} maxLength={160} placeholder="The Principal" onChange={(e) => setPicked({ recipient_to: e.target.value })} />}
                  {!data.context.recipient && <div role="group" aria-label="Common choices" className="mt-2 flex flex-wrap gap-1.5">{["The Principal", "The Head of the Department", "The Director"].map((x) => <button key={x} type="button" onClick={() => setPicked({ recipient_id: null, recipient_to: x })} className="rounded-[10px] border-2 border-ink bg-surface px-2.5 py-1 text-[13px] font-semibold hover:bg-sand-soft">{x}</button>)}</div>}</div>}</Field>}
                {named.includes("club") && clubField}
                {copyFields(initial.fields).length > 0 && <CopiesCard copies={copies} onEdit={() => setListing(true)} onRemove={() => onCopies(null)} />}
                {questions.map((f: TemplateField) => copies?.keys.includes(f.key) ? <Field key={f.key} label={f.label}>{(p) => <Input {...p} disabled value={`${values[f.key] || "Empty"}${copies.rows.length > 1 ? `, and ${copies.rows.length - 1} more on the list` : ""}`} />}</Field> : <FieldInput key={f.key} f={f} value={values[f.key] ?? ""} onChange={(v) => setValue(f.key, v)} ai={ai} write={() => writeAnswer({ id, key: f.key, values })} bad={checked && f.required && !values[f.key]?.trim()} />)}
                {uses("photos") && <div className="rounded-[16px] border-2 border-ink bg-sand-soft p-4">
                  <p className="text-sm font-bold">Photographs{photoCount > 0 && <span className="font-medium text-mute">, {photoCount} on the page</span>}</p>
                  <p className="mb-3 mt-0.5 text-sm text-mute">{photoCount ? "Drag one anywhere on any page, and drag its corners to any size. The bar above it lays them all out neatly again." : "They go on their own pages at the end."}</p>
                  <Button size="sm" onClick={() => pictures.current?.click()}><ImagePlus />{photoCount ? "Add more" : "Add photographs"}</Button>
                  <input ref={pictures} type="file" accept={PICTURES} multiple hidden onChange={(e) => { void addPhotos([...(e.target.files ?? [])], true); e.target.value = ""; }} />
                </div>}
                <Field label="Date on the letter">{(p) => <Input {...p} data-field="date" type="date" value={date} onChange={(e) => { if (!e.target.value) return; setDate(e.target.value); change({ date: e.target.value }); }} />}</Field>
                {!named.includes("club") && clubField}
                {(isOffice(me.role) || isMember(me.role)) && college.departments.length > 0 && <Field label="Department" optional={!named.includes("department")}>{(p) => <div data-group="department"><Select {...p} value={pick.department_id ?? ""} none="No department" onChange={(v) => setPicked({ department_id: v || null })} options={college.departments.map((c) => ({ value: c.id, label: c.name }))} /></div>}</Field>}
                {mine.length > 0 && <p className="rounded-control bg-sand-soft p-3.5 text-sm">This letter also uses {mine.map((k) => resolveField(k, data).label.toLowerCase()).join(", ")}. <Link href="/account" className="font-semibold underline underline-offset-4">Add it to your details</Link></p>}
              </div>
            </div>
            {tab === "layout" && <LayoutPanel layout={layout} onChange={(l) => { makeSignSpace(editor, layout, l, data); onLayout(l); }} college={college} people={people} letterheadId={pick.letterhead_id} onLetterhead={onLetterhead} context={data.context} canDrag canSign={!!signature} />}
            <div hidden={tab !== "write"}><WritePanel id={id} editor={editor} fields={initial.fields} ready={ai} values={values} check={check} left={left.map((l) => (l === "Recipient" ? "Who it’s addressed to" : l))} onShow={goTo} onSee={() => setTab("page")} onValues={addValues} to={{ recipient_id: pick.recipient_id, recipient_to: pick.recipient_to }} onTo={setPicked} /></div>
            {tab === "history" && <><Section title="Signed copy"><SignedCopies id={id} {...signs} /></Section><Section title="Versions"><HistoryPanel id={id} versions={versions} before={flush} canRestore current={data} /></Section></>}
          </div>
        </section>
        <nav aria-label="Document tools" className="grid shrink-0 auto-cols-fr grid-flow-col border-t-[2.5px] border-ink bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          {tabs.map((t) => <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11.5px] font-semibold text-mute", tab === t.id && "text-ink")}><t.icon className="size-5" strokeWidth={tab === t.id ? 2.4 : 2} />{t.label}</button>)}
        </nav>
      </main>

      <CopiesDialog open={listing} onClose={() => setListing(false)} fields={initial.fields} onDone={onCopies} />
      <Dialog open={ask === "send"} onOpenChange={(o) => !o && setAsk(null)} title="Send this for approval?" description="You can't edit it while it's being reviewed. You can take it back until someone decides."
        footer={<><Button onClick={() => setAsk(null)}>Keep editing</Button>{ai && <Button onClick={checkIt}><SpellCheck aria-hidden />Check it first</Button>}<Button variant="lead" busy={busy === "send"} onClick={send}><Send />Send</Button></>}>
        {(() => {
          const issues = ask === "send" ? preflightCheck(data) : [];
          return issues.length > 0 ? (
            <ul className="grid gap-2 text-sm">
              {issues.map((i) => (
                <li key={i.id} className="flex gap-2.5 rounded-control border border-line bg-sand-soft p-3">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                  <span><b className="block">{i.title}</b><span className="text-mute">{i.detail}</span></span>
                </li>
              ))}
            </ul>
          ) : null;
        })()}
      </Dialog>
      <Dialog open={ask === "delete"} onOpenChange={(o) => !o && setAsk(null)} title="Delete this draft?" description="It goes for good, with its versions, photographs and signed copies."
        footer={<><Button onClick={() => setAsk(null)}>Keep it</Button><Button variant="danger" busy={busy === "delete"} onClick={async () => { setBusy("delete"); patch.current = {}; clearTimeout(timer.current); const r = await deleteDocument({ id }); if (r.ok) { router.replace("/documents"); toast("Draft deleted"); } else { toast.error(r.error); setBusy(""); } }}>Delete draft</Button></>} />
    </div>
  );
}
