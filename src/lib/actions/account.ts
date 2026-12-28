"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { action, check, type Result } from "@/lib/action";
import { adminDb, db } from "@/lib/supabase/server";
import { localPath } from "@/lib/utils";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address, such as you@example.com."));
const password = z.string().min(10, "Use at least 10 characters for your password.").max(72, "Use 72 characters or fewer.");

const said = (code: string | undefined) => ({
  invalid_credentials: "That email and password don't match.",
  user_already_exists: "An account with this email already exists. Sign in instead.",
  email_exists: "An account with this email already exists. Sign in instead.",
  over_request_rate_limit: "Too many tries. Wait a few minutes and try again.",
  weak_password: "That password is too easy to guess. Try a longer one.",
  same_password: "That's already your password.",
} as Record<string, string>)[code ?? ""] ?? "That didn't work. Try again.";

export async function signIn(input: { email: string; password: string; next?: string }): Promise<Result> {
  const p = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { error } = await (await db()).auth.signInWithPassword(p.data);
  if (error) return { ok: false, error: said(error.code) };
  redirect(localPath(input.next));
}
export async function signUp(input: { name: string; email: string; password: string; next?: string }): Promise<Result> {
  const p = z.object({ name: z.string().trim().min(2, "Enter your full name.").max(120), email, password }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const admin = adminDb();
  await admin.rpc("expect_account", { p_email: p.data.email });
  const made = await admin.auth.admin.createUser({ email: p.data.email, password: p.data.password, email_confirm: true, user_metadata: { full_name: p.data.name } });
  if (made.error) return { ok: false, error: said(made.error.code) };
  const { error } = await (await db()).auth.signInWithPassword({ email: p.data.email, password: p.data.password });
  if (error) return { ok: false, error: said(error.code) };
  redirect(localPath(input.next) || "/home");
}
export async function signInWithOAuth(provider: "google" | "azure", next?: string): Promise<Result<{ url: string }>> {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const { data, error } = await (await db()).auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${origin}/home${next ? `?next=${encodeURIComponent(localPath(next))}` : ""}` },
  });
  if (error || !data.url) return { ok: false, error: "Single sign-on isn't configured on this server yet." };
  return { ok: true, data: { url: data.url } };
}
/** Works once, while nobody has an account. After that people are added under Settings. */
export async function setUp(input: { name: string; email: string; password: string }): Promise<Result> {
  const p = z.object({ name: z.string().trim().min(2, "Enter your full name.").max(120), email, password }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const admin = adminDb();
  const { count, error: down } = await admin.from("profiles").select("id", { count: "exact", head: true });
  if (down) { console.error("setup:", down); return { ok: false, error: "The database isn't answering. Check the keys on the server." }; }
  if (count) return { ok: false, error: "Letterly is already set up. Ask an administrator to add you." };
  await admin.rpc("expect_account", { p_email: p.data.email });
  const made = await admin.auth.admin.createUser({ email: p.data.email, password: p.data.password, email_confirm: true, user_metadata: { full_name: p.data.name } });
  if (made.error) return { ok: false, error: said(made.error.code) };
  await (await db()).auth.signInWithPassword({ email: p.data.email, password: p.data.password });
  redirect("/home");
}
export async function setPassword(input: { password: string }): Promise<Result> {
  const p = password.safeParse(input.password);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { error } = await (await db()).auth.updateUser({ password: p.data });
  if (error) return { ok: false, error: said(error.code) };
  return { ok: true, data: undefined };
}
export async function signOut() {
  await (await db()).auth.signOut();
  redirect("/");
}

const short = z.string().trim().max(120);
const profile = action(z.object({ full_name: short.min(2, "Enter your full name."), roll_no: short, designation: short, year_section: short.max(60), phone: short.max(30), department_id: z.uuid().nullable() }), async (p) => {
  const { error } = await (await db()).rpc("complete_profile", {
    p_full_name: p.full_name, p_roll_no: p.roll_no, p_designation: p.designation, p_year_section: p.year_section, p_phone: p.phone, p_department_id: p.department_id as string,
  });
  check(error);
});
export async function saveProfile(input: Parameters<typeof profile>[0]) { return profile(input); }
