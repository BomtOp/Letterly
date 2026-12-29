"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Pages } from "../doc/page-view";
import { LayoutPanel, Section } from "./layout-panel";
import { Toggle } from "../ui/bits";
import { ThemeButton } from "../theme";
import { Button } from "../ui/button";
import { parseMarkup } from "@/engine/markup";
import type { DocumentData, Layout } from "@/engine/types";
import { deleteLetterhead, saveLetterhead } from "@/lib/actions/library";
import { contextFor, type College, type Person, type Profile } from "@/lib/context";

const LINES = "This is where the letter goes. The words here only show how text sits on the page, and how it runs round the logos on the right.";
const SAMPLE = parseMarkup(`**Date:** {{date}}\n\n**To**\nThe person you are writing to\n{{institution.name}}\n{{institution.address}}\n{{institution.city}}\n\n**Subject: A sample, to check how the page looks**\n\n${LINES} ${LINES}\n\n${LINES} ${LINES} ${LINES}\n\n[signatures:left]`);
export function LetterheadEditor({ id, start, college, people, me, date }: { id?: string; start: { name: string; layout: Layout; is_default: boolean }; college: College; people: Person[]; me: Profile; date: string }) {
  const router = useRouter();
  const [name, setName] = useState(start.name);
  const [layout, setLayout] = useState(start.layout);
  const [standard, setStandard] = useState(start.is_default);
  const [busy, setBusy] = useState("");
  const data = useMemo<DocumentData>(() => ({ title: name, content: SAMPLE, fields: [], values: {}, layout, date, ref: null, files: {}, context: contextFor(college, me, layout, { department_id: me.department_id ?? college.departments[0]?.id, club_id: me.club_id ?? college.clubs[0]?.id, people }) }), [name, layout, date, college, me, people]);
  const save = async () => {
    setBusy("save");
    const r = await saveLetterhead({ id, name, layout, is_default: standard });
    setBusy("");
    if (!r.ok) return void toast.error(r.error);
    toast("Letterhead saved. New documents will use it.");
    if (!id) router.replace(`/letterheads/${r.data}`); else router.refresh();
  };
  return (
    <div className="relative flex h-dvh flex-col overflow-clip bg-surface">
      <header className="flex h-16 shrink-0 items-center gap-2 border-b-[2.5px] border-ink bg-surface pl-2 pr-3 sm:gap-3 sm:pl-3">
        <Button asChild variant="ghost" size="icon"><Link href="/brand" aria-label="Back to brand"><ArrowLeft /></Link></Button>
        <h1 className="sr-only">{name || "Letterhead"}</h1><input aria-label="Letterhead name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="h-9 min-w-0 flex-1 truncate rounded-lg border border-transparent px-2 text-[17px] font-bold outline-none hover:border-line focus:border-ink lg:max-w-md" />
        <ThemeButton className="ml-auto" /><Button variant="lead" busy={busy === "save"} disabled={!name.trim()} onClick={save}>Save letterhead</Button>
      </header>
      <main id="main" className="whole min-h-0 flex-1 overflow-y-auto lg:flex lg:overflow-hidden">
        <div tabIndex={0} role="group" aria-label="The page" className="dots min-w-0 flex-1 bg-sunk px-3 py-6 sm:px-9 sm:py-9 lg:overflow-y-auto"><Pages data={data} /></div>
        <section aria-label="Letterhead settings" className="bigger border-ink bg-surface lg:w-[23.5rem] lg:overflow-y-auto lg:border-l-[2.5px]">
          <LayoutPanel layout={layout} onChange={setLayout} college={college} people={people} context={data.context} />
          <Section title="Use">
            <Toggle label="Standard for new documents" checked={standard} onChange={setStandard} disabled={start.is_default} />
            {start.is_default ? <p className="text-[13px] text-mute">To change the standard one, open another letterhead and switch this on there.</p>
              : id && <Button size="sm" variant="danger" className="justify-self-start" busy={busy === "delete"} onClick={async () => { setBusy("delete"); const r = await deleteLetterhead({ id }); if (r.ok) { toast("Letterhead deleted"); router.replace("/brand"); } else { toast.error(r.error); setBusy(""); } }}><Trash2 />Delete letterhead</Button>}
          </Section>
        </section>
      </main>
    </div>
  );
}
