"use client";
import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { signIn, type Told } from "./actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export const In = ({ name }: { name: string }) => <div role="status" className="grid justify-items-center gap-3 py-4 text-center"><CheckCircle2 aria-hidden className="size-14 text-emerald-600" /><h2 className="text-3xl">You&rsquo;re on the list</h2><p className="font-semibold [overflow-wrap:anywhere]">{name}</p><p className="text-sm text-mute">You can close this page.</p></div>;
export function SignIn({ code, pass }: { code: string; pass: string }) {
  const [told, send, busy] = useActionState<Told, FormData>(signIn, {});
  if (told.ok) return <In name={told.ok} />;
  return (
    <form action={send} className="grid gap-4">
      <input type="hidden" name="code" value={code} /><input type="hidden" name="pass" value={pass} />
      <Field label="Your name">{(p) => <Input {...p} name="name" required maxLength={120} autoComplete="name" defaultValue={told.name} className="h-12 text-base" />}</Field>
      <Field label="Roll number">{(p) => <Input {...p} name="roll" required maxLength={40} autoComplete="off" autoCapitalize="characters" spellCheck={false} defaultValue={told.roll} className="h-12 text-base" />}</Field>
      <Field label="Year and section" optional>{(p) => <Input {...p} name="section" maxLength={60} placeholder="III CSE A" autoComplete="off" defaultValue={told.section} className="h-12 text-base" />}</Field>
      {told.error && <p role="alert" className="rounded-control border-2 border-danger p-3 text-sm font-semibold">{told.error}</p>}
      <Button type="submit" variant="lead" busy={busy} className="h-12 w-full text-base">Sign in</Button>
    </form>
  );
}
