"use client";
import { useMemo, useState } from "react";
import { Mail, PenLine, Phone, Plus, Search, Signature } from "lucide-react";
import { toast } from "sonner";
import { PictureBox } from "./upload";
import { Empty } from "./empty";
import { Avatar } from "./ui/bits";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input } from "./ui/field";
import { Select } from "./ui/select";
import { removePerson, savePerson, uploadAsset } from "@/lib/actions/library";
import { shrink } from "@/lib/shrink";
import type { College, Person } from "@/lib/context";
import { keysOf, PERSON_CATEGORIES, type PersonCategory } from "@/lib/words";

type Account = { id: string; full_name: string; email: string };
export function Directory({ people, photos, college, office, accounts }: { people: Person[]; photos: Record<string, string>; college: College; office: boolean; accounts: Account[] }) {
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Person | "new" | null>(null);
  const unit = (p: Person) => college.clubs.find((c) => c.id === p.club_id)?.name ?? college.departments.find((d) => d.id === p.department_id)?.name;
  const shown = useMemo(() => { const w = q.trim().toLowerCase(); return people.filter((p) => `${p.name} ${p.designation} ${unit(p) ?? ""}`.toLowerCase().includes(w)); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [people, q, college]);
  const order = keysOf(PERSON_CATEGORIES);
  const list = [...shown].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
  return (
    <>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-sm"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-mute" /><Input type="search" aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, post or department" className="pl-9" /></div>
        {office && <Button variant="solid" onClick={() => setEdit("new")}><Plus />Add a person</Button>}
      </div>
      {!people.length ? <div className="panel"><Empty who="principal" title="Nobody here yet">{office ? "Add the people your letters are addressed to. Pick one while writing, and their name and post fill themselves in." : "An administrator adds the people letters are addressed to."}</Empty></div>
        : !list.length ? <div className="panel"><Empty title="Nobody by that name">Try their post instead, such as Principal.</Empty></div>
          : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{list.map((p) => (
                <li key={p.id} className="panel relative flex gap-3.5 p-4">
                  <Avatar name={p.name} src={photos[p.photo_asset_id ?? ""]} className="size-13 text-base" />
                  <div className="min-w-0 flex-1"><b className="block break-words pr-7 leading-snug">{p.name}</b><p className="text-sm text-mute">{p.designation}</p>{unit(p) && <p className="text-sm text-mute">{unit(p)}</p>}
                    <div className="mt-1.5 grid gap-0.5 text-[13px] [&_a]:flex [&_a]:min-w-0 [&_a]:items-center [&_a]:gap-1.5 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-mute">
                      {p.email && <a href={`mailto:${p.email}`} className="hover:underline"><Mail /><span className="truncate">{p.email}</span></a>}{p.phone && <a href={`tel:${p.phone}`} className="hover:underline"><Phone />{p.phone}</a>}
                      {office && p.signature_asset_id && <span className="flex items-center gap-1.5 text-mute"><Signature />Signature on file</span>}
                    </div></div>
                  {office && <Button size="icon-sm" variant="ghost" className="absolute right-2 top-2" aria-label={`Edit ${p.name}`} onClick={() => setEdit(p)}><PenLine /></Button>}
                </li>
              ))}</ul>
          )}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit === "new" ? "Add a person" : "Edit person"}>
        {edit && <PersonForm key={edit === "new" ? "new" : edit.id} person={edit === "new" ? null : edit} college={college} accounts={accounts} onDone={() => setEdit(null)} />}
      </Dialog>
    </>
  );
}

