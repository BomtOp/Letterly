"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { action, check, Problem, type Result } from "@/lib/action";
import { joining } from "@/lib/joining";
import { adminDb, db } from "@/lib/supabase/server";
import { localPath } from "@/lib/utils";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a full email address, such as you@college.edu."));
const password = z.string().min(10, "Use at least 10 characters for your password.").max(72, "Use 72 characters or fewer.");

const said = (code: string | undefined) => ({
  invalid_credentials: "That email and password don't match.",
  email_not_confirmed: "Open the link we sent to your email first. Look in spam if you can't find it.",
  over_request_rate_limit: "Too many tries. Wait a few minutes and try again.",
  weak_password: "That password is too easy to guess. Try a longer one.",
  over_email_send_rate_limit: "An email went out a moment ago, or too many have gone out this hour. Look in your inbox and spam, or try again later.",
  email_address_invalid: "That email address can't be used. Check it and try again.",
  email_address_not_authorized: "We couldn't send your confirmation email. Continue with Google instead, or tell whoever runs letterly.",
  user_already_exists: "That email already has an account. Sign in instead.",
  same_password: "That's already your password.",
} as Record<string, string>)[code ?? ""] ?? "That didn't work. Try again.";

export async function signIn(input: { email: string; password: string; next?: string }): Promise<Result> {
  const p = z.object({ email, password: z.string().min(1, "Enter your password.") }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { error } = await (await db()).auth.signInWithPassword(p.data);
  if (error) return { ok: false, error: said(error.code) };
  redirect(localPath(input.next));
}
/** Where Supabase sends people back to. It only uses addresses on its own list, so a made-up host goes nowhere. */
async function callback(next: string) {
  const h = await headers(), host = h.get("x-forwarded-host") ?? h.get("host");
  const back = new URL("/auth/callback", `${h.get("x-forwarded-proto") ?? "http"}://${host}`);
  back.searchParams.set("next", next);
  return back;
}
/** Makes an account with a password. Nobody gets in until they open the link sent to the address. */
export async function signUp(input: { name: string; email: string; password: string }): Promise<Result<{ email: string }>> {
  const p = z.object({ name: z.string().trim().min(2, "Enter your full name.").max(120), email, password }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (!(await joining()).email) return { ok: false, error: "New accounts are closed just now." };
  const back = await callback("/home");
  back.searchParams.set("from", "email");
  const { data, error } = await (await db()).auth.signUp({ email: p.data.email, password: p.data.password, options: { data: { full_name: p.data.name }, emailRedirectTo: back.href } });
  if (error) { console.error("sign up:", error.code, error.message); return { ok: false, error: said(error.code) }; }
  if (data.session) redirect("/home");
  // The same answer whether or not the address already has an account, so nobody can find out who is here.
  return { ok: true, data: { email: p.data.email } };
}
/** Sends a link that lets somebody choose a new password. The answer is the same whether or not the address has an account. */
export async function forgotPassword(input: { email: string }): Promise<Result<{ email: string }>> {
  const p = email.safeParse(input.email);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (!(await joining()).mail) return { ok: false, error: "Letterly can't send email just now. Ask whoever runs it for a new password." };
  const back = await callback("/reset");
  back.searchParams.set("from", "reset");
  const { error } = await (await db()).auth.resetPasswordForEmail(p.data, { redirectTo: back.href });
  if (error) { console.error("reset:", error.code, error.message); if (error.code !== "user_not_found") return { ok: false, error: error.code === "over_email_send_rate_limit" ? said(error.code) : "The email couldn't be sent. Try again in a few minutes, or ask whoever runs letterly." }; }
  return { ok: true, data: { email: p.data } };
}
/** Sends someone to Google. They come back to /auth/callback, signed in. */
export async function continueWithGoogle(input: { next?: string }): Promise<Result> {
  const back = await callback(localPath(typeof input?.next === "string" ? input.next : undefined));
  const { data, error } = await (await db()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: back.href, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } } });
  if (error || !data.url) return { ok: false, error: "Google sign-in isn't answering. Try again in a minute." };
  redirect(data.url);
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

/** Opens or closes the door to people from outside the college. */
const opening = action(z.object({ open: z.boolean().optional(), email: z.boolean().optional() }), async (p, me) => {
  if (me.role !== "super_admin") throw new Problem("Only a Super Admin can change who can join.");
  check((await (await db()).from("institution").update({ ...(p.open !== undefined && { open_signup: p.open }), ...(p.email !== undefined && { email_signup: p.email }) }).eq("id", true).select("id").single()).error);
  revalidatePath("/", "layout");
});
export async function setOpenSignup(input: { open?: boolean; email?: boolean }) { return opening(input); }

const told = action(z.object({}), async () => { check((await (await db()).rpc("told_about_admin")).error); });
/** This person has been shown that a Super Admin can open their letters. */
export async function toldAboutAdmin() { return told({}); }

const alerts = action(z.object({ on: z.boolean() }), async (p) => { check((await (await db()).rpc("set_mail_alerts", { p_on: p.on })).error); revalidatePath("/account"); });
export async function setMailAlerts(input: { on: boolean }) { return alerts(input); }
