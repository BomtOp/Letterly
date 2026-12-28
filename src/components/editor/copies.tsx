"use client";
import { useMemo, useRef, useState } from "react";
import { FileUp, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Field, Textarea } from "../ui/field";
import { Select } from "../ui/select";
import { Toggle } from "../ui/bits";
import { copiesGap, copyFields, makeCopies, matchColumns, MOST_COPIES, readTable } from "@/engine/copies";
import { formatValue } from "@/engine/fields";
import type { Copies, TemplateField } from "@/engine/types";

/** Everyone who gets a copy, and what theirs says. */
export function CopiesTable({ copies, fields, most = MOST_COPIES }: { copies: Copies; fields: TemplateField[]; most?: number }) {
  const cell = "max-w-52 truncate px-3 py-2 text-left";
  const by = copies.keys.map((k) => fields.find((f) => f.key === k));
  return (
    <div className="max-h-72 overflow-auto rounded-control border border-line">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-sunk"><tr>{copies.keys.map((k, i) => <th key={k} scope="col" className={`${cell} font-semibold`}>{by[i]?.label ?? k}</th>)}</tr></thead>
        <tbody className="divide-y divide-line">{copies.rows.slice(0, most).map((r, n) => <tr key={n}>{r.map((v, i) => <td key={i} className={cell}>{v ? formatValue(by[i], v) : <span className="text-danger">Empty</span>}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** The line in the form that says how many copies there will be. */
export function CopiesCard({ copies, onEdit, onRemove }: { copies: Copies | null; onEdit: () => void; onRemove: () => void }) {
  if (!copies) return <button type="button" onClick={onEdit} className="flex w-full items-center gap-3 rounded-[14px] border border-dashed border-line-strong p-3.5 text-left hover:border-mute"><Users className="size-5 shrink-0 text-mute" /><span className="text-sm"><b className="block font-semibold">Make one for each person</b><span className="text-mute">Paste a list and get a copy for every name, in one PDF.</span></span></button>;
  return (
    <div className="rounded-[14px] border border-line bg-sand-soft p-3.5 text-sm">
      <p><b className="block font-semibold">{copies.rows.length} {copies.rows.length === 1 ? "copy" : "copies"}</b><span className="text-mute">The page shows the first. The PDF has them all.</span></p>
      <div className="mt-3 flex gap-2"><Button size="sm" onClick={onEdit}>New list</Button><Button size="sm" variant="ghost" onClick={onRemove}>Make only one</Button></div>
    </div>
  );
}

export function CopiesDialog({ open, onClose, fields, onDone }: { open: boolean; onClose: () => void; fields: TemplateField[]; onDone: (c: Copies) => void }) {
  return <Dialog wide open={open} onOpenChange={(o) => !o && onClose()} title="Make one for each person" description="Copy the rows from Excel or Google Sheets and paste them here.">{open && <Form fields={fields} onDone={onDone} />}</Dialog>;
}
function Form({ fields, onDone }: { fields: TemplateField[]; onDone: (c: Copies) => void }) {
  const [text, setText] = useState("");
  const [own, setOwn] = useState<{ headings?: boolean; columns: Record<string, number> }>({ columns: {} });
  const file = useRef<HTMLInputElement>(null);
  const list = copyFields(fields);
  const table = useMemo(() => readTable(text), [text]);
  const guess = useMemo(() => matchColumns(table, fields), [table, fields]);
  const headings = own.headings ?? guess.headings;
  const columns = Object.fromEntries(Object.entries({ ...guess.columns, ...own.columns }).filter(([, i]) => i >= 0 && i < (table[0]?.length ?? 0)));
  const copies = makeCopies(headings ? table.slice(1) : table, columns, fields);
  const put = (t: string) => { setText(t); setOwn({ columns: {} }); };
  const none = !copies.keys.length || !copies.rows.length;
  const problem = none ? null : copies.rows.length > MOST_COPIES ? `That's ${copies.rows.length} rows. One document can make ${MOST_COPIES} copies, so split the list.`
    : copies.rows.some((r) => r.some((v) => v.length > 500)) ? "One of the cells is too long for a blank." : copiesGap(copies, fields, headings ? 2 : 1);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <Field label="The list" hint="A heading row such as Name helps letterly match the columns. A plain list of names works too."
        action={<button type="button" onClick={() => file.current?.click()} className="flex items-center gap-1 text-[13px] font-semibold text-mute hover:text-ink"><FileUp className="size-3.5" />Open a CSV file</button>}>
        {(p) => <Textarea {...p} autoFocus rows={6} value={text} onChange={(e) => put(e.target.value)} maxLength={200_000} className="whitespace-pre font-mono text-[13px]" placeholder={"Name\tRoll number\nAsha Verma\t21"} />}
      </Field>
      <input ref={file} type="file" accept=".csv,.tsv,.txt,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; if (f.size > 200_000 || /\.xlsx?$/i.test(f.name)) return void toast.error("Open it in Excel, then copy and paste the rows."); put(await f.text()); }} />
      {table.length > 0 && <>
        {table.length > 1 && <Toggle label="The first row is headings" checked={headings} onChange={(h) => setOwn((o) => ({ ...o, headings: h }))} />}
        <div className="grid gap-3.5 sm:grid-cols-2">{list.map((f) => (
          <Field key={f.key} label={f.label}>{(p) => <Select {...p} value={columns[f.key] === undefined ? "" : String(columns[f.key])} none="Same on every copy" onChange={(v) => setOwn((o) => ({ ...o, columns: { ...o.columns, [f.key]: v === "" ? -1 : Number(v) } }))}
            options={table[0].map((h, i) => ({ value: String(i), label: headings && h ? h : `Column ${i + 1}: ${table[0][i]}` }))} />}</Field>
        ))}</div>
        {!none && <CopiesTable copies={copies} fields={fields} />}
      </>}
      <div className="flex flex-wrap items-center justify-end gap-3 pb-2">{problem && <p role="alert" className="mr-auto text-sm font-medium text-danger">{problem}</p>}
        <Button variant="lead" disabled={none || !!problem} onClick={() => onDone(copies)}>{none ? "Make copies" : `Make ${copies.rows.length} ${copies.rows.length === 1 ? "copy" : "copies"}`}</Button></div>
    </div>
  );
}
