/** Who may do what, checked against a real local database: `npx supabase start`, then `npm test`. */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/database.types";

try { process.loadEnvFile(".env.local"); } catch { /* Skipped below. */ }
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "", secret = process.env.SUPABASE_SECRET_KEY ?? "";
const local = /^http:\/\/(127\.0\.0\.1|localhost)/.test(url); // These tests write rows, so they never touch a hosted project.
type Db = SupabaseClient<Database>;
type Role = Database["public"]["Enums"]["app_role"];

describe.skipIf(!local)("who may do what", () => {
  const tag = Math.random().toString(36).slice(2, 7).toUpperCase();
  const admin: Db = createClient(url, secret, { auth: { persistSession: false } });
  const ids: Record<string, string> = {}, as: Record<string, Db> = {};
  let dept = "", other = "", template = "", chain = "", doc = "";
  const ok = <T>(r: { data: T; error: { message: string } | null }) => { expect(r.error?.message).toBeUndefined(); return r.data!; };

  beforeAll(async () => {
    dept = ok(await admin.from("departments").insert({ name: `T ${tag}`, code: `T${tag}` }).select("id").single())!.id;
    other = ok(await admin.from("departments").insert({ name: `O ${tag}`, code: `O${tag}` }).select("id").single())!.id;
    const user = async (key: string, role: Role, department_id: string | null) => {
      const email = `${key}-${tag.toLowerCase()}@test.example`;
      ok(await admin.rpc("expect_account", { p_email: email }));
      const made = await admin.auth.admin.createUser({ email, password: "test-password-1", email_confirm: true, user_metadata: { full_name: key } });
      expect(made.error).toBeNull();
      ids[key] = made.data.user!.id;
      ok(await admin.from("profiles").update({ role, department_id }).eq("id", ids[key]).select("id"));
      as[key] = createClient(url, pub, { auth: { persistSession: false } });
      expect((await as[key].auth.signInWithPassword({ email, password: "test-password-1" })).error).toBeNull();
    };
    await user("student", "student", dept); await user("mate", "student", dept); await user("hod", "hod", dept); await user("wrong", "hod", other); await user("boss", "management", null); await user("root", "super_admin", null);
    chain = ok(await admin.from("approval_chains").insert({ name: `R ${tag}`, steps: [{ name: "HOD", role: "hod", scope: "department" }, { name: "Principal", role: "management", scope: "college", profile_id: ids.boss }] }).select("id").single())!.id;
    template = ok(await admin.from("templates").insert({ name: `L ${tag}`, category: "leave", collection: "student", content: { type: "doc", content: [{ type: "paragraph" }] }, fields: [{ key: "why", label: "Reason", type: "text", required: true }], needs_recipient: false, chain_id: chain }).select("id").single())!.id;
    doc = ok(await as.student.from("documents").insert({ template_id: template, title: "Leave", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "field", attrs: { key: "why" } }] }] } } as never).select("id").single())!.id;
  });
  afterAll(async () => {
    await admin.from("documents").delete().eq("template_id", template); await admin.from("templates").delete().eq("id", template); await admin.from("approval_chains").delete().eq("id", chain);
    for (const id of Object.values(ids)) await admin.auth.admin.deleteUser(id);
    await admin.from("departments").delete().in("id", [dept, other]);
  });
  const status = async () => (await admin.from("documents").select("status, ref_no").eq("id", doc).single()).data!;
  const decide = (who: string, yes: boolean, note = "") => as[who].rpc("decide_document", { p_document: doc, p_approve: yes, p_comment: note });

  it("lets nobody sign themselves up while joining is closed", async () => {
    const r = await createClient(url, pub).auth.signUp({ email: `x-${tag}@test.example`, password: "test-password-1", options: { data: { added: "yes", role: "super_admin" } } });
    expect(r.error).not.toBeNull(); // Supabase hides the database's reason, so check that no account came of it.
    expect((await admin.from("profiles").select("id").ilike("email", `x-${tag}@test.example`)).data).toEqual([]);
  });
  it("lets anyone write with any club's logo, and two clubs share a letter", async () => {
    const clubs = ok(await admin.from("clubs").insert([{ name: `A ${tag}`, code: `A${tag}` }, { name: `B ${tag}`, code: `B${tag}` }]).select("id"))!.map((c) => c.id);
    ok(await admin.from("profiles").update({ club_id: clubs[0] }).eq("id", ids.student).select("id"));
    const set = async (p: { club_id?: string | null; club2_id?: string | null }) => ok(await as.student.from("documents").update(p).eq("id", doc).select("club2_id, context").single())!;
    expect((await set({ club2_id: clubs[1] })).club2_id).toBeNull();
    const both = await set({ club_id: clubs[0], club2_id: clubs[1] });
    expect(both.context).toMatchObject({ club: { name: `A ${tag}` }, club2: { name: `B ${tag}` } });
    expect((await set({ club_id: clubs[1] })).context).toMatchObject({ club: { name: `B ${tag}` } });
    expect((await set({ club_id: null })).club2_id).toBeNull();
    ok(await admin.from("clubs").delete().in("id", clubs).select("id"));
  });
  it("takes a post that is typed in as the recipient, and keeps it through versions", async () => {
    const own = ok(await as.student.from("documents").insert({ template_id: template, title: "Typed", content: { type: "doc", content: [] } } as never).select("id").single())!.id;
    const to = async (recipient_to: string) => ok(await as.student.from("documents").update({ recipient_to }).eq("id", own).select("context, version").single())!;
    ok(await admin.from("documents").update({ needs_recipient: true }).eq("id", own).select("id"));
    expect((await to("")).context).toMatchObject({ recipient: null });
    ok(await as.student.from("documents").update({ field_values: { why: "x" } }).eq("id", own).select("id"));
    expect((await as.student.rpc("submit_document", { p_document: own })).error?.message).toContain("addressed to");
    expect((await to("The Principal")).context).toMatchObject({ recipient: { name: "", designation: "The Principal", department: null } });
    const kept = ok(await as.student.rpc("save_version", { p_document: own }))!;
    await to("The Dean");
    expect((await as.student.rpc("restore_version", { p_document: own, p_version: kept })).error).toBeNull();
    expect((await admin.from("documents").select("recipient_to").eq("id", own).single()).data).toEqual({ recipient_to: "The Principal" });
  });
  describe("someone who signs up with Google", () => {
    const email = `guest-${tag.toLowerCase()}@test.example`;
    // Writes the row as the sign-in service does when someone comes back from Google. Its admin calls can't stand in: they always say "email" first.
    const join = (address: string, provider: string) => {
      const box = execFileSync("docker", ["ps", "--filter", "name=supabase_db_", "--format", "{{.Names}}"]).toString().split("\n")[0], id = randomUUID();
      const q = `insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
        values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', '${address}', extensions.crypt('test-password-1', extensions.gen_salt('bf')), now(), '{"provider":"${provider}"}', '{"full_name":"Guest","role":"super_admin","provider":"google"}', now(), now(), '', '', '', '')`;
      try { execFileSync("docker", ["exec", "-i", box, "psql", "-U", "postgres", "-qv", "ON_ERROR_STOP=1"], { input: q, stdio: "pipe" }); return id; } catch (e) { return String((e as { stderr?: Buffer }).stderr ?? e); }
    };
    let was = { open_signup: false, email_signup: false }, guest: Db, shared = "", letter = "";
    beforeAll(async () => {
      was = ok(await admin.from("institution").select("open_signup, email_signup").single())!;
      shared = ok(await admin.from("templates").insert({ name: `G ${tag}`, category: "leave", collection: "student", content: { type: "doc", content: [] }, allowed_roles: ["member"] } as never).select("id").single())!.id;
      ok(await admin.from("people").insert({ name: `P ${tag}`, designation: "Dean", category: "dean" } as never).select("id"));
    });
    afterAll(async () => {
      await admin.from("institution").update(was).eq("id", true);
      await admin.from("documents").delete().eq("template_id", shared); await admin.from("templates").delete().eq("id", shared); await admin.from("people").delete().eq("name", `P ${tag}`);
    });
    it("is turned away until a Super Admin opens the door", async () => {
      ok(await admin.from("institution").update({ open_signup: false, email_signup: false }).eq("id", true).select("id"));
      expect(join(email, "google")).toContain("Ask an administrator");
      expect((await as.hod.from("institution").update({ open_signup: true }).eq("id", true).select("id")).data ?? []).toEqual([]);
      expect(ok(await as.root.from("institution").update({ open_signup: true }).eq("id", true).select("open_signup"))).toEqual([{ open_signup: true }]);
      expect(join(`mail-${email}`, "email")).toContain("Ask an administrator");
      const typed = `typed-${email}`;
      ok(await as.root.from("institution").update({ email_signup: true }).eq("id", true).select("id"));
      ids.typed = join(typed, "email");
      expect(ok(await admin.from("profiles").select("role").eq("id", ids.typed).single())).toEqual({ role: "member" });
      ok(await admin.from("institution").update({ open_signup: false }).eq("id", true).select("id")); // The main switch closes both ways in.
      expect(join(`late-${email}`, "email")).toContain("Ask an administrator");
      ok(await admin.from("institution").update({ open_signup: true, email_signup: false }).eq("id", true).select("id"));
      ids.guest = join(email, "google");
      expect(ok(await admin.from("profiles").select("role, full_name").eq("id", ids.guest).single())).toEqual({ role: "member", full_name: "Guest" });
      guest = as.guest = createClient(url, pub, { auth: { persistSession: false } });
      expect((await guest.auth.signInWithPassword({ email, password: "test-password-1" })).error).toBeNull();
    });
    it("can use the college's header, every club and any department", async () => {
      const club = ok(await admin.from("clubs").insert({ name: `C ${tag}`, code: `C${tag}` }).select("id").single())!.id;
      letter = ok(await guest.from("documents").insert({ template_id: shared, title: "Mine", content: { type: "doc", content: [] } } as never).select("id").single())!.id;
      const { context } = ok(await guest.from("documents").update({ club_id: club, department_id: dept }).eq("id", letter).select("context").single())!;
      expect(context).toMatchObject({ club: { name: `C ${tag}` }, department: { name: `T ${tag}` } });
      expect(ok(await guest.from("institution").select("id"))).toHaveLength(1);
      ok(await admin.from("documents").update({ club_id: null }).eq("id", letter).select("id")); ok(await admin.from("clubs").delete().eq("id", club).select("id"));
    });
    it("sees nobody's letters, nobody's details and no approval routes", async () => {
      expect(ok(await guest.from("profiles").select("id"))).toEqual([{ id: ids.guest }]);
      expect(ok(await guest.from("documents").select("id"))).toEqual([{ id: letter }]);
      for (const x of ["people", "approval_chains", "approvals", "document_versions", "signed_copies", "document_files"] as const) expect((await guest.from(x).select("*")).data ?? []).toEqual([]);
      expect(ok(await guest.from("assets").select("id").in("kind", ["photo", "signature"]))).toEqual([]);
      expect((await as.student.from("documents").select("id").eq("id", letter)).data).toEqual([]);
    });
    it("can't send for approval, promote themselves, use up the AI help or fill the database", async () => {
      expect((await guest.rpc("submit_document", { p_document: letter })).error).not.toBeNull();
      expect((await admin.from("documents").select("status").eq("id", letter).single()).data).toEqual({ status: "draft" });
      await guest.from("profiles").update({ role: "super_admin" } as never).eq("id", ids.guest);
      expect((await guest.rpc("set_profile_access", { p_id: ids.guest, p_role: "super_admin", p_department_id: null as never, p_club_id: null as never, p_active: true })).error).not.toBeNull();
      expect((await admin.from("profiles").select("role").eq("id", ids.guest).single()).data).toEqual({ role: "member" });
      const turns = [];
      for (let i = 0; i < 21; i++) turns.push((await guest.rpc("take_ai_turn", { p_daily_limit: 50 })).data);
      expect(turns).toEqual([...Array(20).fill(true), false]);
      const one = { template_id: shared, title: "More", content: { type: "doc", content: [] } };
      expect((await guest.from("documents").insert(Array.from({ length: 49 }, () => one) as never)).error).toBeNull();
      expect((await guest.from("documents").insert(one as never)).error?.message).toContain("50 letters");
    });
  });
  it("shows nothing to someone who isn't signed in", async () => {
    const anon = createClient<Database>(url, pub);
    for (const t of ["documents", "people", "profiles", "institution", "templates", "assets"] as const) expect((await anon.from(t).select("*")).data ?? []).toEqual([]);
  });
  it("won't let people promote themselves", async () => {
    expect((await as.student.from("profiles").update({ role: "super_admin" }).eq("id", ids.student)).error).not.toBeNull();
    expect((await as.boss.rpc("set_profile_access", { p_id: ids.boss, p_role: "super_admin", p_department_id: dept, p_club_id: null as never, p_active: true })).error).not.toBeNull();
    expect((await as.student.from("people").insert({ name: "Me", designation: "Principal", category: "principal" })).error).not.toBeNull();
  });
  it("keeps drafts private, and their status and reference out of reach", async () => {
    for (const who of ["mate", "hod", "boss", "root"]) expect((await as[who].from("documents").select("id").eq("id", doc)).data).toEqual([]);
    expect((await as.student.from("documents").update({ status: "issued" } as never).eq("id", doc)).error).not.toBeNull();
    expect((await as.student.from("documents").update({ context: { institution: { name: "Fake" } } } as never).eq("id", doc)).error).not.toBeNull();
    expect((await as.mate.from("documents").update({ title: "Mine now" }).eq("id", doc).select("id")).data).toEqual([]);
    expect((await as.student.from("documents").update({ department_id: other }).eq("id", doc)).error?.message).toContain("your own department");
  });
  it("won't send a letter with a blank in it", async () => {
    expect((await as.student.rpc("submit_document", { p_document: doc })).error?.message).toContain('Fill in "Reason"');
    ok(await as.student.from("documents").update({ field_values: { why: "Family function" } }).eq("id", doc).select("id"));
    ok(await as.student.rpc("submit_document", { p_document: doc }));
    expect((await status()).status).toBe("submitted");
    expect((await as.student.from("documents").update({ title: "Changed" }).eq("id", doc).select("id")).data).toEqual([]);
  });
  it("fixes the list of copies once it is sent, and keeps signed copies to those who may see the letter", async () => {
    const list = { keys: ["why"], rows: [["one"], ["two"]] };
    const id = ok(await as.student.from("documents").insert({ template_id: template, title: "Many", content: { type: "doc", content: [] }, field_values: { why: "one" }, copies: list } as never).select("id").single())!.id;
    expect((await as.student.from("documents").update({ copies: { keys: ["why"], rows: [] } }).eq("id", id)).error).not.toBeNull();
    ok(await admin.from("signed_copies").insert({ document_id: id, path: `${id}/signed/x.pdf`, name: "Scan" }).select("id"));
    expect((await as.student.from("signed_copies").insert({ document_id: id, path: `${doc}/other.jpg`, name: "Mine" })).error).not.toBeNull();
    const sees = async (who: string) => (await as[who].from("signed_copies").select("id").eq("document_id", id)).data!.length;
    expect([await sees("student"), await sees("hod"), await sees("mate")]).toEqual([1, 0, 0]);
    ok(await as.student.rpc("submit_document", { p_document: id }) as never);
    expect([await sees("student"), await sees("hod"), await sees("mate")]).toEqual([1, 1, 0]);
    expect((await as.student.from("documents").update({ copies: null }).eq("id", id).select("id")).data).toEqual([]);
    expect((await admin.from("documents").select("copies").eq("id", id).single()).data!.copies).toEqual(list);
  });
  it("asks each reviewer in turn", async () => {
    expect((await as.wrong.from("documents").select("id").eq("id", doc)).data).toEqual([]);
    for (const who of ["wrong", "boss", "student", "mate"]) expect((await decide(who, true)).error).not.toBeNull();
    expect((await decide("hod", false)).error?.message).toContain("what needs to change");
    ok(await decide("hod", false, "Add the dates"));
    expect((await status()).status).toBe("rejected");
    ok(await as.student.rpc("submit_document", { p_document: doc }));
    ok(await decide("hod", true));
    expect((await decide("hod", true)).error).not.toBeNull();
    expect((await as.boss.rpc("my_reviews")).data?.map((d) => d.id)).toContain(doc);
    ok(await decide("boss", true));
    expect((await status()).status).toBe("approved");
  });
  it("gives each issued letter its own number, once", async () => {
    expect((await as.student.rpc("issue_document", { p_document: doc })).error).not.toBeNull();
    const ref = ok(await as.hod.rpc("issue_document", { p_document: doc }));
    expect(ref).toContain(`T${tag}`);
    expect((await as.hod.rpc("issue_document", { p_document: doc })).error).not.toBeNull();
    const events = ok(await as.student.from("document_events").select("action").eq("document_id", doc).order("id"))!.map((e) => e.action);
    expect(events).toEqual(["created", "submitted", "rejected", "submitted", "step_approved", "step_approved", "approved", "issued"]);
    expect((await as.student.from("document_events").delete().eq("document_id", doc)).error).not.toBeNull();
  });
  it("marks a decision made in someone else's place", async () => {
    const id = ok(await as.student.from("documents").insert({ template_id: template, title: "Two", content: { type: "doc", content: [] }, field_values: { why: "x" } } as never).select("id").single())!.id;
    ok(await as.student.rpc("submit_document", { p_document: id }));
    ok(await as.root.rpc("decide_document", { p_document: id, p_approve: true, p_comment: "" }));
    expect((await as.student.from("approvals").select("override").eq("document_id", id).eq("status", "approved").single()).data?.override).toBe(true);
  });
  it("says when a route has no one on it yet", async () => {
    ok(await admin.from("profiles").update({ active: false }).eq("id", ids.boss).select("id"));
    const id = ok(await as.student.from("documents").insert({ template_id: template, title: "Three", content: { type: "doc", content: [] } } as never).select("id").single())!.id;
    expect((await as.student.rpc("document_abilities", { p_document: id })).data).toMatchObject({ edit: true, unstaffed: "Principal" });
  });
  it("keeps what is remembered to the writer alone", async () => {
    const mine = ok(await as.student.from("memories").insert({ fact: "Likes short letters." }).select("id").single())!.id;
    expect((await as.student.from("memories").insert({ fact: "likes short letters." })).error?.code).toBe("23505");
    expect((await as.student.from("memories").insert({ fact: "Planted on someone else.", profile_id: ids.mate })).error).not.toBeNull();
    for (const who of ["mate", "hod", "root"]) { expect((await as[who].from("memories").select("id")).data).toEqual([]); await as[who].from("memories").delete().eq("id", mine); }
    expect((await as.student.from("memories").select("fact")).data).toEqual([{ fact: "Likes short letters." }]);
    ok(await as.student.from("memories").delete().eq("id", mine).select("id"));
  });
  it("lets only the writer share a link to a letter, and turn it off", async () => {
    const id = ok(await as.student.from("documents").insert({ template_id: template, title: "Shared", content: { type: "doc", content: [] } } as never).select("id").single())!.id;
    for (const who of ["mate", "hod", "root"]) expect((await as[who].from("proof_links").insert({ document_id: id })).error).not.toBeNull();
    const { key } = ok(await as.student.from("proof_links").insert({ document_id: id }).select("key").single())!;
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect((await as.student.from("proof_links").update({ expires_at: "2099-01-01" }).eq("document_id", id)).error).not.toBeNull();
    for (const who of ["mate", "hod", "root"]) { expect((await as[who].from("proof_links").select("key")).data).toEqual([]); await as[who].from("proof_links").delete().eq("document_id", id); }
    ok(await as.student.from("proof_links").delete().eq("document_id", id).select("key"));
    expect((await admin.from("proof_links").select("key").eq("document_id", id)).data).toEqual([]);
  });
  it("keeps an event, its budget and its students to the person who made it", async () => {
    const id = ok(await as.student.from("events").insert({ name: `E ${tag}`, starts_on: "2027-01-12" }).select("id").single())!.id;
    expect((await as.mate.from("events").insert({ name: "Planted", owner_id: ids.student })).error).not.toBeNull();
    for (const who of ["mate", "hod", "root"]) { expect((await as[who].from("events").select("id").eq("id", id)).data).toEqual([]); await as[who].from("events").update({ name: "Changed" }).eq("id", id); await as[who].from("events").delete().eq("id", id); }
    expect(ok(await as.student.from("events").select("name").eq("id", id).single())!.name).toBe(`E ${tag}`);
    const paper = (who: string) => as[who].from("documents").insert({ template_id: template, title: "Paper", event_id: id, paper: "letter", content: { type: "doc", content: [] } } as never).select("id").single();
    expect((await paper("mate")).error).not.toBeNull();
    const doc = ok(await paper("student"))!.id;
    expect((await paper("student")).error?.code).toBe("23505");
    ok(await as.student.from("events").delete().eq("id", id).select("id"));
    expect(ok(await as.student.from("documents").select("event_id").eq("id", doc).single())!.event_id).toBeNull();
  });
  it("lets only staff and the club's own head give certificates, and nobody forge or read another's", async () => {
    const club = ok(await admin.from("clubs").insert({ name: `C ${tag}`, code: `C${tag}` }).select("id").single())!.id, people = [{ name: "Asha", roll: "1" }, { name: "Asha", roll: "2" }, { name: "asha", roll: "1" }];
    const event = async (who: string, club_id: string | null) => ok(await as[who].from("events").insert({ name: `G ${tag}`, starts_on: "2027-01-12", club_id }).select("id").single())!.id;
    const give = (who: string, id: string, list: unknown = people) => as[who].rpc("give_certificates", { p_event: id, p_kind: "participation", p_award: "", p_people: list as never });
    const mine = await event("hod", club);
    expect((await give("student", await event("student", club))).error).not.toBeNull();
    expect((await give("student", mine)).error).not.toBeNull();
    expect(ok(await give("hod", mine))).toBe(2); expect(ok(await give("hod", mine))).toBe(0); // The same person twice is one person.
    for (const bad of [[], {}, [{ name: "" }], [{ roll: "1" }], "x"]) expect((await give("hod", mine, bad)).error).not.toBeNull();
    ok(await admin.from("profiles").update({ role: "club_head", club_id: club }).eq("id", ids.mate).select("id"));
    expect(ok(await give("mate", await event("mate", club)))).toBe(2); expect((await give("mate", await event("mate", null))).error).not.toBeNull();
    const list = ok(await as.hod.from("certificates").select("id, code, given_by").eq("event_id", mine))!;
    expect(list).toHaveLength(2); expect(list[0].given_by).toBe("hod");
    expect((await as.hod.from("certificates").insert({ code: "AAAAAAAAAAAA", name: "x" } as never)).error).not.toBeNull();
    expect((await as.hod.from("certificates").update({ name: "Someone" }).eq("id", list[0].id)).error).not.toBeNull();
    for (const who of ["student", "mate", "root"]) { expect((await as[who].from("certificates").select("id").eq("event_id", mine)).data).toEqual([]); await as[who].from("certificates").update({ taken_back: true }).eq("id", list[0].id); }
    expect((await createClient<Database>(url, pub).from("certificates").select("id")).error).not.toBeNull();
    expect((await admin.from("certificates").select("taken_back").eq("id", list[0].id).single()).data!.taken_back).toBe(false);
    ok(await as.hod.from("certificates").update({ taken_back: true }).eq("id", list[0].id).select("id")); expect(ok(await give("hod", mine))).toBe(1);
    // The record: the club's head and the office see every event of the club, without its students. Others see their own.
    const seen = async (who: string) => ok(await as[who].rpc("events_between", { p_club: club, p_from: "2026-06-01", p_to: "2027-05-31" }))!;
    expect((await seen("mate")).length).toBe(3); expect((await seen("root")).length).toBe(3); expect((await seen("hod")).map((e) => e.id)).toEqual([mine]); expect((await seen("student")).length).toBe(1); expect((await seen("wrong")).length).toBe(0);
    expect(Object.keys((await seen("root"))[0])).not.toContain("students");
    expect((await createClient<Database>(url, pub).rpc("events_between", { p_club: club, p_from: "2026-06-01", p_to: "2027-05-31" })).error).not.toBeNull();
    // A design belongs to whoever added it, and only the server adds one.
    const design = ok(await admin.from("certificate_designs").insert({ owner_id: ids.hod, name: "D", path: "x", width: 297, height: 210 }).select("id").single())!.id;
    expect((await as.hod.from("certificate_designs").insert({ name: "D", path: "x", width: 297, height: 210 } as never)).error).not.toBeNull(); expect((await as.hod.from("certificate_designs").update({ path: "y" }).eq("id", design)).error).not.toBeNull(); expect((await as.mate.from("certificate_designs").select("id")).data).toEqual([]);
    ok(await as.hod.from("events").delete().eq("id", mine).select("id"));
    expect((await admin.from("certificates").select("event_id, event_name").eq("id", list[1].id).single()).data).toEqual({ event_id: null, event_name: `G ${tag}` });
    await admin.from("certificates").delete().eq("event_name", `G ${tag}`); await admin.from("events").delete().eq("club_id", club); ok(await admin.from("profiles").update({ role: "student", club_id: null }).eq("id", ids.mate).select("id")); await admin.from("clubs").delete().eq("id", club);
  });
  it("keeps an attendance list to its organiser, counts people once, and shows the door's secret to nobody", async () => {
    const event = async (who: string) => ok(await as[who].from("events").insert({ name: `W ${tag}`, starts_on: "2027-02-01" }).select("id").single())!.id;
    const id = await event("hod"), theirs = await event("student"), add = (who: string, event_id: string, roll: string, day = "2027-02-01") => as[who].from("attendance").insert({ event_id, name: "Asha", roll, day });
    const count = async () => (await admin.from("events").select("attended").eq("id", id).single()).data!.attended;
    expect((await add("hod", id, "AB1")).error).toBeNull(); expect((await add("hod", id, "ab1")).error?.code).toBe("23505"); expect((await add("hod", id, "ab1", "2027-02-02")).error).toBeNull(); expect((await add("hod", id, "AB2")).error).toBeNull(); expect(await count()).toBe(2);
    expect((await add("mate", id, "AB3")).error).not.toBeNull(); expect((await add("root", id, "AB3")).error).not.toBeNull(); expect((await add("student", theirs, "AB3")).error).not.toBeNull(); // A student doesn't take attendance, even at their own event.
    for (const who of ["mate", "root", "student"]) { expect((await as[who].from("attendance").select("id").eq("event_id", id)).data).toEqual([]); expect((await as[who].from("attendance").delete().eq("event_id", id).select("id")).data).toEqual([]); }
    expect((await as.hod.from("attendance").select("pass").eq("event_id", id)).error).not.toBeNull(); expect((await as.hod.from("attendance").update({ name: "X" } as never).eq("event_id", id)).error).not.toBeNull();
    ok(await admin.from("event_doors").insert({ event_id: id, open_until: new Date().toISOString() }).select("code"));
    const out = createClient<Database>(url, pub); for (const c of [out, as.hod, as.student]) expect((await c.from("event_doors").select("secret")).error).not.toBeNull();
    expect((await out.from("attendance").select("id")).error).not.toBeNull(); expect((await out.from("attendance").insert({ event_id: id, name: "X", roll: "X1" })).error).not.toBeNull();
    ok(await as.hod.from("attendance").delete().eq("event_id", id).select("id")); expect(await count()).toBeNull();
    ok(await admin.from("events").delete().in("id", [id, theirs]).select("id"));
  });
  it("lets a Super Admin read everyone's drafts once their writer has been told, and nobody else", async () => {
    const mine = ok(await as.mate.from("documents").insert({ template_id: template, title: "Quiet", content: { type: "doc", content: [] } } as never).select("id").single())!.id;
    const seen = async (who: string) => (await as[who].from("documents").select("id").eq("id", mine)).data?.length, row = async () => ok(await as.root.rpc("everyone"))!.find((p) => p.id === ids.mate)!;
    expect(await seen("root")).toBe(0); expect(await row()).toMatchObject({ letters: 1, drafts: 1, hidden: 1 });
    expect((await as.root.from("profiles").update({ told_at: new Date().toISOString() } as never).eq("id", ids.mate).select("id")).data ?? []).toEqual([]);
    ok(await as.mate.rpc("told_about_admin")); ok(await as.mate.rpc("save_version", { p_document: mine }));
    expect(await seen("root")).toBe(1); expect(await row()).toMatchObject({ letters: 1, drafts: 1, hidden: 0 });
    expect((await as.root.from("document_versions").select("id").eq("document_id", mine)).data?.length).toBeGreaterThan(0);
    for (const who of ["boss", "hod", "student", "wrong"]) { expect(await seen(who)).toBe(0); expect((await as[who].rpc("everyone")).error?.message).toContain("Only a Super Admin"); }
    // To read, and no more.
    expect(ok(await as.root.rpc("document_abilities", { p_document: mine }))).toMatchObject({ edit: false, review: false, override: false, issue: false, withdraw: false });
    expect((await as.root.from("documents").update({ title: "Mine now" }).eq("id", mine).select("id")).data ?? []).toEqual([]); expect((await as.root.from("documents").delete().eq("id", mine).select("id")).data ?? []).toEqual([]);
    expect((await as.root.rpc("submit_document", { p_document: mine })).error).not.toBeNull(); expect((await as.root.from("proof_links").insert({ document_id: mine } as never)).error).not.toBeNull();
    expect((await admin.from("documents").select("title").eq("id", mine).single()).data).toEqual({ title: "Quiet" });
    const out = createClient<Database>(url, pub); expect((await out.rpc("everyone")).error).not.toBeNull(); expect((await out.rpc("told_about_admin")).error).not.toBeNull();
    ok(await admin.from("documents").delete().eq("id", mine).select("id"));
  });
  it("shows the calendar to the college, and not to people who joined by themselves", async () => {
    const id = ok(await as.hod.from("events").insert({ name: `K ${tag}`, starts_on: "2031-03-30", ends_on: "2031-04-02", venue: "Hall", about: "private" }).select("id").single())!.id;
    const seen = async (c: Db, from = "2031-04-01", to = "2031-04-30") => ((await c.rpc("calendar_between", { p_from: from, p_to: to })).data ?? []).filter((e) => e.id === id);
    const [there] = await seen(as.student); expect(there).toMatchObject({ mine: false, written_by: "hod", venue: "Hall" }); expect(Object.keys(there)).not.toContain("about");
    expect(await seen(as.student, "2031-04-03")).toEqual([]);
    ok(await admin.from("profiles").update({ role: "member" }).eq("id", ids.mate).select("id")); expect(await seen(as.mate)).toEqual([]);
    ok(await as.hod.from("events").update({ on_calendar: false }).eq("id", id).select("id")); expect(await seen(as.root)).toEqual([]); expect(await seen(as.hod)).toHaveLength(1);
    expect((await createClient<Database>(url, pub).rpc("calendar_between", { p_from: "2031-04-01", p_to: "2031-04-30" })).error).not.toBeNull();
    ok(await admin.from("profiles").update({ role: "student" }).eq("id", ids.mate).select("id")); ok(await admin.from("events").delete().eq("id", id).select("id"));
  });
  it("lets only a Super Admin hand over a club, with its events, and leaves the letters with their writer", async () => {
    const [club, far] = ok(await admin.from("clubs").insert([{ name: `H ${tag}`, code: `H${tag}` }, { name: `J ${tag}`, code: `J${tag}` }]).select("id"))!.map((c) => c.id);
    ok(await admin.from("profiles").update({ role: "club_head", club_id: club }).eq("id", ids.student).select("id"));
    const event = async (club_id: string | null) => ok(await as.student.from("events").insert({ name: `H ${tag}`, starts_on: "2027-02-01", club_id }).select("id").single())!.id, [one, own] = [await event(club), await event(null)];
    ok(await as.student.rpc("give_certificates", { p_event: one, p_kind: "participation", p_award: "", p_people: [{ name: "Asha" }] })); expect((await as.student.from("attendance").insert({ event_id: one, name: "Asha", roll: "AB1" })).error).toBeNull();
    const both = ok(await admin.from("certificate_designs").insert([{ owner_id: ids.student, name: "Goes", path: "x", width: 297, height: 210 }, { owner_id: ids.student, name: "Stays", path: "y", width: 297, height: 210 }]).select("id, name"))!, goes = both.find((d) => d.name === "Goes")!.id;
    ok(await admin.from("events").update({ design_id: goes }).eq("id", one).select("id"));
    const paper = async (name: "letter" | "budget") => ok(await as.student.from("documents").insert({ template_id: template, event_id: one, paper: name, title: name, club_id: club, content: { type: "doc", content: [{ type: "paragraph" }] } } as never).select("id").single())!.id, [draft, done] = [await paper("letter"), await paper("budget")];
    ok(await admin.from("documents").update({ status: "approved" }).eq("id", done).select("id"));
    const pass = (who: string, from: string, to: string, c = club) => as[who].rpc("hand_over_club", { p_club: c, p_from: ids[from], p_to: ids[to] });
    for (const who of ["student", "mate", "hod", "boss"]) expect((await pass(who, "student", "mate")).error).not.toBeNull();
    expect((await pass("root", "student", "student")).error).not.toBeNull();
    ok(await admin.from("profiles").update({ role: "club_head", club_id: far }).eq("id", ids.mate).select("id")); expect((await pass("root", "student", "mate")).error?.message).toContain("already heads another club");
    ok(await admin.from("profiles").update({ role: "student", club_id: null }).eq("id", ids.mate).select("id"));
    expect(ok(await pass("root", "student", "mate"))).toBe(1);
    const who = async (k: string) => (await admin.from("profiles").select("role, club_id").eq("id", ids[k]).single()).data; expect(await who("mate")).toEqual({ role: "club_head", club_id: club }); expect(await who("student")).toEqual({ role: "student", club_id: null });
    expect((await as.mate.from("events").select("id, design_id").in("id", [one, own])).data).toEqual([{ id: one, design_id: goes }]); expect((await as.student.from("events").select("id").in("id", [one, own])).data).toEqual([{ id: own }]);
    for (const t of ["certificates", "attendance"] as const) { expect((await as.mate.from(t).select("id").eq("event_id", one)).data).toHaveLength(1); expect((await as.student.from(t).select("id").eq("event_id", one)).data).toEqual([]); }
    expect((await as.student.from("certificate_designs").select("name")).data).toEqual([{ name: "Stays" }]);
    expect((await as.student.from("documents").select("id, event_id, paper").in("id", [draft, done]).order("title", { ascending: false })).data).toEqual([{ id: draft, event_id: null, paper: null }, { id: done, event_id: one, paper: "budget" }]);
    expect((await as.mate.from("documents").select("id").in("id", [draft, done])).data).toEqual([{ id: done }]); expect((await as.mate.from("documents").insert({ template_id: template, event_id: one, paper: "letter", title: "New", content: { type: "doc", content: [{ type: "paragraph" }] } } as never).select("id")).error).toBeNull();
    await admin.from("documents").delete().in("title", ["letter", "budget", "New"]).eq("template_id", template); await admin.from("certificates").delete().eq("event_name", `H ${tag}`); await admin.from("certificate_designs").delete().in("id", both.map((d) => d.id)); await admin.from("events").delete().in("id", [one, own]); ok(await admin.from("profiles").update({ role: "student", club_id: null }).eq("id", ids.mate).select("id")); await admin.from("clubs").delete().in("id", [club, far]);
  });
  it("tells only the server whose turn it is, and leaves out those who turned emails off", async () => {
    const id = ok(await as.student.from("documents").insert({ template_id: template, title: "Mail", field_values: { why: "A family function" }, content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "field", attrs: { key: "why" } }] }] } } as never).select("id").single())!.id;
    ok(await admin.from("profiles").update({ active: true }).eq("id", ids.boss).select("id"));
    ok(await as.student.rpc("submit_document", { p_document: id } as never));
    ok(await admin.from("profiles").update({ active: false }).eq("id", ids.boss).select("id"));
    for (const who of ["student", "hod", "root"]) expect((await as[who].rpc("waiting_on", { p_document: id })).error).not.toBeNull();
    const who = async () => ok(await admin.rpc("waiting_on", { p_document: id }))!.map((x) => x.full_name);
    expect(await who()).toEqual(["hod"]);
    ok(await as.hod.rpc("set_mail_alerts", { p_on: false }));
    expect(await who()).toEqual([]);
    ok(await as.hod.rpc("set_mail_alerts", { p_on: true }));
  });
  it("shuts out a closed account straight away", async () => {
    expect((await as.boss.from("documents").select("id")).data).toEqual([]);
  });
});
