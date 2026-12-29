import Form from "next/form";
import Link from "next/link";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Wordmark } from "@/components/wordmark";

/** The page around an answer, with a box for another code. */
export function CheckPage({ children, typed = "" }: { children?: React.ReactNode; typed?: string }) {
  return (
    <main className="min-h-dvh bg-ground px-5 py-12"><div className="mx-auto max-w-lg">
      <Link href="/" className="mb-8 inline-block"><Wordmark /></Link>
      {children && <div className="panel mb-6 p-7">{children}</div>}
      <div className="panel p-7">
        {children ? <h2 className="text-[25px]">Check another</h2> : <><h1 className="text-3xl">Check a certificate</h1><p className="mt-1.5 text-mute">Type the 12-character code printed on it.</p></>}
        <Form action="/certificate" className="mt-4 flex items-end gap-3"><div className="grid flex-1 gap-1.5"><label htmlFor="code" className="text-sm font-bold">Code</label><Input id="code" name="code" required defaultValue={typed} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} placeholder="AB12-CD34-EF56" className="tnum" /></div><Button type="submit" variant="solid">Check</Button></Form>
      </div>
      <p className="mt-6 flex items-center justify-center gap-2 text-xs text-mute"><FileText aria-hidden className="size-3.5" /> Powered by letterly.</p>
    </div></main>
  );
}
