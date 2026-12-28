"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, CloudOff, Command as CmdIcon, Download, Ellipsis, History, LoaderCircle, PanelsTopLeft, Printer, Send, Sparkles, TextCursorInput, Trash2, TriangleAlert, FileText, FileType2 } from "lucide-react";
import { toast } from "sonner";
import { useCanvas } from "./canvas";
import { Toolbar } from "./toolbar";
import { FloatingMenus } from "./floating-menus";
import { FieldPopover, type InlineField } from "./field-popover";
import { CommandPalette } from "./command-palette";
import { FieldInput, fieldsDone, PersonPicker } from "./fields-panel";
import { LayoutPanel, Section } from "./layout-panel";
import { WritePanel } from "./write-panel";
import { HistoryPanel, type Version } from "./history-panel";
import { CommentsPanel } from "./comments-panel";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, Input } from "../ui/field";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { Select } from "../ui/select";
import { addMark, mergeLayout } from "@/engine/layout";
import { missing, resolveField } from "@/engine/fields";
import { fieldKeys } from "@/engine/markup";
import type { DocContent, DocumentData, Layout, TemplateField, Values } from "@/engine/types";
import { shrink } from "@/lib/shrink";
import { addPhoto, deleteDocument, saveDocument, submitDocument } from "@/lib/actions/documents";
import { contextFor, type College, type Person, type Profile } from "@/lib/context";
import { cn } from "@/lib/utils";
import { isOffice, isStaff } from "@/lib/words";

type Props = {
  id: string; initial: DocumentData; signature?: string; links: Record<string, string>; college: College; people: Person[]; photos: Record<string, string>; me: Profile; ai: boolean; needsRecipient: boolean; canDelete: boolean;
  start: { recipient_id: string | null; club_id: string | null; club2_id: string | null; department_id: string | null; letterhead_id: string | null }; versions: Version[]; changes?: { who: string; text: string }; unstaffed?: string | null;
};
type Patch = Omit<Parameters<typeof saveDocument>[0], "id">;
const TABS = [{ id: "fill", label: "Fill in", icon: TextCursorInput }, { id: "page", label: "Page", icon: FileText }, { id: "write", label: "Write", icon: Sparkles }, { id: "layout", label: "Layout", icon: PanelsTopLeft }, { id: "history", label: "Versions", icon: History }] as const;
type Tab = (typeof TABS)[number]["id"];

