"use client";
import { useState } from "react";
import { Check, ChevronsUpDown, LoaderCircle, Sparkles } from "lucide-react";
import { Popover } from "radix-ui";
import { Command } from "cmdk";
import { toast } from "sonner";
import { Field, Input, Textarea, control } from "../ui/field";
import { Select } from "../ui/select";
import { Avatar } from "../ui/bits";
import { Menu, MenuItem } from "../ui/menu";
import { pastedTable } from "@/engine/copies";
import { editText, writeAnswer } from "@/lib/actions/ai";
import type { TemplateField, Values } from "@/engine/types";
import type { College, Person } from "@/lib/context";
import { cn } from "@/lib/utils";

const TYPES = { text: "text", number: "number", date: "date", time: "time" } as const;

/** Tidy one long answer without leaving the form. */
export function Polish({ text, onDone, label, write }: { text: string; onDone: (t: string) => void; /** What is being worded, for people who can't see which box this belongs to. */ label: string; write?: () => ReturnType<typeof writeAnswer> }) {
  const [busy, setBusy] = useState(false);
  const run = async (how: "grammar" | "formal" | "shorter" | "clearer" | "write") => {
    setBusy(true);
    const r = await (how === "write" ? write!() : editText({ text, how })).catch(() => ({ ok: false as const, error: "That didn't reach the server. Check your connection and try again." }));
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    onDone(r.data);
    toast(how === "write" ? "Written. Check it says what happened." : "Rewritten", { action: { label: "Undo", onClick: () => onDone(text) } });
  };
  const has = text.trim().length > 1;
  const face = (go?: () => void) => <button type="button" onClick={go} disabled={busy || (!write && !has)} aria-busy={busy || undefined} className="flex min-h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[9px] border-2 border-ink bg-field-say px-2 text-[13px] font-bold hover:bg-sand-soft disabled:opacity-40">{busy ? <LoaderCircle aria-hidden className="size-3.5 animate-spin" /> : <Sparkles aria-hidden className="size-3.5" />}{busy ? "Writing" : has ? "Improve" : "Write for me"}<span className="sr-only">: {label}</span></button>;
  // With nothing written yet there is only one thing to do, so one press does it.
  if (!has) return face(write && (() => void run("write")));
  return (
    <Menu trigger={face()}>
      {write && <MenuItem onSelect={() => run("write")}>Turn my notes into full sentences</MenuItem>}
      <MenuItem onSelect={() => run("grammar")}>Fix grammar</MenuItem><MenuItem onSelect={() => run("formal")}>More formal</MenuItem><MenuItem onSelect={() => run("clearer")}>Clearer</MenuItem><MenuItem onSelect={() => run("shorter")}>Shorter</MenuItem>
    </Menu>
  );
}

