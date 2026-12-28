"use client";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/field";
import { Select } from "./ui/select";
import { saveProfile, setPassword, setUp, signIn, signInWithOAuth, signUp } from "@/lib/actions/account";
import type { Result } from "@/lib/action";

const get = (f: FormData, k: string) => String(f.get(k) ?? "");
function useForm<T>(run: (f: FormData) => Promise<Result<T>>, then?: (d: T) => void) {
  const [error, setError] = useState("");
  const [busy, go] = useTransition();
  return {
    error, busy,
    onSubmit: (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      setError("");
      go(async () => { const r = await run(f); if (!r) return; if (r.ok) then?.(r.data); else setError(r.error); });
    },
  };
}
const Problem = ({ children }: { children: string }) => children ? <p role="alert" className="rounded-control bg-danger/8 px-3.5 py-2.5 text-sm font-medium text-danger">{children}</p> : null;
const Title = ({ children, under }: { children: string; under?: React.ReactNode }) => <div className="mb-7"><h1 className="text-[32px]">{children}</h1>{under && <p className="mt-2 text-mute">{under}</p>}</div>;
export function SignInForm({ next, note }: { next?: string; note?: string }) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [oauthBusy, setOauthBusy] = useState<"" | "google" | "azure">("");
  const f = useForm((d) =>
    mode === "up"
      ? signUp({ name: get(d, "name"), email: get(d, "email"), password: get(d, "password"), next })
      : signIn({ email: get(d, "email"), password: get(d, "password"), next }),
  );
  const sso = async (provider: "google" | "azure") => {
    setOauthBusy(provider);
    const r = await signInWithOAuth(provider, next);
    setOauthBusy("");
    if (r.ok) window.location.href = r.data.url;
    else toast.error(r.error);
  };
  return (
    <form onSubmit={f.onSubmit} className="grid gap-4">
      <Title under={mode === "up" ? "Create a free account to write, format, and export documents." : undefined}>
        {mode === "up" ? "Create your account" : "Welcome back"}
      </Title>
      {note && !f.error && <p className="rounded-control bg-sand-soft px-3.5 py-2.5 text-sm font-medium">{note}</p>}
      <Problem>{f.error}</Problem>
      {mode === "up" && <Field label="Full name" hint="As it should appear on your documents.">{(p) => <Input {...p} name="name" autoComplete="name" required maxLength={120} className="h-11" />}</Field>}
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required className="h-11" />}</Field>
      <Field label="Password" hint={mode === "up" ? "At least 10 characters." : undefined}>{(p) => <Input {...p} name="password" type="password" autoComplete={mode === "up" ? "new-password" : "current-password"} minLength={mode === "up" ? 10 : 1} required className="h-11" />}</Field>
      <Button type="submit" variant="lead" size="lg" className="mt-2" busy={f.busy}>{mode === "up" ? "Create account" : "Sign in"}</Button>
      <div className="my-1 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-mute"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
      <div className="grid grid-cols-2 gap-2.5">
        <Button type="button" variant="plain" busy={oauthBusy === "google"} disabled={!!oauthBusy} onClick={() => void sso("google")}>Google</Button>
        <Button type="button" variant="plain" busy={oauthBusy === "azure"} disabled={!!oauthBusy} onClick={() => void sso("azure")}>Microsoft</Button>
      </div>
      <p className="mt-2 text-center text-sm text-mute">
        {mode === "up" ? "Already have an account? " : "New to Letterly? "}
        <button type="button" onClick={() => setMode(mode === "up" ? "in" : "up")} className="font-semibold text-ink underline underline-offset-4">
          {mode === "up" ? "Sign in" : "Create an account"}
        </button>
      </p>
    </form>
  );
}
/** Shown once, to whoever sets Letterly up. */
export function SetUpForm() {
  const f = useForm((d) => setUp({ name: get(d, "name"), email: get(d, "email"), password: get(d, "password") }));
  return (
    <form onSubmit={f.onSubmit} className="grid gap-4">
      <Title under="You're the first one here, so you'll run it. Add everyone else afterwards, under Settings.">Set up letterly</Title>
      <Problem>{f.error}</Problem>
      <Field label="Full name" hint="As it should appear on your letters.">{(p) => <Input {...p} name="name" autoComplete="name" required maxLength={120} className="h-11" />}</Field>
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required className="h-11" />}</Field>
      <Field label="Password" hint="At least 10 characters.">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={10} required className="h-11" />}</Field>
      <Button type="submit" variant="lead" size="lg" className="mt-2" busy={f.busy}>Create your account</Button>
    </form>
  );
}
export function PasswordForm() {
  const f = useForm(async (d) => { const r = await setPassword({ password: get(d, "password") }); if (r.ok) toast("Password changed"); return r; });
  return (
    <form onSubmit={f.onSubmit} className="grid gap-4">
      <Problem>{f.error}</Problem>
      <Field label="New password" hint="At least 10 characters.">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={10} required />}</Field>
      <Button type="submit" variant="solid" busy={f.busy} className="justify-self-start">Change password</Button>
    </form>
  );
}

export type ProfileValues = { full_name: string; roll_no: string; designation: string; year_section: string; phone: string; department_id: string | null };
/** The details that fill in the end of every letter. */
export function ProfileForm({ start, departments, student, first }: { start: ProfileValues; departments: { id: string; name: string }[]; student: boolean; first?: boolean }) {
  const router = useRouter();
  const [dept, setDept] = useState(start.department_id ?? "");
  const f = useForm(async (d) => {
    return saveProfile({ full_name: get(d, "full_name"), roll_no: get(d, "roll_no"), designation: get(d, "designation"), year_section: get(d, "year_section"), phone: get(d, "phone"), department_id: dept || null });
  }, () => { if (first) router.push("/home"); else toast("Saved"); router.refresh(); });
  return (
    <form onSubmit={f.onSubmit} className="grid gap-4">
      {first && <Title under="Letterly signs your documents with these, so you never type them again.">A little about you</Title>}
      <Problem>{f.error}</Problem>
      <Field label="Full name">{(p) => <Input {...p} name="full_name" defaultValue={start.full_name} required maxLength={120} />}</Field>
      {departments.length > 0 && <Field label="Department / Team" optional hint={start.department_id ? "Ask an administrator if you've moved." : undefined}>{(p) => <Select {...p} value={dept} onChange={setDept} disabled={!!start.department_id} none="Personal (no department)" options={departments.map((d) => ({ value: d.id, label: d.name }))} />}</Field>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="ID / Roll number" optional>{(p) => <Input {...p} name="roll_no" defaultValue={start.roll_no} maxLength={40} />}</Field>
        <Field label="Group / Section" optional>{(p) => <Input {...p} name="year_section" defaultValue={start.year_section} placeholder="Optional" maxLength={60} />}</Field>
      </div>
      <Field label="Title / Designation" optional hint={student ? "Optional — e.g. Designer, Freelancer, Coordinator." : "As it should appear under your name."}>{(p) => <Input {...p} name="designation" defaultValue={start.designation} maxLength={120} />}</Field>
      <Field label="Phone" optional>{(p) => <Input {...p} name="phone" type="tel" defaultValue={start.phone} maxLength={30} />}</Field>
      <Button type="submit" variant={first ? "lead" : "solid"} size={first ? "lg" : "md"} busy={f.busy} className={first ? "mt-2" : "justify-self-start"}>{first ? "Start using letterly" : "Save"}</Button>
    </form>
  );
}
