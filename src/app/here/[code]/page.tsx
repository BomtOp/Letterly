import type { Metadata } from "next";
import { cookies } from "next/headers";
import { In, SignIn } from "./form";
import { Wordmark } from "@/components/wordmark";
import { codeGood, isOpen, markName, newPass, readMark } from "@/lib/door";
import { when } from "@/lib/event";
import { adminDb } from "@/lib/supabase/server";
import { today } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in to the event", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Where the code on the screen leads. Anyone may open it, and only a code from the last half minute gets a form. */
export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ t?: string | string[] }> }) {
  const { code } = await params, t = [(await searchParams).t].flat()[0] ?? "";
  const { data: door, error } = /^[0-9a-f]{12}$/.test(code) ? await adminDb().from("event_doors").select("secret, open_until, events(name, starts_on, ends_on, venue, clubs(name), profiles(full_name))").eq("code", code).maybeSingle() : { data: null, error: null };
  if (error) throw new Error("The event couldn't be opened.");
  const e = door?.events, open = isOpen(door), already = door ? readMark(door.secret, (await cookies()).get(markName(code))?.value, today()) : null;
  const say = (title: string, more: string) => <div className="py-2"><h2 className="text-2xl">{title}</h2><p className="mt-1.5 text-mute">{more}</p></div>;
  return (
    <main className="min-h-dvh bg-ground px-5 py-10"><div className="mx-auto max-w-md">
      <div className="mb-6"><Wordmark /></div>
      {e && <div className="mb-5"><h1 className="text-[34px] [overflow-wrap:anywhere]">{e.name}</h1><p className="mt-1 text-mute">{[e.clubs?.name, when(e), e.venue].filter(Boolean).join(", ")}</p></div>}
      <div className="panel p-6">{!door || !e ? say("This code leads nowhere", "Scan the one on the screen again.") : already ? <In name={already} /> : !open ? say("Signing in is closed", "Ask the organiser to add you to the list.") : !codeGood(door.secret, t) ? say("That code has changed", "It changes every few seconds. Scan the one on the screen now.") : <SignIn code={code} pass={newPass(door.secret)} />}</div>
      {e && open && !already && <p className="mt-5 text-sm text-mute">Your name and roll number go to {e.profiles?.full_name || "the organiser"}, for the attendance, any certificate and the on-duty letter of this event. This phone signs in one person a day.</p>}
    </div></main>
  );
}
