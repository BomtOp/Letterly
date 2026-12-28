/** Who may do what, checked against a real local database: `npx supabase start`, then `npm test`. */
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
    doc = ok(await as.student.from("documents").insert({ template_id: template, title: "Leave", content: { type: "doc", content: [] } } as never).select("id").single())!.id;
  });
  afterAll(async () => {
    await admin.from("documents").delete().eq("template_id", template); await admin.from("templates").delete().eq("id", template); await admin.from("approval_chains").delete().eq("id", chain);
    for (const id of Object.values(ids)) await admin.auth.admin.deleteUser(id);
    await admin.from("departments").delete().in("id", [dept, other]);
  });
  const status = async () => (await admin.from("documents").select("status, ref_no").eq("id", doc).single()).data!;
  const decide = (who: string, yes: boolean, note = "") => as[who].rpc("decide_document", { p_document: doc, p_approve: yes, p_comment: note });

  it("lets nobody sign themselves up", async () => {
    const r = await createClient(url, pub).auth.signUp({ email: `x-${tag}@test.example`, password: "test-password-1", options: { data: { added: "yes", role: "super_admin" } } });
    expect(r.error).not.toBeNull(); // Supabase hides the database's reason, so check that no account came of it.
    expect((await admin.from("profiles").select("id").ilike("email", `x-${tag}@test.example`)).data).toEqual([]);
  });
  it("lets two clubs share a letter, but never writes for a club on its own that isn't yours", async () => {
    const clubs = ok(await admin.from("clubs").insert([{ name: `A ${tag}`, code: `A${tag}` }, { name: `B ${tag}`, code: `B${tag}` }]).select("id"))!.map((c) => c.id);
    ok(await admin.from("profiles").update({ club_id: clubs[0] }).eq("id", ids.student).select("id"));
    const set = async (p: { club_id?: string | null; club2_id?: string | null }) => ok(await as.student.from("documents").update(p).eq("id", doc).select("club2_id, context").single())!;
    expect((await set({ club2_id: clubs[1] })).club2_id).toBeNull();
    const both = await set({ club_id: clubs[0], club2_id: clubs[1] });
    expect(both.context).toMatchObject({ club: { name: `A ${tag}` }, club2: { name: `B ${tag}` } });
    expect((await as.student.from("documents").update({ club_id: clubs[1] }).eq("id", doc)).error).not.toBeNull();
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
  it("shuts out a closed account straight away", async () => {
    expect((await as.boss.from("documents").select("id")).data).toEqual([]);
  });
});
