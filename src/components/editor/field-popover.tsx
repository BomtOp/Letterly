"use client";
import { useEffect, useRef } from "react";
import { ArrowRight, X } from "lucide-react";
import { FieldInput } from "./fields-panel";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import type { TemplateField } from "@/engine/types";

export type InlineField = { key: string; rect: { top: number; left: number; bottom: number } };

export function FieldPopover({ active, fields, values, date, ai, onValue, onDate, onClose, onNext }: {
  active: InlineField | null; fields: TemplateField[]; values: Record<string, string>; date: string; ai: boolean;
  onValue: (key: string, v: string) => void; onDate: (d: string) => void; onClose: () => void; onNext: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    requestAnimationFrame(() => { ref.current?.querySelector<HTMLElement>("input, textarea, select, button")?.focus(); });
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown); };
  }, [active, onClose]);

  if (!active) return null;
  const f = fields.find((x) => x.key === active.key);
  const isDate = active.key === "date";
  if (!f && !isDate) return null;

  const left = Math.max(16, Math.min(typeof window !== "undefined" ? window.innerWidth - 340 : 400, active.rect.left));
  const top = Math.max(64, Math.min(typeof window !== "undefined" ? window.innerHeight - 260 : 400, active.rect.bottom + 8));

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={f?.label ?? "Date on the letter"}
      className="fixed z-50 w-80 rounded-panel border border-ink/15 bg-surface p-4 shadow-float"
      style={{ top, left }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && f?.type !== "textarea" && !e.shiftKey) { e.preventDefault(); onNext(); }
      }}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-mute">Quick fill</span>
        <button type="button" aria-label="Close" onClick={onClose} className="grid size-6 place-items-center rounded-md text-mute hover:bg-sunk hover:text-ink"><X className="size-3.5" /></button>
      </div>
      {isDate ? (
        <Field label="Date on the letter">{(p) => <Input {...p} type="date" value={date} onChange={(e) => { if (e.target.value) onDate(e.target.value); }} />}</Field>
      ) : f ? (
        <FieldInput f={f} value={values[f.key] ?? ""} onChange={(v) => onValue(f.key, v)} ai={ai} />
      ) : null}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[11.5px] text-mute">{f?.type === "textarea" ? "Esc to close" : "Enter for next blank"}</span>
        <Button size="sm" variant="solid" onClick={onNext}>Next blank<ArrowRight /></Button>
      </div>
    </div>
  );
}
