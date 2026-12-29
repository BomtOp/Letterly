"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowUp, Check, Copy, KeyRound, PenLine, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Avatar, Segmented, Toggle } from "./ui/bits";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input } from "./ui/field";
import { Select } from "./ui/select";
import { addPersonAccount, deleteChain, deleteUnit, handOver, renewPassword, saveChain, saveClub, saveCollege, saveDepartment, setAccess } from "@/lib/actions/library";
import { setOpenSignup } from "@/lib/actions/account";
import type { College, Profile } from "@/lib/context";
import { ROLES, type Role } from "@/lib/words";

type Step = { name: string; role: Role | null; scope: "department" | "club" | "college"; profile_id: string | null };
export type Chain = { id: string; name: string; is_default: boolean; steps: Step[] };
type Tab = "college" | "departments" | "routes" | "people";
const roleOptions = Object.entries(ROLES).filter(([r]) => r !== "member").map(([value, label]) => ({ value, label }));

export function SettingsView({ tab, college, chains, accounts, me }: { tab: Tab; college: College; chains: Chain[]; accounts: Profile[]; me: Profile }) {
  const router = useRouter();
  const admin = me.role === "super_admin";
  return (
    <>
      <Segmented label="Settings" value={tab} onChange={(t) => router.replace(`/settings?tab=${t}`, { scroll: false })} className="mb-7 w-full max-w-xl overflow-x-auto"
        options={[{ value: "college", label: "College" }, { value: "departments", label: "Units", name: "Departments and clubs" }, { value: "routes", label: "Approval" }, ...(admin ? [{ value: "people" as const, label: "People" }] : [])]} />
      {tab === "college" && <CollegeForm i={college.institution} locked={!admin} />}
      {tab === "departments" && <Units college={college} />}
      {tab === "routes" && <Routes chains={chains} accounts={accounts} />}
      {tab === "people" && admin && <People accounts={accounts} college={college} me={me} />}
    </>
  );
}

function CollegeForm({ i, locked }: { i: College["institution"]; locked: boolean }) {
  const [v, setV] = useState({ name: i.name, short_name: i.short_name, address: i.address, city: i.city, phone: i.phone, email: i.email, website: i.website, ref_format: i.ref_format });
  const [busy, setBusy] = useState(false);
  const input = (k: keyof typeof v, label: string, more: { hint?: string; optional?: boolean; type?: string; placeholder?: string } = {}) => (
    <Field label={label} hint={more.hint} optional={more.optional}>{(p) => <Input {...p} type={more.type} placeholder={more.placeholder} disabled={locked} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />}</Field>
  );
  const sample = v.ref_format.replace("{COLLEGE}", v.short_name).replace("{UNIT}", "CSE").replace("{YEAR}", "2026").replace("{SEQ}", "0001").replace(/^[/\- ]+|[/\- ]+$/g, "");
  return (
    <form className="panel grid max-w-2xl gap-4 p-6" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const r = await saveCollege(v); setBusy(false); if (r.ok) toast("College details saved"); else toast.error(r.error); }}>
      {input("name", "College name")}
      <div className="grid gap-4 sm:grid-cols-2">{input("address", "Address", { placeholder: "Street or area" })}{input("city", "City and PIN code")}{input("short_name", "Short name", { hint: "Used in reference numbers." })}{input("phone", "Phone", { optional: true })}{input("email", "Email", { optional: true, type: "email" })}{input("website", "Website", { optional: true })}</div>
      {input("ref_format", "Reference numbers", { hint: `The next one looks like ${sample || "0001"}. You can use {COLLEGE}, {UNIT}, {YEAR} and {SEQ}.` })}
      {locked ? <p className="text-sm text-mute">Only a Super Admin can change these.</p> : <Button type="submit" variant="solid" busy={busy} className="justify-self-start">Save</Button>}
    </form>
  );
}