export function DocumentEditor({ id, initial, signature, links: firstLinks, college, people, photos, me, ai, needsRecipient, canDelete, start, versions, changes, unstaffed }: Props) {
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
  const [checked, setChecked] = useState(false);
  const [ask, setAsk] = useState<"send" | "delete" | null>(null);
  const [busy, setBusy] = useState("");
  const [inlineField, setInlineField] = useState<InlineField | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const quickPhotoInput = useRef<HTMLInputElement>(null);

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
      if (r.ok) { setState(Object.keys(patch.current).length ? "saving" : "saved"); return true; }
      patch.current = { ...sending, ...patch.current };
      setState("failed"); toast.error(r.error, { id: "save" });
      return false;
    }, () => { patch.current = { ...sending, ...patch.current }; setState("failed"); return false; });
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
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (Object.keys(patch.current).length || going.current) { void flush(); e.preventDefault(); } };
    const back = () => void flush();
    addEventListener("beforeunload", warn); addEventListener("online", back);
    return () => { removeEventListener("beforeunload", warn); removeEventListener("online", back); void flush(); };
  }, [flush]);

  const setValue = (key: string, v: string) => setValues((old) => { const next = { ...old, [key]: v }; change({ values: next }); return next; });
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
  const onPick = useCallback((key: string, rect?: DOMRect) => {
    if (key.startsWith("sender.") || key.startsWith("institution.")) { toast(key.startsWith("sender.") ? "That comes from your details." : "That comes from the college's settings.", key.startsWith("sender.") ? { action: { label: "Open", onClick: () => router.push("/account") } } : undefined); return; }
    if (rect && (key === "date" || initial.fields.some((f) => f.key === key))) {
      setInlineField({ key, rect: { top: rect.top, left: rect.left, bottom: rect.bottom } });
      return;
    }
    setTab("fill");
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(key)}"], [data-group="${CSS.escape(key.split(".")[0])}"] button`);
      el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }, [router, initial.fields]);
  const addPhotosRef = useRef<(list: File[]) => void>(() => {});
  const { editor, node: canvas, pages: pageCount, fitOnePage } = useCanvas({ data, links, content: initial.content, onChange: (c) => { setContent(c); change({ content: c }); }, onPick, onLayout, onPhoto: (list) => addPhotosRef.current(list) });

  const jumpNextBlank = useCallback(() => {
    const empty = initial.fields.filter((f) => !values[f.key]?.trim());
    const afterCurrent = inlineField ? empty.find((f) => f.key !== inlineField.key) : empty[0];
    const target = afterCurrent ?? empty[0];
    if (!target) {
      setInlineField(null);
      toast("All blanks are filled.");
      return;
    }
    const chip = document.querySelector<HTMLElement>(`.ProseMirror .chip[data-key="${CSS.escape(target.key)}"]`);
    if (chip) {
      chip.scrollIntoView({ block: "center", behavior: "smooth" });
      const rect = chip.getBoundingClientRect();
      setInlineField({ key: target.key, rect: { top: rect.top, left: rect.left, bottom: rect.bottom } });
    } else {
      setInlineField(null);
      setTab("fill");
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[data-field="${CSS.escape(target.key)}"]`);
        el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    }
  }, [initial.fields, values, inlineField]);

  const left = missing(data, needsRecipient);
  const need = initial.fields.filter((f) => f.required).length + (needsRecipient ? 1 : 0);
  const done = fieldsDone(initial.fields, values) + (needsRecipient && pick.recipient_id ? 1 : 0);
  const mine = [...new Set(fieldKeys(content))].filter((k) => k.startsWith("sender.") && !resolveField(k, data).text);
  const uses = (g: string) => fieldKeys(content).some((k) => k.startsWith(g));
  const clubs = isStaff(me.role) ? college.clubs : college.clubs.filter((c) => c.id === me.club_id);
  const partners = college.clubs.filter((c) => c.id !== pick.club_id), partner = partners.find((c) => c.id === pick.club2_id);
  const needReviewer = !!unstaffed;

  const tryDownload = async (kind: "pdf" | "docx" | "print") => {
    // The window has to open now, or the browser treats it as a pop-up.
    const win = kind === "print" ? window.open("", "_blank") : null;
    setBusy(kind);
    if (!(await flush())) { win?.close(); setBusy(""); return; }
    try {
      const r = await fetch(`/api/documents/${id}/${kind === "docx" ? "docx" : "pdf"}`);
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error);
      const href = URL.createObjectURL(await r.blob());
      if (win) win.location.href = href;
      else { const a = document.createElement("a"); a.href = href; a.download = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? `document.${kind}`); a.click(); }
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
      if (r.ok) { setAsk(null); toast("Sent for approval"); router.refresh(); } else toast.error(r.error);
    }
    setBusy("");
  };
  const addPhotos = async (list: File[]) => {
    for (const file of list) {
      const form = new FormData();
      form.set("id", id); const t = toast.loading(`Adding ${file.name}`);
      form.set("file", await shrink(file));
      const r = await addPhoto(form).catch(() => ({ ok: false as const, error: `${file.name} didn't upload. Check your connection and try again.` }));
      toast.dismiss(t);
      if (!r.ok) { toast.error(r.error); continue; }
      const p = r.data;
      setLinks((l) => ({ ...l, [p.path]: p.url })); setFiles((f) => ({ ...f, [p.id]: { path: p.path, w: p.w, h: p.h } }));
      const at = editor?.isFocused ? editor.state.selection.to : editor?.state.doc.content.size ?? 0;
      editor?.commands.insertContentAt(at, { type: "photo", attrs: { id: p.id, alt: file.name.replace(/\.\w+$/, "") } });
    }
  };
  addPhotosRef.current = (list) => { void addPhotos(list); };
  const ensureSigns = () => { if (!layout.signatures.length) onLayout({ ...layout, signatures: [{ person_id: "sender" }] }); };

  const saved = state === "saved" ? <><Check className="size-4" />Saved</> : state === "saving" ? <><LoaderCircle className="size-4 animate-spin" />Saving</> : <button onClick={() => void flush()} className="flex items-center gap-1.5 font-semibold text-danger"><CloudOff className="size-4" />Not saved. Try again</button>;
  return (
    <div className="flex h-dvh flex-col bg-surface">
      <header className="flex h-15 shrink-0 items-center gap-2 border-b border-line pl-2 pr-3 sm:gap-3 sm:pl-3">
        <Button asChild variant="ghost" size="icon"><Link href="/documents" aria-label="Back to documents"><ArrowLeft /></Link></Button>
        <input aria-label="Document name" value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); if (e.target.value.trim()) change({ title: e.target.value }); }} onBlur={() => { if (!title.trim()) setTitle(initial.title); }}
          className="h-9 min-w-0 flex-1 truncate rounded-lg border border-transparent px-2 text-[17px] font-bold tracking-[-0.012em] outline-none hover:border-line focus:border-ink lg:max-w-md" />
        <span role="status" className="hidden items-center gap-1.5 text-sm text-mute sm:flex">{saved}</span>
        {need > 0 && (
          <button type="button" onClick={jumpNextBlank} title="Jump to next empty blank" className={cn("tnum hidden h-7.5 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors md:flex", done >= need ? "border-line bg-sunk text-mute" : "border-ink/20 bg-sand-soft text-ink hover:bg-sand")}>
            {done >= need ? <Check className="size-3.5" /> : <TextCursorInput className="size-3.5" />}
            {done}/{need} blanks
          </button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => setPaletteOpen(true)} title="Command palette (⌘K)" className="hidden h-8.5 items-center gap-1.5 rounded-control border border-line px-2.5 text-xs font-semibold text-mute hover:border-ink/30 hover:text-ink lg:flex">
            <CmdIcon className="size-3.5" />K
          </button>
          <Menu trigger={<Button variant="ghost" size="icon" aria-label="More" busy={busy === "docx" || busy === "print"}>{busy === "docx" || busy === "print" ? null : <Ellipsis />}</Button>}>
            <MenuItem onSelect={() => tryDownload("print")}><Printer />Open to print</MenuItem>
            <MenuItem onSelect={() => tryDownload("docx")}><FileType2 />Download for Word</MenuItem>
            {needReviewer && <><MenuLine /><MenuItem disabled className="max-w-72"><Send className="shrink-0" /><span>Send for approval<span className="block text-[13px]">Nobody on letterly holds &ldquo;{unstaffed}&rdquo; yet, so print this and have it signed.</span></span></MenuItem></>}
            {canDelete && <><MenuLine /><MenuItem danger onSelect={() => setAsk("delete")}><Trash2 />Delete draft</MenuItem></>}
          </Menu>
          <Button variant={needReviewer ? "lead" : "plain"} busy={busy === "pdf"} onClick={() => tryDownload("pdf")} aria-label="Download PDF">{busy !== "pdf" && <Download />}<span className={cn(!needReviewer && "max-sm:hidden")}>PDF</span></Button>
          {!needReviewer && <Button variant="lead" onClick={trySend}><Send /><span className="max-sm:sr-only">Send for approval</span></Button>}
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", tab !== "page" && "max-lg:hidden")}>
          <Toolbar editor={editor} fields={initial.fields} onPhoto={addPhotos} onSigns={ensureSigns} />
          {canvas}
          <FloatingMenus editor={editor} fields={initial.fields} ai={ai} onPhoto={() => quickPhotoInput.current?.click()} onSigns={ensureSigns} />
          <FieldPopover
            active={inlineField}
            fields={initial.fields}
            values={values}
            date={date}
            ai={ai}
            onValue={setValue}
            onDate={(d) => { setDate(d); change({ date: d }); }}
            onClose={() => setInlineField(null)}
            onNext={jumpNextBlank}
          />
          <CommandPalette
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            editor={editor}
            fields={initial.fields}
            pages={pageCount}
            watermark={layout.watermark}
            needReviewer={needReviewer}
            onDownload={tryDownload}
            onSend={trySend}
            onFitOnePage={fitOnePage}
            onToggleWatermark={() => onLayout({ ...layout, watermark: !layout.watermark })}
            onPhoto={() => quickPhotoInput.current?.click()}
            onSigns={ensureSigns}
            onNextBlank={jumpNextBlank}
            onTab={setTab}
          />
          <input ref={quickPhotoInput} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => { void addPhotos([...(e.target.files ?? [])]); e.target.value = ""; }} />
        </div>
        <aside className={cn("flex min-h-0 flex-col border-line max-lg:flex-1 lg:w-[23.5rem] lg:border-l", tab === "page" && "max-lg:hidden")}>
          <div role="tablist" aria-label="Document tools" className="hidden h-12 shrink-0 items-center gap-1 border-b border-line px-3 lg:flex">
            {TABS.filter((t) => t.id !== "page").map((t) => {
              const on = tab === t.id || (tab === "page" && t.id === "fill");
              return <button key={t.id} role="tab" aria-selected={on} onClick={() => setTab(t.id)} className={cn("h-8.5 flex-1 rounded-[9px] px-2 text-sm font-semibold text-mute hover:text-ink", on && "bg-sunk text-ink")}>{t.label}</button>;
            })}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {changes && <div className="m-4 mb-0 flex gap-3 rounded-[14px] border border-line bg-sand-soft p-4"><TriangleAlert className="mt-0.5 size-5 shrink-0" /><p className="text-sm"><b className="block">{changes.who} asked for changes</b>{changes.text}</p></div>}
            <div hidden={tab !== "fill" && tab !== "page"}>
              <div className="grid gap-4.5 p-5">
                {need > 0 && <p className="flex items-center gap-3 text-sm font-semibold"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunk"><span className="block h-full rounded-full bg-ink transition-[width] duration-300 ease-out-quick" style={{ width: `${(done / need) * 100}%` }} /></span><span className="tnum text-mute">{done} of {need}</span></p>}
                {(needsRecipient || uses("recipient.")) && <Field label="To" error={checked && needsRecipient && !pick.recipient_id ? "Choose who this is addressed to." : undefined}>{(p) => <div data-group="recipient"><PersonPicker {...p} people={people} photos={photos} departments={college.departments} value={pick.recipient_id} none={needsRecipient ? undefined : "Nobody"} onChange={(recipient_id) => setPicked({ recipient_id })} /></div>}</Field>}
                {initial.fields.map((f: TemplateField) => <FieldInput key={f.key} f={f} value={values[f.key] ?? ""} onChange={(v) => setValue(f.key, v)} ai={ai} bad={checked && f.required && !values[f.key]?.trim()} />)}
                <Field label="Date on the letter">{(p) => <Input {...p} data-field="date" type="date" value={date} onChange={(e) => { if (!e.target.value) return; setDate(e.target.value); change({ date: e.target.value }); }} />}</Field>
                {clubs.length > 0 && <Field label="Club" optional hint={layout.marks.some((m) => m.slot === "club") ? "Its logo goes at the top of the letter." : undefined}>{(p) => <div data-group="club"><Select {...p} value={pick.club_id ?? ""} none="No club" onChange={(v) => onClubs({ club_id: v || null })} options={clubs.map((c) => ({ value: c.id, label: c.name }))} /></div>}</Field>}
                {pick.club_id && partners.length > 0 && <Field label="Together with" optional hint={partner && !partner.logo_asset_id ? `${partner.name} has no logo yet. Add it under Brand.` : "For a letter from two clubs. Both names and logos go on it."}>{(p) => <Select {...p} value={pick.club2_id ?? ""} none="No other club" onChange={(v) => onClubs({ club2_id: v || null })} options={partners.map((c) => ({ value: c.id, label: c.name }))} />}</Field>}
                {isOffice(me.role) && college.departments.length > 0 && <Field label="Department" optional>{(p) => <div data-group="department"><Select {...p} value={pick.department_id ?? ""} none="No department" onChange={(v) => setPicked({ department_id: v || null })} options={college.departments.map((c) => ({ value: c.id, label: c.name }))} /></div>}</Field>}
                {mine.length > 0 && <p className="rounded-control bg-sand-soft p-3.5 text-sm">This letter also uses {mine.map((k) => resolveField(k, data).label.toLowerCase()).join(", ")}. <Link href="/account" className="font-semibold underline underline-offset-4">Add it to your details</Link></p>}
              </div>
            </div>
            {tab === "layout" && <LayoutPanel layout={layout} onChange={onLayout} college={college} people={people} letterheadId={pick.letterhead_id} onLetterhead={onLetterhead} context={data.context} canDrag canSign={!!signature} />}
            <div hidden={tab !== "write"}><WritePanel id={id} editor={editor} fields={initial.fields} ready={ai} onValues={(v) => setValues((old) => { const next = { ...old, ...v }; change({ values: next }); return next; })} /></div>
            {tab === "history" && <>
              <Section title="Comments"><CommentsPanel documentId={id} initial={[]} /></Section>
              <Section title="Versions"><HistoryPanel id={id} versions={versions} before={flush} canRestore /></Section>
            </>}
          </div>
        </aside>
        <nav aria-label="Document tools" className="grid shrink-0 grid-cols-5 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden">
          {TABS.map((t) => <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)} className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-[11.5px] font-semibold text-mute", tab === t.id && "text-ink")}><t.icon className="size-5" strokeWidth={tab === t.id ? 2.4 : 2} />{t.label}</button>)}
        </nav>
      </div>

      <Dialog open={ask === "send"} onOpenChange={(o) => !o && setAsk(null)} title="Send this for approval?" description="You can't edit it while it's being reviewed. You can take it back until someone decides."
        footer={<><Button onClick={() => setAsk(null)}>Keep editing</Button><Button variant="lead" busy={busy === "send"} onClick={send}><Send />Send</Button></>} />
      <Dialog open={ask === "delete"} onOpenChange={(o) => !o && setAsk(null)} title="Delete this draft?" description="It goes for good, with its versions and photographs."
        footer={<><Button onClick={() => setAsk(null)}>Keep it</Button><Button variant="danger" busy={busy === "delete"} onClick={async () => { setBusy("delete"); patch.current = {}; clearTimeout(timer.current); const r = await deleteDocument({ id }); if (r.ok) { router.replace("/documents"); toast("Draft deleted"); } else { toast.error(r.error); setBusy(""); } }}>Delete draft</Button></>} />
    </div>
  );
}
