"use client";
import Link from "next/link";
import { useState } from "react";
import { Check, Ellipsis, Eraser, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { UploadDialog, type Slot } from "./upload";
import { Thumb } from "./doc/page-view";
import { Button } from "./ui/button";
import { Menu, MenuItem } from "./ui/menu";
import type { DocumentData } from "@/engine/types";
import { archiveAsset, clearBackground, makeCurrent } from "@/lib/actions/library";
import { brandUrl, small } from "@/lib/assets";
import type { Asset, College } from "@/lib/context";
import { isOffice, type Role } from "@/lib/words";

const run = async (go: Promise<{ ok: boolean; error?: string }>, said: string) => { const r = await go; if (r.ok) toast(said); else toast.error(r.error!); };
const Tile = ({ a, title, inUse, onUpload, may, wide, current }: { a?: Asset; title: string; inUse?: boolean; onUpload?: () => void; may: boolean; wide?: boolean; current?: boolean }) => (
  <li className={wide ? "col-span-full" : ""}>
    <div className={`relative grid place-items-center rounded-[14px] ${a ? "" : "bg-sunk"} ${wide ? "min-h-30 bg-white p-5" : "aspect-[5/4] p-3"}`}>
      {a ? <img src={small(brandUrl(a.path), 640)} alt={`${title} logo`} loading="lazy" className={`object-contain ${wide ? "max-h-24 w-full" : "max-h-full max-w-full"}`} /> : may && onUpload ? <Button size="sm" onClick={onUpload}><Upload />Upload</Button> : <span className="text-sm text-mute">No logo yet</span>}
      {a && may && <div className="absolute right-1.5 top-1.5"><Menu trigger={<Button size="icon-sm" variant="ghost" aria-label={`More for ${title}`}><Ellipsis /></Button>}>
        {onUpload && <MenuItem onSelect={onUpload}><Upload />Replace</MenuItem>}
        {current && !inUse && <MenuItem onSelect={() => run(makeCurrent({ id: a.id }), "Now in use")}><Check />Use this one</MenuItem>}
        {!wide && <MenuItem onSelect={() => run(clearBackground({ id: a.id }), "Background removed")}><Eraser />Remove background</MenuItem>}
        <MenuItem danger onSelect={() => run(archiveAsset({ id: a.id }), "Removed. Documents already issued still show it.")}><Trash2 />Remove</MenuItem>
      </Menu></div>}
    </div>
    <p className="mt-2 truncate text-sm font-semibold">{title}</p>{current && <p className="text-[13px] text-mute">{inUse ? "In use" : "Spare"}</p>}
  </li>
);
const Shelf = ({ title, under, children, action }: { title: string; under: string; children: React.ReactNode; action?: React.ReactNode }) => (
  <section className="mb-12"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="tape">{title}</h2><p className="mt-3 text-mute">{under}</p></div>{action}</div>{children}</section>
);

type Unit = { id: string; name: string; code: string; logo_asset_id: string | null };
export function Brand({ college: c, heads, role, mine }: { college: College; heads: { id: string; name: string; standard: boolean; data: DocumentData }[]; role: Role; mine: { department: string | null; club: string | null } }) {
  const [slot, setSlot] = useState<Slot | null>(null);
  const office = isOffice(role);
  const of = (id: string | null) => c.assets.find((a) => a.id === id);
  const grid = "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5";
  const units = (list: Unit[], kind: "department_logo" | "club_logo", own: string | null) => list.map((u) => (
    <Tile key={u.id} a={of(u.logo_asset_id)} title={u.name} may={office || own === u.id} onUpload={() => setSlot({ kind, title: `Logo for ${u.name}`, name: u.name, [kind === "club_logo" ? "club_id" : "department_id"]: u.id })} />
  ));
  const banners = c.assets.filter((a) => a.kind === "letterhead"), seals = c.assets.filter((a) => a.kind === "college_logo"), extra = c.assets.filter((a) => a.kind === "accreditation" || a.kind === "partner");
  return (
    <>
      <Shelf title="Page styles" under="How the letterhead, logos, border and footer sit on the page." action={office && <Button asChild size="sm"><Link href="/letterheads/00000000-0000-0000-0000-000000000000"><Plus />New style</Link></Button>}>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{heads.map((h) => {
          const card = <><div className="aspect-[4/3.6] overflow-hidden rounded-[18px] border-[2.5px] border-ink bg-(--tint,var(--sand)) px-[13%] pt-[9%] shadow-press"><Thumb data={h.data} className="outline-2 outline-ink" /></div><p className="mt-3.5 font-bold">{h.name}</p>{h.standard && <p className="text-[13px] text-mute">Standard</p>}</>;
          return <li key={h.id}>{office ? <Link href={`/letterheads/${h.id}`} className="group block">{card}</Link> : card}</li>;
        })}</ul>
      </Shelf>
      <Shelf title="College" under="The banner across the top of official letters, and the college's own logo." action={office && <div className="flex gap-2"><Button size="sm" onClick={() => setSlot({ kind: "letterhead", title: "Official letterhead", name: `${c.institution.short_name || "College"} letterhead`, hint: "The whole banner, as wide as you have it. 2,000 pixels or more prints sharply." })}><Upload />Letterhead</Button><Button size="sm" onClick={() => setSlot({ kind: "college_logo", title: "College logo", name: c.institution.name || "College logo" })}><Upload />Logo</Button></div>}>
        {banners.length + seals.length ? <ul className={grid}>{banners.map((a) => <Tile key={a.id} a={a} title={a.name} wide may={office} current inUse={a.id === c.institution.letterhead_asset_id} />)}{seals.map((a) => <Tile key={a.id} a={a} title={a.name} may={office} current inUse={a.id === c.institution.logo_asset_id} />)}</ul> : <p className="panel p-6 text-mute">{office ? "Upload the official letterhead, and every template picks it up." : "The office hasn't added these yet."}</p>}
      </Shelf>
      {c.departments.length > 0 && <Shelf title="Departments" under="Placed on a letter when its writer or subject belongs to the department."><ul className={grid}>{units(c.departments, "department_logo", role === "hod" ? mine.department : null)}</ul></Shelf>}
      {c.clubs.length > 0 && <Shelf title="Clubs" under="Placed beside the department's logo on club letters."><ul className={grid}>{units(c.clubs, "club_logo", role === "club_head" ? mine.club : null)}</ul></Shelf>}
      <Shelf title="Accreditation and sponsors" under="Add these to a letter under Layout, whenever it needs them." action={office && <div className="flex gap-2"><Button size="sm" onClick={() => setSlot({ kind: "accreditation", title: "Accreditation logo", name: "" })}><Upload />Accreditation</Button><Button size="sm" onClick={() => setSlot({ kind: "partner", title: "Sponsor or partner logo", name: "" })}><Upload />Sponsor</Button></div>}>
        {extra.length ? <ul className={grid}>{extra.map((a) => <Tile key={a.id} a={a} title={a.name} may={office} />)}</ul> : <p className="panel p-6 text-mute">None yet.</p>}
      </Shelf>
      <UploadDialog slot={slot} onClose={() => setSlot(null)} />
    </>
  );
}
