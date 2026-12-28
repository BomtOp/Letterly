"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Search, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { StartCard } from "./start";
import { Button } from "../ui/button";
import { Input, Textarea } from "../ui/field";
import { Empty } from "../empty";
import type { DocumentData } from "@/engine/types";
import { startFromDescription } from "@/lib/actions/ai";
import { cn } from "@/lib/utils";
import { COLLECTIONS, type Collection } from "@/lib/words";

export type Card = { id: string; name: string; description: string; collection: Collection; pinned?: boolean; data: DocumentData };
export const Pills = <V extends string>({ value, onChange, options }: { value: V | ""; onChange: (v: V | "") => void; options: { value: V; label: string }[] }) => (
  <div role="group" aria-label="Show" className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
    {[{ value: "" as const, label: "All" }, ...options].map((o) => <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cn("h-9 whitespace-nowrap rounded-full border-2 border-ink bg-surface px-4 text-sm font-bold text-ink transition-colors duration-100 hover:bg-sand-soft", value === o.value && "bg-sand hover:bg-sand")}>{o.label}</button>)}
  </div>
);

/** The few people reach for most, then the rest. Once somebody is looking for something it is one list. */
export function Shelves<T extends Card>({ cards, whole, children }: { cards: T[]; whole: boolean; children: (c: T) => React.ReactNode }) {
  const grid = (list: T[]) => <div className="tints grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4">{list.map(children)}</div>;
  const top = cards.filter((c) => c.pinned), rest = cards.filter((c) => !c.pinned);
  if (!whole || !top.length || !rest.length) return grid(cards);
  return <><h2 className="tape mb-5">Start here</h2>{grid(top)}<h2 className="tape mb-5 mt-12">Everything else</h2>{grid(rest)}</>;
}

export function NewDocument({ cards, ai }: { cards: Card[]; ai: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<Collection | "">("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = useMemo(() => cards.filter((c) => (!only || c.collection === only) && `${c.name} ${c.description}`.toLowerCase().includes(q.trim().toLowerCase())), [cards, only, q]);
  const groups = [...new Set(cards.map((c) => c.collection))];
  return (
    <>
      {ai && (
        <form className="panel mb-9 !bg-[#cfeaff] p-5 sm:p-6" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await startFromDescription({ description: about }); if (r.ok) router.push(`/documents/${r.data}`); else { toast.error(r.error); setBusy(false); } }}>
          <label htmlFor="about" className="flex items-center gap-2 font-loud text-[26px] tracking-[0.025em]"><Sparkles className="size-5" />Say what you need</label>
          <Textarea id="about" value={about} onChange={(e) => setAbout(e.target.value)} rows={3} maxLength={4000} className="mt-3" placeholder="On duty for six of us at the hackathon at Lakeside University on 14 and 15 August" />
          <div className="mt-3 flex items-center justify-between gap-4"><p className="text-sm text-mute">Letterly picks the template and fills in what you&rsquo;ve told it.</p><Button type="submit" variant="lead" busy={busy} disabled={about.trim().length < 8}>Write it</Button></div>
        </form>
      )}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Pills value={only} onChange={setOnly} options={groups.map((g) => ({ value: g, label: COLLECTIONS[g] }))} />
        <div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-mute" /><Input aria-label="Search templates" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search templates" className="pl-9" /></div>
      </div>
      {shown.length ? <Shelves cards={shown} whole={!only && !q.trim()}>{(c) => <StartCard key={c.id} {...c} />}</Shelves> : <Empty title="No template matches that">Try a different word, or start from a blank letterhead.</Empty>}
    </>
  );
}