export function PersonPicker({ people, value, onChange, photos, departments, id, placeholder = "Choose a person", none, typed, onTyped }: {
  people: Person[]; value: string | null; onChange: (id: string | null) => void; photos: Record<string, string>; departments: College["departments"]; id?: string; placeholder?: string; none?: string;
  /** A post written in by hand, for when nobody listed fits. */ typed?: string; onTyped?: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const chosen = people.find((p) => p.id === value);
  const line = (p: Person) => [p.designation, departments.find((d) => d.id === p.department_id)?.code].filter(Boolean).join(", ");
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger id={id} className={cn(control, "flex min-h-11 items-center gap-2.5 py-1.5 text-left", !chosen && !typed && "text-mute")}>
        {chosen ? <><Avatar name={chosen.name} src={photos[chosen.photo_asset_id ?? ""]} className="size-7.5 text-[11px]" /><span className="min-w-0 flex-1 leading-tight"><b className="block truncate text-sm">{chosen.name}</b><span className="block truncate text-[13px] text-mute">{line(chosen)}</span></span></> : <span className="min-w-0 flex-1 truncate">{typed || placeholder}</span>}
        <ChevronsUpDown className="size-4 shrink-0 text-mute" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={5} className="z-60 w-(--radix-popover-trigger-width) min-w-72 overflow-hidden rounded-[16px] border-2 border-ink bg-surface shadow-float duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-97">
          <Command>
            <Command.Input value={q} onValueChange={setQ} maxLength={160} placeholder={onTyped ? "Search, or type a post" : "Search by name or post"} className="h-11 w-full border-b border-line bg-transparent px-4 text-[15px] outline-none placeholder:text-mute" />
            <Command.List className="max-h-72 overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-6 text-center text-sm text-mute">{people.length ? "Nobody by that name." : "The directory is empty. An administrator can add people to it."}</Command.Empty>
              {none && <Command.Item value={none} onSelect={() => { onChange(null); setOpen(false); }} className="cursor-pointer rounded-[9px] px-3 py-2 text-mute data-[selected=true]:bg-sand-soft">{none}</Command.Item>}
              {onTyped && q.trim() && <Command.Item value={`${q} (typed)`} onSelect={() => { onTyped(q.trim()); setQ(""); setOpen(false); }} className="cursor-pointer rounded-[9px] px-3 py-2 data-[selected=true]:bg-sand-soft">Address it to <b>{q.trim()}</b></Command.Item>}
              {people.map((p) => (
                <Command.Item key={p.id} value={`${p.name} ${line(p)} ${p.id}`} onSelect={() => { onChange(p.id); setOpen(false); }} className="flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 py-2 data-[selected=true]:bg-sand-soft">
                  <Avatar name={p.name} src={photos[p.photo_asset_id ?? ""]} className="size-8 text-[11px]" /><span className="min-w-0 flex-1 leading-tight"><b className="block truncate text-sm">{p.name}</b><span className="block truncate text-[13px] text-mute">{line(p)}</span></span>
                  {p.id === value && <Check className="size-4" />}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Rows from a spreadsheet become a table on the page, written the way letterly writes one: | Name | Roll number | */
const pasteRows = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
  const rows = pastedTable(e.clipboardData.getData("text/plain"));
  if (!rows) return;
  e.preventDefault();
  const el = e.currentTarget, before = el.value.slice(0, el.selectionStart), after = el.value.slice(el.selectionEnd);
  const text = rows.map((r) => `| ${r.map((c) => c.replace(/\|/g, "/")).join(" | ")} |`).join("\n");
  // Typed in rather than set, so Undo takes it back.
  document.execCommand("insertText", false, `${before.trim() && !/\n\s*\n$/.test(before) ? "\n\n" : ""}${text}${after.trim() ? "\n\n" : ""}`);
};

/** Enter in a list starts the next item, and Enter on an empty one ends the list. */
const carryOn = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
  const el = e.currentTarget, at = el.selectionStart;
  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || at !== el.selectionEnd) return;
  const from = el.value.lastIndexOf("\n", at - 1) + 1, m = /^([-•]|(\d+)[.)]) (.*)$/.exec(el.value.slice(from, at));
  if (!m) return;
  e.preventDefault();
  if (!m[3].trim()) { el.setSelectionRange(from, at); document.execCommand("insertText", false, "\n"); }
  else document.execCommand("insertText", false, `\n${m[2] ? `${+m[2] + 1}. ` : `${m[1]} `}`);
};

export function FieldInput({ f, value, onChange, ai, bad, write }: { write?: () => ReturnType<typeof writeAnswer>; f: TemplateField; value: string; onChange: (v: string) => void; ai: boolean; bad?: boolean }) {
  return (
    <Field label={f.label} optional={!f.required} hint={f.type === "text" || f.type === "textarea" ? undefined : f.hint} error={bad ? "This is needed before you submit." : undefined}
      action={ai && f.type === "textarea" ? <Polish text={value} onDone={onChange} label={f.label} write={write} /> : undefined}>
      {(p) => f.type === "textarea" ? <Textarea {...p} data-field={f.key} value={value} onChange={(e) => onChange(e.target.value)} onPaste={pasteRows} onKeyDown={carryOn} placeholder={f.hint} rows={4} maxLength={12000} className="field-sizing-content max-h-80" />
        : f.type === "select" ? <div data-group={f.key}><Select {...p} value={value} onChange={onChange} none={f.required ? undefined : "Leave blank"} options={(f.options ?? []).map((o) => ({ value: o, label: o }))} /></div>
          : <Input {...p} data-field={f.key} type={TYPES[f.type]} min={f.type === "number" ? 0 : undefined} value={value} onChange={(e) => onChange(e.target.value)} placeholder={f.hint} maxLength={500} />}
    </Field>
  );
}
export const fieldsDone = (fields: TemplateField[], v: Values) => fields.filter((f) => f.required && v[f.key]?.trim()).length;