function PersonForm({ person: p, college, accounts, onDone }: { person: Person | null; college: College; accounts: Account[]; onDone: () => void }) {
  const [v, setV] = useState({ name: p?.name ?? "", designation: p?.designation ?? "", category: p?.category ?? ("" as PersonCategory | ""), department_id: p?.department_id ?? "", club_id: p?.club_id ?? "", email: p?.email ?? "", phone: p?.phone ?? "", profile_id: p?.profile_id ?? "" });
  const [photo, setPhoto] = useState<File | null>(null), [sign, setSign] = useState<File | null>(null);
  const [keep, setKeep] = useState({ photo: p?.photo_asset_id ?? null, sign: p?.signature_asset_id ?? null });
  const [busy, setBusy] = useState("");
  const [sure, setSure] = useState(false);
  const set = (x: Partial<typeof v>) => setV({ ...v, ...x });
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v.category) return void toast.error("Choose which group they belong to.");
    setBusy("save");
    const send = async (kind: "photo" | "signature", file: File) => { const f = new FormData(); f.set("kind", kind); f.set("name", v.name || "Person"); f.set("file", await shrink(file)); f.set("use", "false"); return uploadAsset(f).catch(() => ({ ok: false as const, error: "The picture didn't upload. Try again." })); };
    const ids = { ...keep };
    for (const [k, kind, file] of [["photo", "photo", photo], ["sign", "signature", sign]] as const) {
      if (!file) continue;
      const r = await send(kind, file);
      if (!r.ok) { toast.error(r.error); setBusy(""); return; }
      ids[k] = r.data.id;
    }
    const r = await savePerson({ id: p?.id, ...v, category: v.category, department_id: v.department_id || null, club_id: v.club_id || null, profile_id: v.profile_id || null, photo_asset_id: ids.photo, signature_asset_id: ids.sign });
    setBusy("");
    if (r.ok) { toast(p ? "Saved" : `${v.name} added`); onDone(); } else toast.error(r.error);
  };
  return (
    <form onSubmit={save} className="grid gap-4 pb-2">
      <Field label="Name" hint="With their title, exactly as it should be printed.">{(a) => <Input {...a} value={v.name} required maxLength={120} onChange={(e) => set({ name: e.target.value })} />}</Field>
      <Field label="Designation">{(a) => <Input {...a} value={v.designation} required maxLength={160} onChange={(e) => set({ designation: e.target.value })} placeholder="Head of the Department" />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Group">{(a) => <Select {...a} value={v.category} onChange={(c) => set({ category: c as PersonCategory })} options={Object.entries(PERSON_CATEGORIES).map(([value, label]) => ({ value, label }))} />}</Field>
        <Field label="Department" optional>{(a) => <Select {...a} value={v.department_id} none="None" onChange={(department_id) => set({ department_id })} options={college.departments.map((d) => ({ value: d.id, label: d.name }))} />}</Field>
        <Field label="Email" optional>{(a) => <Input {...a} type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} />}</Field>
        <Field label="Phone" optional>{(a) => <Input {...a} type="tel" maxLength={30} value={v.phone} onChange={(e) => set({ phone: e.target.value })} />}</Field>
        <Field label="Club" optional>{(a) => <Select {...a} value={v.club_id} none="None" onChange={(club_id) => set({ club_id })} options={college.clubs.map((d) => ({ value: d.id, label: d.name }))} />}</Field>
        <Field label="Latterly account" optional hint="Lets their approval sign documents.">{(a) => <Select {...a} value={v.profile_id} none="No account" onChange={(profile_id) => set({ profile_id })} options={accounts.map((d) => ({ value: d.id, label: d.full_name, note: d.email }))} />}</Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Photograph" optional action={keep.photo && !photo ? <button type="button" className="text-[13px] font-semibold text-mute hover:text-ink" onClick={() => setKeep({ ...keep, photo: null })}>Remove</button> : undefined}>{() => <PictureBox file={photo} onFile={setPhoto} hint={keep.photo ? "One is on file. A new one replaces it." : "Cropped square."} />}</Field>
        <Field label="Signature" optional action={keep.sign && !sign ? <button type="button" className="text-[13px] font-semibold text-mute hover:text-ink" onClick={() => setKeep({ ...keep, sign: null })}>Remove</button> : undefined}>{() => <PictureBox file={sign} onFile={setSign} hint={keep.sign ? "One is on file. A new one replaces it." : "On white or clear. Only printed when they approve."} />}</Field>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        {p ? <Button variant="danger" busy={busy === "remove"} onClick={async () => { if (!sure) return setSure(true); setBusy("remove"); const r = await removePerson({ id: p.id }); setBusy(""); if (r.ok) { toast(`${p.name} removed`); onDone(); } else toast.error(r.error); }}>{sure ? "Remove for good?" : "Remove"}</Button> : <span />}
        <Button type="submit" variant="solid" busy={busy === "save"}>{p ? "Save" : "Add"}</Button>
      </div>
    </form>
  );
}