type Unit = { id?: string; name: string; code: string; department_id?: string | null };
function Units({ college }: { college: College }) {
  const [edit, setEdit] = useState<(Unit & { kind: "departments" | "clubs" }) | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    const r = edit.kind === "clubs" ? await saveClub({ id: edit.id, name: edit.name, code: edit.code, department_id: edit.department_id ?? null }) : await saveDepartment({ id: edit.id, name: edit.name, code: edit.code });
    setBusy(false);
    if (r.ok) { toast("Saved"); setEdit(null); } else toast.error(r.error);
  };
  const list = (kind: "departments" | "clubs", title: string, rows: Unit[]) => (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5"><h2 className="text-[25px]">{title}</h2><Button size="sm" onClick={() => setEdit({ kind, name: "", code: "" })}><Plus />Add</Button></div>
      {rows.length ? <ul className="divide-y divide-line">{rows.map((u) => <li key={u.id} className="flex items-center gap-3 py-2 pl-5 pr-3"><span className="min-w-0 flex-1 truncate font-semibold">{u.name}</span><span className="text-sm text-mute">{u.code}</span><Button size="icon-sm" variant="ghost" aria-label={`Edit ${u.name}`} onClick={() => setEdit({ kind, id: u.id, name: u.name, code: u.code, department_id: u.department_id })}><PenLine /></Button></li>)}</ul> : <p className="px-5 py-6 text-mute">None yet.</p>}
    </section>
  );
  const one = edit?.kind === "clubs" ? "club" : "department";
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      {list("departments", "Departments", college.departments)}{list("clubs", "Clubs", college.clubs)}
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? `Edit ${one}` : `Add a ${one}`}>
        {edit && <form onSubmit={save} className="grid gap-4 pb-2">
          <Field label="Name" hint="As it should be printed.">{(p) => <Input {...p} autoFocus required maxLength={160} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />}</Field>
          <Field label="Short code" hint="Used in reference numbers, such as CSE.">{(p) => <Input {...p} required maxLength={12} value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} />}</Field>
          {edit.kind === "clubs" && <Field label="Department" optional>{(p) => <Select {...p} none="None" value={edit.department_id ?? ""} onChange={(v) => setEdit({ ...edit, department_id: v || null })} options={college.departments.map((d) => ({ value: d.id, label: d.name }))} />}</Field>}
          <div className="flex justify-between">{edit.id ? <Button variant="danger" onClick={async () => { const r = await deleteUnit({ id: edit.id!, kind: edit.kind }); if (r.ok) { toast(`${edit.name} removed`); setEdit(null); } else toast.error(r.error); }}><Trash2 />Remove</Button> : <span />}<Button type="submit" variant="solid" busy={busy}>Save</Button></div>
        </form>}
      </Dialog>
    </div>
  );
}

