"use client";
import { toast } from "sonner";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { sendSignature, SignaturePicker } from "./signature";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/field";
import { Select } from "./ui/select";
import { continueWithGoogle, forgotPassword, saveProfile, setPassword, setUp, signIn, signUp } from "@/lib/actions/account";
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
const Title = ({ children, under }: { children: string; under?: React.ReactNode }) => <div className="mb-7"><h1 className="text-[44px]">{children}</h1>{under && <p className="mt-2 text-mute">{under}</p>}</div>;
const GoogleMark = () => <svg viewBox="0 0 18 18" aria-hidden className="size-5"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62z" /><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" /><path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" /><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" /></svg>;
type Doors = { google: boolean; open: boolean; email: boolean; mail: boolean };
const Note = ({ children }: { children: React.ReactNode }) => <p className="rounded-control bg-sand-soft px-3.5 py-2.5 text-sm font-medium">{children}</p>;
const Swap = ({ ask, href, children }: { ask: string; href: string; children: string }) => <p className="mt-6 text-center text-mute">{ask} <Link href={href} className="font-bold text-ink underline decoration-ready decoration-2 underline-offset-4">{children}</Link></p>;
const Or = ({ children }: { children: string }) => <p className="my-5 flex items-center gap-3 text-sm font-semibold text-mute before:h-0.5 before:flex-1 before:bg-line after:h-0.5 after:flex-1 after:bg-line">{children}</p>;
function GoogleButton({ next, onError }: { next?: string; onError: (e: string) => void }) {
  const [busy, go] = useTransition();
  return <Button size="lg" className="w-full" busy={busy} onClick={() => { onError(""); go(async () => { const r = await continueWithGoogle({ next }); if (r && !r.ok) onError(r.error); }); }}>{!busy && <GoogleMark />}Continue with Google</Button>;
}
export function SignInForm({ next, note, doors }: { next?: string; note?: string; doors: Doors }) {
  const [wrong, setWrong] = useState("");
  const f = useForm((d) => { setWrong(""); return signIn({ email: get(d, "email"), password: get(d, "password"), next }); });
  const error = wrong || f.error;
  return (
    <>
      <Title>Welcome back</Title>
      <div className="mb-4 grid gap-4 empty:hidden">{note && !error && <Note>{note}</Note>}<Problem>{error}</Problem></div>
      {doors.google && <><GoogleButton next={next} onError={setWrong} /><Or>or with a password</Or></>}
      <form onSubmit={f.onSubmit} className="grid gap-4">
        <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required className="h-11" />}</Field>
        <Field label="Password">{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required className="h-11" />}</Field>
        <Button type="submit" variant="lead" size="lg" className="mt-2" busy={f.busy}>Sign in</Button>
      </form>
      {doors.open && <Swap ask="New here?" href="/signup">Create an account</Swap>}
      <p className={doors.open ? "mt-2 text-center text-sm text-mute" : "mt-6 text-center text-mute"}>{doors.mail ? <Link href="/forgot" className="font-bold text-ink underline decoration-ready decoration-2 underline-offset-4">Forgot your password?</Link> : doors.open ? "Forgot your password? Ask whoever runs letterly for you." : "Forgot it, or new here? Ask whoever runs letterly for you."}</p>
    </>
  );
}
export function SignUpForm({ doors }: { doors: Doors }) {
  const [wrong, setWrong] = useState(""), [sent, setSent] = useState("");
  const f = useForm((d) => { setWrong(""); return signUp({ name: get(d, "name"), email: get(d, "email"), password: get(d, "password") }); }, (d) => setSent(d.email));
  if (!doors.open) return <><Title under="Ask whoever runs letterly for you to add you.">New accounts are closed</Title><Swap ask="Already have one?" href="/signin">Sign in</Swap></>;
  if (sent) return (
    <div role="status">
      <Title under={<>We sent a link to <b className="break-words text-ink">{sent}</b>. Open it and you&rsquo;re in.</>}>Check your email</Title>
      <Note>Nothing after a few minutes? Look in spam. If you already have an account with that email, sign in instead.</Note>
      <p className="mt-6 text-center text-mute">Wrong address? <button type="button" onClick={() => setSent("")} className="font-bold text-ink underline decoration-ready decoration-2 underline-offset-4">Start again</button></p>
    </div>
  );
  return (
    <>
      <Title under="Write on the college letterhead with any club's logo. Other people can't open your letters. Whoever runs letterly can.">Make your account</Title>
      <div className="mb-4 empty:hidden"><Problem>{wrong || f.error}</Problem></div>
      {doors.google && <GoogleButton onError={setWrong} />}
      {doors.google && doors.email && <Or>or with your email</Or>}
      {doors.email && <form onSubmit={f.onSubmit} className="grid gap-4">
        <Field label="Full name" hint="As it should appear on your letters.">{(p) => <Input {...p} name="name" autoComplete="name" required maxLength={120} className="h-11" />}</Field>
        <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required className="h-11" />}</Field>
        <Field label="Password" hint="At least 10 characters.">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required className="h-11" />}</Field>
        <Button type="submit" variant="lead" size="lg" className="mt-2" busy={f.busy}>Create account</Button>
      </form>}
      <Swap ask="Already have one?" href="/signin">Sign in</Swap>
    </>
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
export function ForgotForm({ mail }: { mail: boolean }) {
  const [sent, setSent] = useState("");
  const f = useForm((d) => forgotPassword({ email: get(d, "email") }), (d) => setSent(d.email));
  const back = <Swap ask="Remembered it?" href="/signin">Sign in</Swap>;
  if (!mail) return <><Title under="Ask whoever runs letterly for you to give you a new one.">Forgot your password?</Title>{back}</>;
  if (sent) return (
    <div role="status">
      <Title under={<>If <b className="break-words text-ink">{sent}</b> has an account, a link is on its way to it.</>}>Check your email</Title>
      <Note>Open the link in this same browser. It works once, and only for a while. Nothing after a few minutes? Look in spam.</Note>
      {back}
    </div>
  );
  return (
    <form onSubmit={f.onSubmit} className="grid gap-4">
      <Title under="We'll email you a link to choose a new one.">Forgot your password?</Title>
      <Problem>{f.error}</Problem>
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required className="h-11" />}</Field>
      <Button type="submit" variant="lead" size="lg" className="mt-2" busy={f.busy}>Send me a link</Button>
      {back}
    </form>
  );
}
export function PasswordForm({ first }: { /** They came from a reset link, and go on into letterly. */ first?: boolean }) {
  const router = useRouter();
  const f = useForm(async (d) => { const r = await setPassword({ password: get(d, "password") }); if (r.ok) { toast("Password changed"); if (first) router.push("/home"); } return r; });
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
export function ProfileForm({ start, departments, student, first, member, hasSignature }: { hasSignature?: boolean; start: ProfileValues; departments: { id: string; name: string }[]; student: boolean; first?: boolean; member?: boolean }) {
  const router = useRouter();
  const [dept, setDept] = useState(start.department_id ?? "");
  const [ink, setInk] = useState<File | null>(null);
  const f = useForm(async (d) => {
    if (first && !member && departments.length && !dept) return { ok: false as const, error: "Choose your department." };
    if (first && ink) {
      const r = await sendSignature(ink);
      if (!r.ok) return r;
      setInk(null);
    }
    return saveProfile({ full_name: get(d, "full_name"), roll_no: get(d, "roll_no"), designation: get(d, "designation"), year_section: get(d, "year_section"), phone: get(d, "phone"), department_id: dept || null });
  }, () => { if (first) router.push("/home"); else toast("Saved"); router.refresh(); });
  return (
    <form onSubmit={f.onSubmit} className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {first && <Title under="These go at the end of every letter you write, so you only give them once.">Your name and signature</Title>}
      <Problem>{f.error}</Problem>
      <Field label="Full name" hint={first ? "As it should appear on your letters." : undefined}>{(p) => <Input {...p} name="full_name" defaultValue={start.full_name} required maxLength={120} />}</Field>
      {first && !hasSignature && <div className="grid gap-1.5"><p className="text-sm font-bold">Signature <span className="font-medium text-mute">(optional)</span></p><SignaturePicker onFile={setInk} /></div>}
      {!member && <Field label="Department" hint={start.department_id ? "Ask an administrator if you've moved department." : undefined}>{(p) => <Select {...p} value={dept} onChange={setDept} disabled={!!start.department_id || !departments.length} placeholder={departments.length ? "Choose" : "None added yet"} options={departments.map((d) => ({ value: d.id, label: d.name }))} />}</Field>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Roll number" optional={!student}>{(p) => <Input {...p} name="roll_no" defaultValue={start.roll_no} required={student} maxLength={40} />}</Field>
        <Field label="Year and section" optional={!student}>{(p) => <Input {...p} name="year_section" defaultValue={start.year_section} placeholder="III Year, Section A" required={student} maxLength={60} />}</Field>
      </div>
      <Field label="Designation" optional hint={student ? "If you hold a post, such as Student Coordinator." : "As it should appear under your name."}>{(p) => <Input {...p} name="designation" defaultValue={start.designation} maxLength={120} />}</Field>
      <Field label="Phone" optional>{(p) => <Input {...p} name="phone" type="tel" defaultValue={start.phone} maxLength={30} />}</Field>
      <Button type="submit" variant={first ? "lead" : "solid"} size={first ? "lg" : "md"} busy={f.busy} className={first ? "mt-2" : "justify-self-start"}>{first ? "Start using letterly" : "Save"}</Button>
    </form>
  );
}
