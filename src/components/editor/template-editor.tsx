"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowUp, ChevronRight, CornerDownLeft, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCanvas } from "./canvas";
import { makeSignSpace } from "./nodes";
import { Toolbar } from "./toolbar";
import { LayoutPanel, Section } from "./layout-panel";
import { Toggle } from "../ui/bits";
import { ThemeButton } from "../theme";
import { Button } from "../ui/button";
import { Field, Input, Textarea } from "../ui/field";
import { Select } from "../ui/select";
import { mergeLayout } from "@/engine/layout";
import { isBuiltIn } from "@/engine/fields";
import type { DocContent, DocumentData, FieldType, Layout, TemplateField } from "@/engine/types";
import { saveTemplate } from "@/lib/actions/library";
import { contextFor, type College, type Person, type Profile } from "@/lib/context";
import { cn } from "@/lib/utils";
import { CATEGORIES, COLLECTIONS, isOffice, keysOf, ROLES, type Category, type Collection, type Role } from "@/lib/words";

export type TemplateSettings = {
  id?: string; name: string; description: string; category: Category; collection: Collection; letterhead_id: string | null; chain_id: string | null; needs_recipient: boolean; allowed_roles: Role[]; department_id: string | null; club_id: string | null;
};
const KINDS: Record<FieldType, string> = { text: "Short answer", textarea: "Long answer", date: "Date", time: "Time", number: "Number", select: "Choice" };
type Tab = "questions" | "layout" | "settings" | "page";

