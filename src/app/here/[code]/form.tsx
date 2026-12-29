"use client";
import { useActionState, useEffect } from "react";
import { Check } from "lucide-react";
import { signIn, type Told } from "./actions";
import { Button } from "@/components/ui/button";
import { Person } from "@/components/person";
import { Field, Input } from "@/components/ui/field";
import { cheer } from "@/lib/burst";

export function In({ name }: { name: string }) {
  useEffect(() => cheer(), []);
  return <div role="status" className="grid justify-items-center gap-3 py-4 text-center"><Person who="club" wave says="You made it!" className="mt-8 w-24" /><h2 className="flex items-center gap-2 text-3xl"><Check aria-hidden className="size-7 text-emerald-600" strokeWidth={3.5} />You&rsquo;re on the list</h2><p className="font-semibold [overflow-wrap:anywhere]">{name}</p><p className="text-sm text-mute">You can close this page.</p></div>;
};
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
