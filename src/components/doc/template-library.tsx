"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, ArchiveRestore, Copy, Ellipsis, PenLine } from "lucide-react";
import { toast } from "sonner";
import { Pills, type Card } from "./new-document";
import { StartCard } from "./start";
import { Thumb } from "./page-view";
import { Empty } from "../empty";
import { Button } from "../ui/button";
import { Menu, MenuItem } from "../ui/menu";
import { archiveTemplate, duplicateTemplate } from "@/lib/actions/library";
import { COLLECTIONS, type Collection } from "@/lib/words";

type T = Card & { archived: boolean; editable: boolean; usable: boolean };
export function TemplateLibrary({ cards, copy }: { cards: T[]; copy: boolean }) {
  const router = useRouter();
  const [only, setOnly] = useState<Collection | "old" | "">("");
  const shown = cards.filter((c) => (only === "old" ? c.archived : !c.archived && (!only || c.collection === only)));
  const groups = [...new Set(cards.filter((c) => !c.archived).map((c) => c.collection))];
  const menu = (c: T) => (copy || c.editable) && (
    <div className="absolute bottom-0 right-0 top-auto translate-y-[2px]" style={{ bottom: "auto", top: "calc(100cqw * 0.9 + 8px)" }}>
      <Menu trigger={<Button variant="ghost" size="icon-sm" aria-label={`More for ${c.name}`}><Ellipsis /></Button>}>
        {c.editable && <MenuItem asChild><Link href={`/templates/${c.id}`}><PenLine />Edit template</Link></MenuItem>}
        {copy && <MenuItem onSelect={async () => { const r = await duplicateTemplate({ id: c.id }); if (r.ok) router.push(`/templates/${r.data}`); else toast.error(r.error); }}><Copy />Make a copy</MenuItem>}
        {c.editable && <MenuItem onSelect={async () => { const r = await archiveTemplate({ id: c.id, archived: !c.archived }); if (r.ok) toast(c.archived ? "Back in the library" : "Put away. Documents already written keep working."); else toast.error(r.error); }}>{c.archived ? <><ArchiveRestore />Bring back</> : <><Archive />Put away</>}</MenuItem>}
      </Menu>
    </div>
  );
  return (
    <>
      <div className="mb-6"><Pills value={only} onChange={setOnly} options={[...groups.map((g) => ({ value: g as Collection | "old", label: COLLECTIONS[g] })), ...(cards.some((c) => c.archived) ? [{ value: "old" as const, label: "Put away" }] : [])]} /></div>
      {shown.length ? <div className="tints grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4">{shown.map((c) => (
        <div key={c.id} className="@container">{c.usable && !c.archived ? <StartCard {...c}>{menu(c)}</StartCard> : (
          <div className="relative"><div className="aspect-[4/3.6] overflow-hidden rounded-[18px] border-[2.5px] border-ink bg-(--tint,var(--sand)) px-[13%] pt-[9%] opacity-70"><Thumb data={c.data} /></div><p className="mt-2.5 pr-8 font-bold leading-snug">{c.name}</p><p className="mt-0.5 line-clamp-2 text-sm text-mute">{c.archived ? "Put away" : c.description}</p>{menu(c)}</div>
        )}</div>
      ))}</div> : <Empty title="No templates here yet" />}
    </>
  );
}
