"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { action, check, Problem } from "@/lib/action";
import { saveDetails } from "@/lib/remember";
import { db } from "@/lib/supabase/server";

const add = action(z.object({ fact: z.string().trim().min(3, "Write a few words first.").max(300, "Keep it under 300 characters.") }), async (p) => {
  const { data, error } = await (await db()).from("memories").insert({ fact: p.fact }).select("id, fact").single();
  if (error?.code === "23505") throw new Problem("It already remembers that.");
  check(error);
  revalidatePath("/account");
  return data!;
});
export async function rememberThis(i: Parameters<typeof add>[0]) { return add(i); }

const drop = action(z.object({ ids: z.array(z.uuid()).max(500), details: z.array(z.enum(["designation", "year_section", "roll_no", "phone"])).max(4).default([]) }), async (p, me) => {
  if (p.ids.length) check((await (await db()).from("memories").delete().in("id", p.ids)).error);
  if (p.details.length) check((await saveDetails(me, Object.fromEntries(p.details.map((k) => [k, ""])))).error);
  revalidatePath("/account");
});
/** Takes back what was remembered, and any details that were filled in with it. */
export async function forget(i: Parameters<typeof drop>[0]) { return drop(i); }
