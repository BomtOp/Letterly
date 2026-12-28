"use client";
import { useState, useTransition } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/field";
import { forget, rememberThis } from "@/lib/actions/memory";

/** Everything it has learned, in plain sentences. The writer can add to it and take things out. */
export function Memory({ start }: { start: { id: string; fact: string }[] }) {
  const [list, setList] = useState(start), [fact, setFact] = useState(""), [busy, go] = useTransition();
  const add = (text: string) => go(async () => {
    const r = await rememberThis({ fact: text });
    if (!r.ok) return void toast.error(r.error);
    setList((l) => [r.data, ...l]); setFact("");
  });
  const drop = (m: { id: string; fact: string }) => go(async () => {
    const r = await forget({ ids: [m.id] });
    if (!r.ok) return void toast.error(r.error);
    setList((l) => l.filter((x) => x.id !== m.id));
    toast("Forgotten", { action: { label: "Undo", onClick: () => add(m.fact) } });
  });
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); if (fact.trim()) add(fact); }}>
        <Field label="Tell it something to remember">{(p) => <div className="flex gap-2"><Input {...p} value={fact} maxLength={300} onChange={(e) => setFact(e.target.value)} placeholder="Our events are always in Seminar Hall 2" /><Button type="submit" busy={busy} disabled={fact.trim().length < 3}>Add</Button></div>}</Field>
      </form>
      {list.length ? <ul className="mt-4 max-h-96 divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="What it remembers">{list.map((m) => (
        <li key={m.id} className="flex items-start gap-3 py-2.5"><span className="min-w-0 flex-1 break-words font-medium">{m.fact}</span><Button size="icon-sm" variant="ghost" disabled={busy} aria-label={`Forget: ${m.fact}`} onClick={() => drop(m)}><X aria-hidden /></Button></li>
      ))}</ul> : <p className="mt-4 text-sm text-mute">Nothing yet. It notes lasting things as you describe your letters.</p>}
    </>
  );
}