export function TemplateEditor({ start, initial, college, people, chains, me }: { start: TemplateSettings; initial: DocumentData; college: College; people: Person[]; chains: { id: string; name: string; is_default: boolean }[]; me: Profile }) {
  const router = useRouter();
  const [s, setS] = useState(start);
  const [content, setContent] = useState<DocContent>(initial.content);
  const [fields, setFields] = useState<TemplateField[]>(initial.fields);
  const [layout, setLayout] = useState<Layout>(initial.layout);
  const [tab, setTab] = useState<Tab>("questions");
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(!start.id);
  const [busy, setBusy] = useState(false);
  const touch = <T,>(set: (v: T) => void) => (v: T) => { set(v); setDirty(true); };
  const put = (p: Partial<TemplateSettings>) => touch(setS)({ ...s, ...p });
  const editField = (i: number, p: Partial<TemplateField>) => touch(setFields)(fields.map((f, k) => (k === i ? { ...f, ...p } : f)));
  useEffect(() => { if (!dirty) return; const warn = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", warn); return () => removeEventListener("beforeunload", warn); }, [dirty]);

  const data = useMemo<DocumentData>(() => ({ ...initial, title: s.name, content, fields, layout, context: contextFor(college, me, layout, { department_id: s.department_id ?? me.department_id, club_id: s.club_id ?? me.club_id, people }) }), [initial, s, content, fields, layout, college, me, people]);
  const [links] = useState({});
  const { editor, node } = useCanvas({ data, links, content: initial.content, onChange: touch(setContent), onPick: (k) => { if (!isBuiltIn(k)) { setTab("questions"); setOpen(k); } }, onLayout: touch(setLayout) });

  const add = () => {
    let key = "question", n = 1;
    while (fields.some((f) => f.key === key)) key = `question_${++n}`;
    touch(setFields)([...fields, { key, label: "New question", type: "text", required: true, hint: "" }]);
    setOpen(key);
  };
  const place = (key: string) => { editor?.chain().focus().insertContent({ type: "field", attrs: { key } }).run(); };
  const drop = (key: string) => {
    if (editor) {
      const at: [number, number][] = [];
      editor.state.doc.descendants((n, pos) => { if (n.type.name === "field" && n.attrs.key === key) at.push([pos, pos + n.nodeSize]); });
      const tr = editor.state.tr;
      at.reverse().forEach(([a, b]) => tr.delete(a, b));
      if (at.length) editor.view.dispatch(tr);
    }
    touch(setFields)(fields.filter((f) => f.key !== key));
  };
  const save = async () => {
    setBusy(true);
    const r = await saveTemplate({ ...s, content, fields: fields.map((f) => ({ ...f, options: f.type === "select" ? (f.options ?? []).map((o) => o.trim()).filter(Boolean) : undefined })), layout });
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    setDirty(false); toast("Template saved. New documents will use it.");
    if (!s.id) router.replace(`/templates/${r.data}`); else router.refresh();
  };
  const roles = keysOf(ROLES);
  return (
    <div className="relative flex h-dvh flex-col overflow-clip bg-surface">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b-[2.5px] border-ink bg-surface pl-2 pr-3 sm:gap-3 sm:pl-3">
        <Button asChild variant="ghost" size="icon"><Link href="/templates" aria-label="Back to templates"><ArrowLeft /></Link></Button>
        <h1 className="sr-only">{s.name || "Template"}</h1><input aria-label="Template name" value={s.name} maxLength={120} onChange={(e) => put({ name: e.target.value })} className="h-9 min-w-0 flex-1 truncate rounded-lg border border-transparent px-2 text-[17px] font-bold tracking-[-0.012em] outline-none hover:border-line focus:border-ink lg:max-w-md" />
        <span className="ml-auto text-sm text-mute max-sm:hidden">{dirty ? "Not saved yet" : "Saved"}</span>
        <ThemeButton className="max-sm:ml-auto" /><Button variant="lead" busy={busy} disabled={!dirty || !s.name.trim()} onClick={save}>Save template</Button>
      </header>
      <main id="main" className="whole flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", tab !== "page" && "max-lg:hidden")}><Toolbar editor={editor} fields={fields} />{node}</div>
        <section aria-label="Questions and settings" className={cn("flex min-h-0 flex-col border-ink max-lg:flex-1 lg:w-[23.5rem] lg:border-l-[2.5px]", tab === "page" && "max-lg:hidden lg:flex")}>
          <div role="tablist" aria-label="Template tools" className="hidden h-12 shrink-0 items-center gap-1 border-b border-line px-3 lg:flex">
            {(["questions", "layout", "settings"] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("h-8.5 flex-1 rounded-[9px] text-sm font-bold capitalize text-mute hover:text-ink", (tab === t || (tab === "page" && t === "questions")) && "bg-sand text-ink shadow-[inset_0_0_0_2px_var(--ink)] hover:bg-sand")}>{t}</button>)}
          </div>
          <div className="bigger relative min-h-0 flex-1 overflow-y-auto">
            {(tab === "questions" || tab === "page") && (
              <div className="p-5">
                <p className="mb-4 text-sm text-mute">Whoever uses this template answers these. Each answer goes wherever you place its blank on the page.</p>
                <ul className="grid gap-2">{fields.map((f, i) => (
                  <li key={f.key} className="rounded-[16px] border-2 border-ink">
                    <div className="flex items-center gap-1 p-1.5 pl-1">
                      <button aria-expanded={open === f.key} onClick={() => setOpen(open === f.key ? null : f.key)} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left"><ChevronRight className={cn("size-4 shrink-0 text-mute transition-transform duration-150", open === f.key && "rotate-90")} /><span className="min-w-0"><b className="block truncate text-sm">{f.label || "Untitled"}</b><span className="text-[13px] text-mute">{KINDS[f.type]}{!f.required && ", optional"}</span></span></button>
                      <Button size="icon-sm" variant="ghost" aria-label={`Place ${f.label} on the page`} title="Place where the cursor is" onClick={() => place(f.key)}><CornerDownLeft /></Button>
                    </div>
                    {open === f.key && (
                      <div className="grid gap-3.5 border-t border-line p-4">
                        <Field label="Question">{(p) => <Input {...p} value={f.label} maxLength={80} onChange={(e) => editField(i, { label: e.target.value })} />}</Field>
                        <Field label="Kind of answer">{(p) => <Select {...p} value={f.type} onChange={(v) => editField(i, { type: v as FieldType })} options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} />}</Field>
                        {f.type === "select" ? <Field label="Choices" hint="One on each line.">{(p) => <Textarea {...p} value={(f.options ?? []).join("\n")} onChange={(e) => editField(i, { options: e.target.value.split("\n").slice(0, 40) })} />}</Field>
                          : <Field label="Example" optional>{(p) => <Input {...p} value={f.hint ?? ""} maxLength={200} onChange={(e) => editField(i, { hint: e.target.value })} />}</Field>}
                        <Toggle label="Must be answered" checked={!!f.required} onChange={(required) => editField(i, { required })} />
                        <div className="flex justify-between"><Button size="sm" disabled={!i} onClick={() => { const n = [...fields]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; touch(setFields)(n); }}><ArrowUp />Move up</Button><Button size="sm" variant="danger" onClick={() => drop(f.key)}><Trash2 />Remove</Button></div>
                      </div>
                    )}
                  </li>
                ))}</ul>
                <Button className="mt-3" size="sm" onClick={add} disabled={fields.length >= 40}><Plus />Add a question</Button>
              </div>
            )}
            {tab === "layout" && <LayoutPanel layout={layout} onChange={(l) => { makeSignSpace(editor, layout, l, data); touch(setLayout)(l); }} college={college} people={people} letterheadId={s.letterhead_id ?? college.letterheads.find((l) => l.is_default)?.id} context={data.context} canDrag
              onLetterhead={(id) => { put({ letterhead_id: id }); setLayout({ ...mergeLayout(college.letterheads.find((l) => l.id === id)?.layout), marks: layout.marks, signatures: layout.signatures, orientation: layout.orientation, size: layout.size }); }} />}
            {tab === "settings" && <>
              <Section title="About">
                <Field label="Description" optional>{(p) => <Textarea {...p} value={s.description} maxLength={400} onChange={(e) => put({ description: e.target.value })} />}</Field>
                <Field label="Shelf">{(p) => <Select {...p} value={s.collection} onChange={(v) => put({ collection: v as Collection })} options={Object.entries(COLLECTIONS).map(([value, label]) => ({ value, label }))} />}</Field>
                <Field label="Filed as">{(p) => <Select {...p} value={s.category} onChange={(v) => put({ category: v as Category })} options={Object.entries(CATEGORIES).map(([value, label]) => ({ value, label }))} />}</Field>
              </Section>
              <Section title="Approval">
                <Field label="Route">{(p) => <Select {...p} value={s.chain_id ?? ""} none={`Standard (${chains.find((c) => c.is_default)?.name ?? "not set"})`} onChange={(v) => put({ chain_id: v || null })} options={chains.map((c) => ({ value: c.id, label: c.name }))} />}</Field>
                <Toggle label="Must be addressed to someone" checked={s.needs_recipient} onChange={(needs_recipient) => put({ needs_recipient })} />
              </Section>
              <Section title="Who can use it">
                {roles.map((r) => <Toggle key={r} label={ROLES[r]} checked={s.allowed_roles.includes(r)} onChange={(on) => put({ allowed_roles: roles.filter((x) => (x === r ? on : s.allowed_roles.includes(x))) })} />)}
                {isOffice(me.role) && <>
                  <Field label="Department" optional>{(p) => <Select {...p} value={s.department_id ?? ""} none="Every department" onChange={(v) => put({ department_id: v || null })} options={college.departments.map((d) => ({ value: d.id, label: d.name }))} />}</Field>
                  <Field label="Club" optional>{(p) => <Select {...p} value={s.club_id ?? ""} none="Every club" onChange={(v) => put({ club_id: v || null })} options={college.clubs.map((d) => ({ value: d.id, label: d.name }))} />}</Field></>}
              </Section>
            </>}
          </div>
        </section>
        <nav aria-label="Template tools" className="grid shrink-0 grid-cols-4 border-t-[2.5px] border-ink bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
          {(["questions", "page", "layout", "settings"] as const).map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)} className={cn("h-13 text-sm font-bold capitalize text-mute", tab === t && "text-ink")}>{t}</button>)}
        </nav>
      </main>
    </div>
  );
}
