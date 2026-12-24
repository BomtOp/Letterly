/**
 * Fill an empty database with a made-up college, so there is something to look at: npm run demo
 * Every name, logo and number here is fictional. It only runs on a local database that has no college yet.
 */
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import type { Database, Json } from "../src/lib/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!, secret = process.env.SUPABASE_SECRET_KEY!, pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
// These accounts have a password anyone can read here, so they must never exist on a database the internet can reach.
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) { console.error("The demo only fills a local database."); process.exit(1); }
const PASSWORD = "demo-password-1";
const admin = createClient<Database>(url, secret, { auth: { persistSession: false } });
const must = <T>(r: { data: T; error: { message: string } | null }): NonNullable<T> => { if (r.error) throw new Error(r.error.message); return r.data!; };

const college = must(await admin.from("institution").select("name").single());
if (college.name) { console.error(`This database already belongs to ${college.name}. The demo only fills an empty one.`); process.exit(1); }

type Kind = Database["public"]["Enums"]["asset_kind"];
const asset = async (kind: Kind, name: string, svg: string, extra: object = {}) => {
  const { data, info } = await sharp(Buffer.from(svg)).png().toBuffer({ resolveWithObject: true });
  const bucket = kind === "signature" ? "signatures" : "brand", path = `${kind}/${crypto.randomUUID()}.png`;
  const up = await admin.storage.from(bucket).upload(path, data, { contentType: "image/png" });
  if (up.error) throw up.error;
  return must(await admin.from("assets").insert({ kind, name, bucket, path, width: info.width, height: info.height, ...extra }).select("id").single()).id;
};
const seal = (bg: string, fg: string, inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="${bg}"/><circle cx="50" cy="50" r="42" fill="none" stroke="${fg}" stroke-width="1.5"/>${inside}</svg>`;
const leaf = `<path d="M50 22c16 10 20 30 0 54-20-24-16-44 0-54zM50 34v40" fill="none" stroke="#fff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;

const cse = must(await admin.from("departments").insert({ name: "Department of Computer Science", code: "CSE" }).select("id").single()).id;
const ece = must(await admin.from("departments").insert({ name: "Department of Electronics", code: "ECE" }).select("id").single()).id;
const club = must(await admin.from("clubs").insert({ name: "Robotics Club", code: "ROBO", department_id: cse }).select("id").single()).id;
const club2 = must(await admin.from("clubs").insert({ name: "Photography Club", code: "PHOTO" }).select("id").single()).id;

const letterhead = await asset("letterhead", "Greenfield letterhead", `<svg xmlns="http://www.w3.org/2000/svg" width="1824" height="230" viewBox="0 0 912 115"><rect width="912" height="115" fill="#fff"/><g transform="translate(6 6)"><circle cx="51" cy="51" r="49" fill="#1f5c46"/><g transform="translate(1 1)">${leaf}</g></g><text x="122" y="48" font-family="Tinos,Liberation Serif,serif" font-weight="700" font-size="39" fill="#1f5c46">Greenfield Institute of Technology</text><text x="123" y="75" font-family="Tinos,Liberation Serif,serif" font-size="19" fill="#222">A demonstration college. Lakeview Road, Meridian 500000</text><rect y="106" width="912" height="4" fill="#1f5c46"/></svg>`);
const logo = await asset("college_logo", "Greenfield seal", seal("#1f5c46", "#fff", leaf));
const cseLogo = await asset("department_logo", "Computer Science", seal("#23395d", "#fff", `<path d="M38 36L24 50l14 14M62 36l14 14-14 14M55 30L45 70" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`), { department_id: cse });
const roboLogo = await asset("club_logo", "Robotics Club", seal("#fff", "#c2571a", `<rect x="28" y="36" width="44" height="34" rx="8" fill="#c2571a"/><circle cx="41" cy="52" r="5" fill="#fff"/><circle cx="59" cy="52" r="5" fill="#fff"/><path d="M50 36V24" stroke="#c2571a" stroke-width="4"/><circle cx="50" cy="22" r="4" fill="#c2571a"/>`), { club_id: club });
await asset("partner", "Meridian Makers", `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="260" viewBox="0 0 300 65"><rect x="4" y="8" width="48" height="48" rx="10" fill="#222"/><path d="M14 46V20l14 15 14-15v26" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><text x="64" y="42" font-family="Arimo,Liberation Sans,sans-serif" font-weight="700" font-size="27" fill="#222">Meridian Makers</text></svg>`);
must(await admin.from("departments").update({ logo_asset_id: cseLogo }).eq("id", cse).select("id"));
must(await admin.from("clubs").update({ logo_asset_id: roboLogo }).eq("id", club).select("id"));
must(await admin.from("institution").update({ name: "Greenfield Institute of Technology", short_name: "GIT", address: "Lakeview Road", city: "Meridian - 500000", website: "greenfield.example", logo_asset_id: logo, letterhead_asset_id: letterhead }).eq("id", true).select("id"));

type Role = Database["public"]["Enums"]["app_role"];
const user = async (key: string, full_name: string, role: Role, more: Partial<Database["public"]["Tables"]["profiles"]["Update"]> = {}) => {
  await admin.rpc("expect_account", { p_email: `${key}@greenfield.example` });
  const made = await admin.auth.admin.createUser({ email: `${key}@greenfield.example`, password: PASSWORD, email_confirm: true, user_metadata: { full_name } });
  if (made.error) throw made.error;
  must(await admin.from("profiles").update({ role, ...more }).eq("id", made.data.user.id).select("id"));
  return made.data.user.id;
};
const principal = await user("principal", "Dr. Leela Varma", "management", { designation: "Principal" });
const hod = await user("hod", "Dr. Arun Pillai", "hod", { designation: "Head of Department", department_id: cse });
await user("ece", "Dr. Farah Khan", "hod", { designation: "Head of Department", department_id: ece });
await user("admin", "Mira Joseph", "super_admin", { designation: "Office Administrator" });
await user("faculty", "Neha Raman", "faculty", { designation: "Assistant Professor", department_id: cse });
await user("club", "Kabir Sethi", "club_head", { designation: "President, Robotics Club", department_id: cse, club_id: club, roll_no: "DEMO-CS-014", year_section: "III Year, Section A" });
await user("student", "Tara Menon", "student", { department_id: cse, roll_no: "DEMO-CS-027", year_section: "II Year, Section B" });

const sign = (d: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 150 50"><path d="${d}" fill="none" stroke="#1b2a6b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const s1 = await asset("signature", "Dr. Arun Pillai", sign("M8 38C20 8 26 6 28 40c4-18 12-20 14-4 6-14 12-14 14 0 6-26 14-26 12-2 8-14 16-14 18-2 12-8 26-10 54-6"));
const s2 = await asset("signature", "Dr. Leela Varma", sign("M10 10c2 16 0 26 4 28 10 0 14-14 22-12 4 2-4 14 4 12 12-6 8-26 18-24 6 6-6 22 4 24 14-2 18-18 30-16-4 10 20 10 50-2"));
const people: Database["public"]["Tables"]["people"]["Insert"][] = [
  { name: "Mr. Dev Malhotra", designation: "Chairman", category: "chairman" },
  { name: "Ms. Ritu Bose", designation: "Secretary", category: "secretary" },
  { name: "Dr. Leela Varma", designation: "Principal", category: "principal", profile_id: principal, signature_asset_id: s2, email: "principal@greenfield.example" },
  { name: "Dr. Arun Pillai", designation: "Head of the Department", category: "hod", department_id: cse, profile_id: hod, signature_asset_id: s1, email: "hod@greenfield.example" },
  { name: "Dr. Farah Khan", designation: "Head of the Department", category: "hod", department_id: ece },
  { name: "Ms. Neha Raman", designation: "Faculty Coordinator, Robotics Club", category: "faculty_coordinator", department_id: cse, club_id: club },
  { name: "Mr. Om Lal", designation: "Administrative Officer", category: "administrative_officer" },
  { name: "Kabir Sethi", designation: "President, Robotics Club", category: "club_head", club_id: club },
  { name: "Isha Noor", designation: "President, Photography Club", category: "club_head", club_id: club2 },
];
const dir = must(await admin.from("people").insert(people, { defaultToNull: false }).select("id, name"));
const person = (n: string) => dir.find((p) => p.name === n)!.id;

/* Documents go through the same rules as everyone else's: each step is done by the person signed in for it. */
const as = async (key: string) => {
  const c = createClient<Database>(url, pub, { auth: { persistSession: false } });
  const r = await c.auth.signInWithPassword({ email: `${key}@greenfield.example`, password: PASSWORD });
  if (r.error) throw r.error;
  return c;
};
const templates = must(await admin.from("templates").select("id, slug, content, layout"));
const base = must(await admin.from("letterheads").select("id, layout").eq("is_default", true).single());
const write = async (c: Awaited<ReturnType<typeof as>>, slug: string, title: string, recipient: string | null, field_values: Record<string, string>, club_id: string | null = null) => {
  const t = templates.find((x) => x.slug === slug)!;
  return must(await c.from("documents").insert({ template_id: t.id, title, content: t.content as NonNullable<Json>, layout: { ...(base.layout as object), ...(t.layout as object) }, letterhead_id: base.id, recipient_id: recipient && person(recipient), field_values, club_id, plain_text: `${title} ${Object.values(field_values).join(" ")}` } as never).select("id").single()).id;
};
const call = async (c: Awaited<ReturnType<typeof as>>, fn: "submit_document" | "issue_document" | "start_review", id: string) => void must({ ...(await c.rpc(fn, { p_document: id })), data: true });
const decide = async (c: Awaited<ReturnType<typeof as>>, id: string, ok: boolean, note = "") => { const r = await c.rpc("decide_document", { p_document: id, p_approve: ok, p_comment: note }); if (r.error) throw r.error; };

const student = await as("student"), head = await as("club"), h = await as("hod"), p = await as("principal");
const leave = await write(student, "leave-letter", "Leave for a family function", "Dr. Arun Pillai", { from: "2026-08-06", to: "2026-08-08", reason: "My cousin's wedding is in our home town, and my family is travelling together. I will be back in class on 10 August." });
await call(student, "submit_document", leave); await decide(h, leave, true, "Approved. Collect the lab notes from your batch."); await call(h, "issue_document", leave);
await write(student, "bonafide-request", "Bonafide for a bank account", "Dr. Leela Varma", {});
const proposal = await write(head, "event-permission", "Permission for the line follower contest", "Dr. Leela Varma", {}, club);
const fieldsOf = must(await admin.from("documents").select("fields").eq("id", proposal).single()).fields as { key: string; label: string; type: string; options?: string[] }[];
const sample = (f: (typeof fieldsOf)[number]) => f.type === "date" ? "2026-08-21" : f.type === "time" ? "10:00" : f.type === "number" ? "60" : f.options?.[0] ?? (/venue|place|where/i.test(f.label) ? "Seminar Hall 2" : /event|name|title/i.test(f.label) ? "Line Follower Contest" : f.type === "textarea" ? "Teams of three build a small robot that follows a painted track.\n\n- Registration and safety check\n- Two timed rounds\n- Prizes and feedback" : "Robotics Club");
must(await head.from("documents").update({ field_values: Object.fromEntries(fieldsOf.map((f) => [f.key, sample(f)])) }).eq("id", proposal).select("id"));
await call(head, "submit_document", proposal);
const od = await write(student, "on-duty-request", "On duty for the inter-college hackathon", "Dr. Arun Pillai", { event: "Meridian Hack Day", host: "Lakeside University", from: "2026-08-14", to: "2026-08-15", students: "Tara Menon, DEMO-CS-027\nRohan Das, DEMO-CS-031" });
await call(student, "submit_document", od); await decide(h, od, false, "Add the invitation from the host college, then send it again.");
void p;
console.log(`Ready. Sign in as admin, principal, hod, faculty, club or student, all at greenfield.example.\nPassword: ${PASSWORD}`);