function Routes({ chains, accounts }: { chains: Chain[]; accounts: Profile[] }) {
  const [edit, setEdit] = useState<(Omit<Chain, "id"> & { id?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const who = (s: Step) => s.profile_id ? accounts.find((a) => a.id === s.profile_id)?.full_name ?? "Someone who left" : s.role ? `${ROLES[s.role]}${s.scope === "department" ? " of the department" : s.scope === "club" ? " of the club" : ""}` : "Nobody";
  // Someone without an account can't approve, so say which steps would stop a document.
  const empty = (s: Step) => s.profile_id ? !accounts.some((a) => a.id === s.profile_id && a.active) : !accounts.some((a) => a.active && a.role === s.role);
  const step = (i: number, p: Partial<Step>) => setEdit((e) => e && { ...e, steps: e.steps.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  return (
    <>
      <p className="mb-5 max-w-[64ch] text-mute">A route is who reviews a document, in order. When nobody on letterly holds one of its steps, writers get a PDF to print and have signed instead.</p>
      <ul className="grid gap-3">{chains.map((c) => (
        <li key={c.id} className="panel flex flex-wrap items-center gap-x-6 gap-y-3 p-5">
          <div className="min-w-0 flex-1"><b>{c.name}</b>{c.is_default && <span className="text-sm text-mute">, standard</span>}
            <ol className="mt-2 flex flex-wrap items-center gap-2 text-sm">{c.steps.length ? c.steps.map((s, i) => <li key={i} className="flex items-center gap-2">{i > 0 && <span aria-hidden className="h-px w-4 bg-line-strong" />}<span className={empty(s) ? "rounded-full border border-dashed border-mute px-3 py-1 text-mute" : "rounded-full bg-sunk px-3 py-1 font-semibold"}>{who(s)}{empty(s) && " (nobody yet)"}</span></li>) : <li className="text-mute">Approved straight away, with no review.</li>}</ol></div>
          <Button size="sm" onClick={() => setEdit(c)}><PenLine />Edit</Button>
        </li>
      ))}</ul>
      <Button className="mt-4" onClick={() => setEdit({ name: "", is_default: false, steps: [{ name: "HOD review", role: "hod", scope: "department", profile_id: null }] })}><Plus />Add a route</Button>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? "Edit route" : "Add a route"}
        footer={edit && <>{edit.id && !edit.is_default && <Button variant="danger" className="mr-auto" onClick={async () => { const r = await deleteChain({ id: edit.id! }); if (r.ok) { toast("Route removed"); setEdit(null); } else toast.error(r.error); }}><Trash2 />Remove</Button>}
          <Button variant="solid" busy={busy} onClick={async () => { setBusy(true); const r = await saveChain(edit); setBusy(false); if (r.ok) { toast("Route saved"); setEdit(null); } else toast.error(r.error); }}>Save</Button></>}>
        {edit && <div className="grid gap-4">
          <Field label="Name">{(p) => <Input {...p} value={edit.name} maxLength={120} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="HOD, then Principal" />}</Field>
          <ol className="grid gap-3">{edit.steps.map((s, i) => (
            <li key={i} className="grid gap-3 rounded-[16px] border-2 border-ink p-3.5">
              <div className="flex items-center gap-1.5"><span className="tnum grid size-7 shrink-0 place-items-center rounded-full bg-sunk text-sm font-bold">{i + 1}</span><Input aria-label={`Name of step ${i + 1}`} value={s.name} maxLength={80} onChange={(e) => step(i, { name: e.target.value })} />
                <Button size="icon-sm" variant="ghost" disabled={!i} aria-label="Move up" onClick={() => setEdit({ ...edit, steps: edit.steps.map((x, k) => (k === i - 1 ? edit.steps[i] : k === i ? edit.steps[i - 1] : x)) })}><ArrowUp /></Button><Button size="icon-sm" variant="ghost" aria-label="Remove step" onClick={() => setEdit({ ...edit, steps: edit.steps.filter((_, k) => k !== i) })}><X /></Button></div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Select aria-label="Who reviews" value={s.profile_id ? `p:${s.profile_id}` : `r:${s.role}`} onChange={(v) => step(i, v.startsWith("p:") ? { profile_id: v.slice(2), role: null, scope: "college" } : { role: v.slice(2) as Role, profile_id: null })} options={[...roleOptions.map((r) => ({ value: `r:${r.value}`, label: `Any ${r.label}` })), ...accounts.filter((a) => a.active).map((a) => ({ value: `p:${a.id}`, label: a.full_name }))]} />
                {!s.profile_id && <Select aria-label="From where" value={s.scope} onChange={(v) => step(i, { scope: v as Step["scope"] })} options={[{ value: "department", label: "The document's department" }, { value: "club", label: "The document's club" }, { value: "college", label: "Anywhere in the college" }]} />}
              </div>
            </li>
          ))}</ol>
          <Button size="sm" className="justify-self-start" disabled={edit.steps.length >= 8} onClick={() => setEdit({ ...edit, steps: [...edit.steps, { name: "Principal", role: "management", scope: "college", profile_id: null }] })}><Plus />Add a step</Button>
          <Toggle label="Standard route for templates that don't name one" checked={edit.is_default} disabled={chains.some((c) => c.id === edit.id && c.is_default)} onChange={(is_default) => setEdit({ ...edit, is_default })} />
        </div>}
      </Dialog>
    </>
  );
}

/** Makes next year's head the head of a club, and gives them its events. */
function HandOver({ accounts, college, close }: { accounts: Profile[]; college: College; close: () => void }) {
  const [club, setClub] = useState(""), [from, setFrom] = useState(""), [to, setTo] = useState(""), [busy, setBusy] = useState(false);
  const named = (id: string) => { const a = accounts.find((x) => x.id === id); return a ? a.full_name || a.email : ""; }, title = college.clubs.find((c) => c.id === club)?.name ?? "the club";
  const options = (list: Profile[]) => list.map((a) => ({ value: a.id, label: a.full_name || a.email, note: `${ROLES[a.role]}, ${a.email}` }));
  const old = accounts.find((a) => a.id === from), next = accounts.find((a) => a.id === to);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    const r = await handOver({ club, from, to }).catch(() => ({ ok: false as const, error: "That didn't reach the server. Check your connection and try again." }));
    setBusy(false);
    if (!r.ok) return void toast.error(r.error);
    toast(`${named(to)} now has ${title}, and ${r.data === 1 ? "its one event" : `${r.data} events`}.`); close();
  };
  return (
    <form onSubmit={go} className="grid gap-4 pb-2">
      <Field label="Club">{(p) => <Select {...p} value={club} options={college.clubs.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => { setClub(v); setFrom(accounts.find((a) => a.role === "club_head" && a.club_id === v)?.id ?? accounts.find((a) => a.club_id === v)?.id ?? ""); setTo(""); }} />}</Field>
      <Field label="Who has it now">{(p) => <Select {...p} value={from} options={options(accounts)} onChange={setFrom} />}</Field>
      <Field label="Who takes over" hint="They need an account first. Add them, or let them sign up.">{(p) => <Select {...p} value={to} options={options(accounts.filter((a) => a.active && a.id !== from))} onChange={setTo} />}</Field>
      {club && old && next && <div className="rounded-control border-2 border-ink bg-field-say p-3 text-sm"><ul className="grid gap-1.5">
        <li><b>{named(to)}</b> gets the {title} events {named(from)} wrote down, with their attendance, certificates and designs.{["student", "member"].includes(next.role) ? " They become its Club Head." : ` They stay ${ROLES[next.role]}.`}</li>
        <li><b>{named(from)}</b> {old.role === "club_head" && old.club_id === club ? "becomes a Student" : `stays ${ROLES[old.role]}`} and keeps every letter they wrote. Unfinished letters leave the event, so {named(to)} writes new ones.</li>
      </ul></div>}
      <Button type="submit" variant="lead" className="justify-self-end" busy={busy} disabled={!club || !from || !to || from === to}>Hand over</Button>
    </form>
  );
}

type Access = { id?: string; email: string; full_name: string; role: Role; department_id: string | null; club_id: string | null; active: boolean };
function People({ accounts, college, me }: { accounts: Profile[]; college: College; me: Profile }) {
  const join = async (p: { open?: boolean; email?: boolean }, done: string) => { const r = await setOpenSignup(p); if (r.ok) toast(done); else toast.error(r.error); };
  const [edit, setEdit] = useState<Access | null>(null), [passing, setPassing] = useState(false);
  const [secret, setSecret] = useState<{ name: string; email: string; password: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const show = (s: NonNullable<typeof secret>) => { setEdit(null); setCopied(false); setSecret(s); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy("save");
    const p = { role: edit.role, department_id: edit.department_id, club_id: edit.club_id };
    if (edit.id) { const r = await setAccess({ id: edit.id, active: edit.active, ...p }); if (r.ok) { toast("Saved"); setEdit(null); } else toast.error(r.error); }
    else { const r = await addPersonAccount({ email: edit.email, full_name: edit.full_name, ...p }); if (r.ok) show({ name: edit.full_name, email: edit.email, password: r.data }); else toast.error(r.error); }
    setBusy("");
  };
  const line = (a: Profile) => [ROLES[a.role], college.clubs.find((c) => c.id === a.club_id)?.name ?? college.departments.find((c) => c.id === a.department_id)?.code].filter(Boolean).join(", ");
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4"><p className="max-w-[56ch] text-mute">{college.institution.open_signup ? "People who join appear here as members. Give someone at the college their role under Manage." : "Only people listed here can open letterly. Add someone, then pass them their starting password."}</p>
        <div className="flex flex-wrap gap-2.5">{college.clubs.length > 0 && accounts.length > 1 && <Button onClick={() => setPassing(true)}>Hand over a club</Button>}<Button variant="solid" onClick={() => setEdit({ email: "", full_name: "", role: "student", department_id: me.department_id ?? college.departments[0]?.id ?? null, club_id: null, active: true })}><Plus />Add someone</Button></div></div>
      <Dialog open={passing} onOpenChange={setPassing} title="Hand over a club" description="For when next year's head takes over.">{passing && <HandOver accounts={accounts} college={college} close={() => setPassing(false)} />}</Dialog>
      <div className="panel mb-5 grid gap-4 px-5 py-4">
        <div><Toggle label="Anyone can join" checked={college.institution.open_signup} onChange={(open) => join({ open }, open ? "Anyone can join now" : "Nobody new can join now")} />
          <p className="mt-1 max-w-[64ch] text-sm text-mute">Members can use the college header, every club logo and the shared templates. They see only their own letters, never the directory, and they can&rsquo;t send letters for approval.</p></div>
        {college.institution.open_signup && <div className="border-t border-line pt-4"><Toggle label="Also with an email and password" checked={college.institution.email_signup} onChange={(email) => join({ email }, email ? "The sign-up page now takes email and password" : "New people join with Google only")} />
          <p className="mt-1 max-w-[64ch] text-sm text-mute">Connect a mailbox in Supabase first, under Authentication, Emails, SMTP. Without one, new people never get their confirmation email.</p></div>}
      </div>
      <ul className="panel divide-y divide-line overflow-hidden">{accounts.map((a) => (
        <li key={a.id} className="flex items-center gap-3.5 px-5 py-3"><Avatar name={a.full_name || a.email} className={a.active ? "" : "opacity-45"} /><div className="min-w-0 flex-1"><b className="block truncate">{a.full_name || a.email}{a.id === me.id && <span className="font-normal text-mute"> (you)</span>}</b><span className="block truncate text-sm text-mute">{a.active ? line(a) : "Closed"}<span className="max-sm:hidden">, {a.email}</span></span></div>
          <Button size="sm" onClick={() => setEdit({ id: a.id, email: a.email, full_name: a.full_name, role: a.role, department_id: a.department_id, club_id: a.club_id, active: a.active })}>Manage</Button></li>
      ))}</ul>
      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? edit.full_name || edit.email : "Add someone"} description={edit?.id ? edit.email : undefined}>
        {edit && <form onSubmit={save} className="grid gap-4 pb-2">
          {!edit.id && <><Field label="Full name">{(p) => <Input {...p} required maxLength={120} value={edit.full_name} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })} />}</Field><Field label="Email" hint="They sign in with this. Nothing is sent to it.">{(p) => <Input {...p} type="email" required value={edit.email} onChange={(e) => setEdit({ ...edit, email: e.target.value })} />}</Field></>}
          <Field label="Role">{(p) => <Select {...p} value={edit.role} onChange={(role) => setEdit({ ...edit, role: role as Role })} options={[{ value: "member", label: "Member", note: "From outside: only their own letters" }, { value: "student", label: "Student", note: "Writes letters" }, { value: "club_head", label: "Club Head", note: "Writes for a club, and reviews its letters" }, { value: "faculty", label: "Faculty", note: "Writes letters, notices and reports" }, { value: "hod", label: "HOD", note: "Reviews and issues for a department" }, { value: "management", label: "Management", note: "Reviews and issues for the college" }, { value: "super_admin", label: "Super Admin", note: "Everything, including people and settings" }]} />}</Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Department" optional>{(p) => <Select {...p} none="None" value={edit.department_id ?? ""} onChange={(v) => setEdit({ ...edit, department_id: v || null })} options={college.departments.map((d) => ({ value: d.id, label: d.name }))} />}</Field>
            <Field label="Club" optional>{(p) => <Select {...p} none="None" value={edit.club_id ?? ""} onChange={(v) => setEdit({ ...edit, club_id: v || null })} options={college.clubs.map((d) => ({ value: d.id, label: d.name }))} />}</Field>
          </div>
          {edit.id && <Toggle label="Can sign in" checked={edit.active} onChange={(active) => setEdit({ ...edit, active })} />}
          <div className="mt-1 flex justify-between gap-3">{edit.id && edit.id !== me.id ? <Button busy={busy === "key"} onClick={async () => { setBusy("key"); const r = await renewPassword({ id: edit.id! }); setBusy(""); if (r.ok) show({ name: edit.full_name, email: edit.email, password: r.data }); else toast.error(r.error); }}><KeyRound />New password</Button> : <span />}<Button type="submit" variant="solid" busy={busy === "save"}>{edit.id ? "Save" : "Add"}</Button></div>
        </form>}
      </Dialog>
      <Dialog open={!!secret} onOpenChange={(o) => !o && setSecret(null)} title={`Give this to ${secret?.name}`} description="It's shown once. They can change it under Your details."
        footer={<Button variant="solid" onClick={async () => { await navigator.clipboard.writeText(`letterly: ${location.origin}/signin\nEmail: ${secret!.email}\nPassword: ${secret!.password}`); setCopied(true); }}>{copied ? <Check /> : <Copy />}{copied ? "Copied" : "Copy sign-in details"}</Button>}>
        <dl className="grid gap-3 rounded-[14px] bg-ground p-4"><div><dt className="text-sm text-mute">Email</dt><dd className="break-all font-semibold">{secret?.email}</dd></div><div><dt className="text-sm text-mute">Starting password</dt><dd className="tnum select-all text-xl font-bold tracking-wide">{secret?.password}</dd></div></dl>
      </Dialog>
    </>
  );
}
