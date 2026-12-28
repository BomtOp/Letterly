"use client";
import { ArrowUp, Plus, Undo2, X } from "lucide-react";
import { Segmented, Toggle } from "../ui/bits";
import { Button } from "../ui/button";
import { Field, Input } from "../ui/field";
import { Select } from "../ui/select";
import { Menu, MenuItem, MenuLine } from "../ui/menu";
import { addMark, FONTS, unpinMarks } from "@/engine/layout";
import type { Context, FontKey, Layout, LogoMark } from "@/engine/types";
import { brandUrl, small } from "@/lib/assets";
import type { College, Person } from "@/lib/context";
import { ROLES } from "@/lib/words";

export const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="grid grid-cols-[minmax(0,1fr)] gap-3.5 border-b border-line px-5 py-5 last:border-0"><h3 className="text-[15px]">{title}</h3>{children}</section>
);
function Num({ label, value, onChange, min, max, step = 0.5, unit = "mm" }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number; unit?: string }) {
  return (
    <label className="grid gap-1 text-[13px] text-mute">{label}
      <span className="relative"><Input type="number" className="tnum h-9 pr-9 text-sm" value={value} min={min} max={max} step={step} onChange={(e) => { const n = e.target.valueAsNumber; if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }} /><span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs">{unit}</span></span>
    </label>
  );
}

