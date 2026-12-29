"use server";
import { cookies } from "next/headers";
import { ROLL_LIKE, tidyName, tidyRoll } from "@/lib/attendance";
import { isOpen, markName, passGood, phoneMark, readMark } from "@/lib/door";
import { adminDb } from "@/lib/supabase/server";
import { today } from "@/lib/utils";

export type Told = { ok?: string; error?: string; name?: string; roll?: string; section?: string };
/** Signs one person in. Nobody here has an account, so everything rests on the pass their scan was given. */
export async function signIn(_: Told, form: FormData): Promise<Told> {
  const text = (k: string, max: number) => String(form.get(k) ?? "").slice(0, max), code = text("code", 20), name = tidyName(text("name", 200)).slice(0, 120), roll = tidyRoll(text("roll", 60)), section = tidyName(text("section", 120)).slice(0, 60), typed = { name, roll, section };
  try {
    const admin = adminDb(), jar = await cookies();
    const { data: door, error: lost } = /^[0-9a-f]{12}$/.test(code) ? await admin.from("event_doors").select("event_id, secret, open_until").eq("code", code).maybeSingle() : { data: null, error: null };
    if (lost) throw lost;
    if (!door || !isOpen(door)) return { ...typed, error: "Signing in has closed. Ask the organiser to add you." };
    const pass = text("pass", 80), day = today(), mark = jar.get(markName(code))?.value, before = readMark(door.secret, mark, day);
    if (before) return { ok: before };
    if (!passGood(door.secret, pass)) return { ...typed, error: "That took more than five minutes. Scan the code on the screen again." };
    if (!name) return { ...typed, error: "Write your name." };
    if (!ROLL_LIKE.test(roll)) return { ...typed, error: "Check your roll number. It has letters and digits, and no spaces." };
    const { error } = await admin.from("attendance").insert({ event_id: door.event_id, day, name, roll, section, pass });
    if (error?.code === "23505") return { ...typed, error: error.message.includes("pass") ? "This scan has already signed someone in. Scan the code again." : `${roll} has already signed in today. If that wasn't you, tell the organiser.` };
    if (error?.code === "P0001") return { ...typed, error: "The list is full. Tell the organiser." };
    if (error) throw error;
    jar.set(markName(code), phoneMark(door.secret, day, name), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/here", maxAge: 60 * 60 * 20 });
    return { ok: name };
  } catch (e) {
    console.error("sign in:", e);
    return { ...typed, error: "That didn't go through. Try again." };
  }
}
