"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "../ui/button";
import { Dialog } from "../ui/dialog";
import { Input } from "../ui/field";
import { Pages } from "../doc/page-view";
import { restoreVersion, saveVersion } from "@/lib/actions/documents";
import type { DocumentData } from "@/engine/types";
import { dayTime } from "@/lib/utils";

export type Version = { version: number; label: string; by: string; at: string; data: DocumentData };
export function HistoryPanel({ id, versions, before, canRestore, links }: { id: string; versions: Version[]; before?: () => Promise<boolean>; canRestore?: boolean; links?: Record<string, string> }) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [look, setLook] = useState<Version | null>(null);
  const save = async () => {
    setBusy(true);
    if (!before || (await before())) { const r = await saveVersion({ id, label }); if (r.ok) { toast(`Version ${r.data} saved`); setLabel(""); router.refresh(); } else toast.error(r.error); }
    setBusy(false);
  };
  const restore = async () => {
    setBusy(true);
    if (!before || (await before())) { const r = await restoreVersion({ id, version: look!.version }); if (r.ok) { location.reload(); return; } toast.error(r.error); }
    setBusy(false);
  };
  return (
    <>
      {canRestore && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}><Input aria-label="Name this version" value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="Name, if you like" /><Button type="submit" busy={busy && !look}>Save version</Button></form>}
      {versions.length ? <ol className="-mx-2 grid">{versions.map((v) => (
        <li key={v.version}><button onClick={() => setLook(v)} className="w-full rounded-control px-2 py-2.5 text-left hover:bg-sand-soft"><b className="block text-sm">{v.label || `Version ${v.version}`}</b><span className="text-[13px] text-mute">{dayTime(v.at)}{v.by && `, ${v.by}`}</span></button></li>
      ))}</ol> : <p className="text-sm text-mute">Changes save by themselves. Save a version when you want a point to come back to. One is also kept each time you send this for approval.</p>}
      <Dialog wide open={!!look} onOpenChange={(o) => !o && setLook(null)} title={look?.label || `Version ${look?.version}`} description={look && `${dayTime(look.at)}${look.by && `, ${look.by}`}`}
        footer={canRestore && <><Button onClick={() => setLook(null)}>Close</Button><Button variant="solid" busy={busy} onClick={restore}>Go back to this version</Button></>}>
        {look && <div className="dots -mx-6 -my-4 bg-sunk px-6 py-8"><Pages data={look.data} links={links} /></div>}
      </Dialog>
    </>
  );
}