export function LayoutPanel({ layout, onChange, college, people, letterheadId, onLetterhead, context, canDrag, canSign }: {
  layout: Layout; onChange: (l: Layout) => void; college: College; people: Person[]; letterheadId?: string | null; onLetterhead?: (id: string) => void; context: Context; canDrag?: boolean; canSign?: boolean;
}) {
  const set = (p: Partial<Layout>) => onChange({ ...layout, ...p });
  const marks = layout.marks;
  const asset = (id?: string) => college.assets.find((a) => a.id === id);
  const named = (what: string, who?: string) => (who ? `${what}, ${who}` : what);
  const moved = marks.some((m) => m.at);
  const label = (m: LogoMark) => m.slot === "club" ? named("Club logo", context.club?.name) : m.slot === "club2" ? named("Second club's logo", context.club2?.name) : m.slot === "department" ? named("Department logo", context.department?.name) : m.slot === "college" ? "College logo" : asset(m.asset_id)?.name ?? "Removed logo";
  const extra = college.assets.filter((a) => a.kind !== "letterhead" && !marks.some((m) => m.asset_id === a.id));
  const heads = college.assets.filter((a) => a.kind === "letterhead");
  const signers = layout.signatures;
  const signer = (s: Layout["signatures"][number]) => s.person_id === "sender" ? "The writer" : s.role ? `${s.label || ROLES[s.role as keyof typeof ROLES]} (whoever approves as ${ROLES[s.role as keyof typeof ROLES] ?? s.role})` : people.find((p) => p.id === s.person_id)?.name ?? "Someone no longer listed";
  const swap = <T,>(list: T[], i: number) => { const n = [...list]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; };
  const item = "flex min-h-11 items-center gap-2.5 rounded-control border-2 border-ink py-1.5 pl-3 pr-1.5 text-sm font-semibold";
  const tiny = "grid size-7.5 shrink-0 place-items-center rounded-lg text-mute hover:bg-sand-soft hover:text-ink [&_svg]:size-4";
  return (
    <>
      <Section title="Letterhead">
        {onLetterhead && college.letterheads.length > 1 && <Field label="Style">{(p) => <Select {...p} value={letterheadId ?? ""} onChange={onLetterhead} options={college.letterheads.map((l) => ({ value: l.id, label: l.name }))} />}</Field>}
        <Segmented label="Top of the page" value={layout.header.mode} onChange={(mode) => set({ header: { ...layout.header, mode } })} options={[{ value: "banner", label: "Banner" }, { value: "composed", label: "Logo and name" }, { value: "none", label: "None" }]} />
        {layout.header.mode === "banner" && heads.length > 1 && <Field label="Banner">{(p) => <Select {...p} value={layout.letterhead_asset_id ?? ""} none="The college's standard one" onChange={(v) => set({ letterhead_asset_id: v || undefined })} options={heads.map((a) => ({ value: a.id, label: a.name }))} />}</Field>}
        {layout.header.mode !== "none" && <>
          <div className="grid grid-cols-3 gap-2.5">
            <Num label="From top" value={layout.header.top} min={0} max={60} onChange={(top) => set({ header: { ...layout.header, top } })} /><Num label="From left" value={layout.header.left} min={0} max={100} onChange={(left) => set({ header: { ...layout.header, left } })} /><Num label="Width" value={layout.header.width} min={30} max={297} onChange={(width) => set({ header: { ...layout.header, width } })} />
          </div>
          <Toggle label="First page only" checked={layout.header.firstPageOnly} onChange={(firstPageOnly) => set({ header: { ...layout.header, firstPageOnly } })} />
        </>}
      </Section>
      <Section title="Logos">
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{marks.map((m, i) => (
          <li key={m.asset_id ?? m.slot} className={item}>
            {m.asset_id && asset(m.asset_id) && <img src={small(brandUrl(asset(m.asset_id)!.path), 640)} alt="" className="max-h-7 max-w-12 object-contain" />}
            <span className="min-w-0 flex-1 truncate">{label(m)}</span>
            {i > 0 && !moved && <button className={tiny} aria-label={`Move ${label(m)} forward`} onClick={() => set({ marks: swap(marks, i) })}><ArrowUp className="-rotate-90" /></button>}
            <button className={tiny} aria-label={`Remove ${label(m)}`} onClick={() => set({ marks: marks.filter((_, k) => k !== i) })}><X /></button>
          </li>
        ))}</ul>
        <div className="flex items-center justify-between gap-2">
          <Menu align="start" trigger={<Button size="sm" disabled={marks.length >= 6}><Plus />Add a logo</Button>}>
            <div className="max-h-72 overflow-y-auto">
              {(["club", "club2", "department", "college"] as const).filter((s) => !marks.some((m) => m.slot === s) && (s !== "club2" || context.club2)).map((s) => <MenuItem key={s} onSelect={() => set({ marks: addMark(layout, context, { slot: s }) })}>{label({ slot: s })}</MenuItem>)}
              {extra.length > 0 && <MenuLine />}
              {extra.map((a) => <MenuItem key={a.id} onSelect={() => set({ marks: addMark(layout, context, { slot: "asset", asset_id: a.id }) })}><img src={small(brandUrl(a.path), 640)} alt="" className="size-6 object-contain" />{a.name}</MenuItem>)}
            </div>
          </Menu>
          {moved ? <Button size="sm" variant="ghost" onClick={() => set({ marks: unpinMarks(marks) })}><Undo2 />Back in a row</Button> : <Segmented label="Side" value={layout.marksBox.side} onChange={(side) => set({ marksBox: { ...layout.marksBox, side } })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />}
        </div>
        {canDrag && marks.length > 0 && <p className="text-[13px] leading-snug text-mute">Drag a logo on the page to move it, or drag its corner to resize it. Text moves aside for logos near the top.</p>}
        {marks.length > 0 && !moved && <div className="grid grid-cols-3 gap-2.5">
          <Num label="Size" value={layout.marksBox.height} min={8} max={60} onChange={(height) => set({ marksBox: { ...layout.marksBox, height } })} /><Num label="From top" value={layout.marksBox.top} min={5} max={120} onChange={(top) => set({ marksBox: { ...layout.marksBox, top } })} /><Num label="From edge" value={layout.marksBox.edge} min={5} max={80} onChange={(edge) => set({ marksBox: { ...layout.marksBox, edge } })} />
        </div>}
      </Section>
      <Section title="Signatures">
        {canSign && <Toggle label="My signature above my name" checked={layout.sign} onChange={(sign) => set({ sign })} />}
        {signers.length > 0 && <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{signers.map((s, i) => (
          <li key={i} className={item}><span className="min-w-0 flex-1 truncate" title={signer(s)}>{signer(s)}</span>
            {i > 0 && <button className={tiny} aria-label="Move forward" onClick={() => set({ signatures: swap(signers, i) })}><ArrowUp /></button>}<button className={tiny} aria-label={`Remove ${signer(s)}`} onClick={() => set({ signatures: signers.filter((_, k) => k !== i) })}><X /></button></li>
        ))}</ul>}
        <Menu align="start" trigger={<Button size="sm" className="justify-self-start" disabled={signers.length >= 6}><Plus />Add who signs</Button>}>
          <div className="max-h-72 overflow-y-auto">
            {!signers.some((s) => s.person_id === "sender") && <MenuItem onSelect={() => set({ signatures: [...signers, { person_id: "sender" }] })}>The writer</MenuItem>}
            {([["club_head", "Club Head"], ["hod", "Head of Department"], ["management", "Principal"]] as const).filter(([r]) => !signers.some((s) => s.role === r)).map(([role, l]) => <MenuItem key={role} onSelect={() => set({ signatures: [...signers, { role, label: l }] })}>{l}, when they approve</MenuItem>)}
            {people.length > 0 && <MenuLine />}
            {people.filter((p) => !signers.some((s) => s.person_id === p.id)).map((p) => <MenuItem key={p.id} onSelect={() => set({ signatures: [...signers, { person_id: p.id }] })}><span><b className="block text-sm font-semibold">{p.name}</b><span className="text-[13px] text-mute">{p.designation}</span></span></MenuItem>)}
          </div>
        </Menu>
        <p className="text-[13px] leading-snug text-mute">Anyone else&rsquo;s signature is added only when they approve the document. The space goes at the end of the page. Drag it to move it.</p>
      </Section>
      <Section title="Text">
        <div className="grid grid-cols-[1fr_5.5rem_5.5rem] items-end gap-2.5">
          <label className="grid gap-1 text-[13px] text-mute">Typeface<Select aria-label="Typeface" className="h-9 text-sm" value={layout.font} onChange={(font) => set({ font: font as FontKey })} options={Object.entries(FONTS).map(([value, f]) => ({ value, label: f.label }))} /></label>
          <Num label="Size" unit="pt" value={layout.size} min={8} max={24} onChange={(size) => set({ size })} /><Num label="Spacing" unit="×" step={0.05} value={layout.leading} min={1} max={2.5} onChange={(leading) => set({ leading })} />
        </div>
      </Section>
      <Section title="Page">
        <Segmented label="Direction" value={layout.orientation} onChange={(orientation) => set({ orientation })} options={[{ value: "portrait", label: "Upright" }, { value: "landscape", label: "Sideways" }]} />
        <div className="grid grid-cols-4 gap-2">{(["top", "right", "bottom", "left"] as const).map((k) => <Num key={k} label={{ top: "Top", right: "Right", bottom: "Bottom", left: "Left" }[k]} value={layout.margins[k]} min={5} max={100} onChange={(n) => set({ margins: { ...layout.margins, [k]: n } })} />)}</div>
        <Toggle label="Border round the page" checked={layout.frame.show} onChange={(show) => set({ frame: { ...layout.frame, show } })} />
        <Toggle label="DRAFT across the PDF until it's approved" checked={layout.watermark} onChange={(watermark) => set({ watermark })} />
        <Toggle label="Footer" checked={layout.footer.show} onChange={(show) => set({ footer: { ...layout.footer, show } })} />
        {layout.footer.show && <>
          <Input aria-label="Footer text" value={layout.footer.text} maxLength={200} placeholder={college.institution.name || "Footer text"} onChange={(e) => set({ footer: { ...layout.footer, text: e.target.value } })} />
          <Segmented label="Footer position" value={layout.footer.align} onChange={(align) => set({ footer: { ...layout.footer, align } })} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} />
          <Toggle label="Page numbers" checked={layout.footer.pageNumbers} onChange={(pageNumbers) => set({ footer: { ...layout.footer, pageNumbers } })} />
        </>}
      </Section>
    </>
  );
}
