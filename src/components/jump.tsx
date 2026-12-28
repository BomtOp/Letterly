"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import { FileText, LoaderCircle, PenLine, Search, Sparkles, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { createDocument } from "@/lib/actions/documents";
import { lookUp } from "@/lib/actions/jump";
import { cn } from "@/lib/utils";

type Page = { href: string; label: string; icon: LucideIcon; also?: string };
type Found = Extract<Awaited<ReturnType<typeof lookUp>>, { ok: true }>["data"];
const row = "flex min-h-11 cursor-pointer items-center gap-3 rounded-[11px] px-3 py-2 font-semibold data-[selected=true]:bg-sand data-[selected=true]:text-[#1b1830] data-[disabled=true]:opacity-45 [&_svg]:size-4.5 [&_svg]:shrink-0";
const group = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[13px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:text-mute";

/** One box that finds any page, letter or template. Ctrl K or ⌘ K opens it from anywhere. */
export function Jump({ pages, ai, open, setOpen }: { pages: Page[]; ai: boolean; open: boolean; setOpen: (o: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found>({ docs: [], templates: [] });
  const [busy, setBusy] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (!open) return;
    const mine = ++last.current;
    const t = setTimeout(async () => { setBusy(true); const r = await lookUp({ q }).catch(() => null); if (mine !== last.current) return; setBusy(false); if (r?.ok) setFound(r.data); }, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [open, q]);
  const go = (href: string) => { setOpen(false); setQ(""); router.push(href); };
  const has = (s: string) => q.trim().toLowerCase().split(/\s+/).every((w) => s.toLowerCase().includes(w));
  const places = pages.filter((p) => has(`${p.label} ${p.also ?? ""}`)), starts = found.templates.filter((t) => has(t.name)).slice(0, q.trim() ? 6 : 4);
  return (
      <D.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ(""); }}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-50 bg-[#0b0a18]/55" />
          <D.Content aria-describedby={undefined} className="fixed inset-x-3 top-[max(0.75rem,8dvh)] z-50 mx-auto max-w-xl overflow-hidden rounded-sheet border-[3px] border-ink bg-surface shadow-page outline-none">
            <D.Title className="sr-only">Search letterly</D.Title>
            <Command shouldFilter={false} loop label="Search letterly">
              <div className="flex items-center gap-3 border-b-2 border-ink px-4">{busy ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : <Search aria-hidden className="size-5" />}
                <Command.Input value={q} onValueChange={setQ} maxLength={120} placeholder="Find a letter, a template or a page" className="h-14 min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-mute" />
                <D.Close className="rounded-[9px] border-2 border-ink px-2 py-0.5 text-[13px] font-bold hover:bg-sand-soft">Close</D.Close></div>
              <Command.List className="max-h-[min(60dvh,28rem)] overflow-y-auto p-2">
                {!busy && <Command.Empty className="px-3 py-8 text-center text-mute">Nothing matches that. Try fewer words.</Command.Empty>}
                {ai && q.trim().length > 7 && <Command.Item value="ai" onSelect={() => go(`/documents/new?ask=${encodeURIComponent(q.trim())}`)} className={cn(row, "mt-1")}><Sparkles aria-hidden /><span className="min-w-0 truncate">Write it with AI: {q.trim()}</span></Command.Item>}
                {places.length > 0 && <Command.Group heading="Go to" className={group}>{places.map(({ href, label, icon: Icon }) => <Command.Item key={href} value={`page ${href}`} onSelect={() => go(href)} className={row}><Icon aria-hidden />{label}</Command.Item>)}</Command.Group>}
                {found.docs.length > 0 && <Command.Group heading={q.trim() ? "Letters and reports" : "Last changed"} className={group}>{found.docs.map((d) => <Command.Item key={d.id} value={`doc ${d.id}`} onSelect={() => go(`/documents/${d.id}`)} className={row}><FileText aria-hidden /><span className="min-w-0 flex-1 truncate">{d.title}</span>{d.ref_no && <span className="tnum text-sm">{d.ref_no}</span>}</Command.Item>)}</Command.Group>}
                {starts.length > 0 && <Command.Group heading="Start a new one" className={group}>{starts.map((t) => <Command.Item key={t.id} value={`new ${t.id}`} disabled={busy} onSelect={async () => { setBusy(true); const r = await createDocument({ template_id: t.id }); setBusy(false); if (r.ok) go(`/documents/${r.data}`); else toast.error(r.error); }} className={row}><PenLine aria-hidden /><span className="min-w-0 truncate">{t.name}</span></Command.Item>)}</Command.Group>}
              </Command.List>
            </Command>
          </D.Content>
        </D.Portal>
      </D.Root>
  );
}
