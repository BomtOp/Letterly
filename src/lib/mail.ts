import "server-only";
import nodemailer from "nodemailer";
import { adminDb } from "./supabase/server";

/** Emails go out from the mailbox set here, a Gmail one unless it says otherwise. Without one nothing is sent, and nothing else changes. */
const box = () => {
  const user = process.env.MAIL_USER, pass = process.env.MAIL_PASSWORD?.replace(/\s+/g, "");
  return user && pass ? { user, pass, host: process.env.MAIL_HOST || "smtp.gmail.com", port: Number(process.env.MAIL_PORT) || 465, from: process.env.MAIL_FROM || user } : null;
};
export const mailReady = () => !!box();
const site = () => (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || "http://localhost:3000").replace(/\/$/, "");
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export type Letter = { to: string; name: string; subject: string; lines: string[]; quote?: string; button: string; path: string };
export function written({ name, lines, quote, button, path }: Letter) {
  const href = `${site()}${path}`, foot = "You can turn these emails off under Your details in letterly.", hello = name ? `Hello ${name},` : "Hello,";
  return {
    text: [hello, ...lines, ...(quote ? [`"${quote}"`] : []), `${button}: ${href}`, foot].join("\n\n"),
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#fff2da;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1b1830"><div style="max-width:520px;margin:0 auto;background:#ffffff;border:2px solid #1b1830;border-radius:16px;padding:26px"><p style="margin:0 0 16px;font-weight:bold;font-size:20px">letterly.</p>${[hello, ...lines].map((l) => `<p style="margin:0 0 14px">${esc(l)}</p>`).join("")}${quote ? `<p style="margin:0 0 14px;padding:12px 14px;background:#fff2da;border-radius:10px;white-space:pre-wrap">${esc(quote)}</p>` : ""}<p style="margin:22px 0"><a href="${esc(href)}" style="display:inline-block;background:#ff9330;color:#1b1830;border:2px solid #1b1830;border-radius:12px;padding:11px 20px;font-weight:bold;text-decoration:none">${esc(button)}</a></p><p style="margin:0;font-size:14px;color:#5b5670">${foot}</p></div></body></html>`,
  };
}
async function send(list: Letter[]) {
  const b = box();
  if (!b || !list.length) return;
  const post = nodemailer.createTransport({ host: b.host, port: b.port, secure: b.port === 465, requireTLS: b.port !== 465 && !/^(localhost|127\.)/.test(b.host), auth: { user: b.user, pass: b.pass }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
  for (const l of list) {
    // One that can't be delivered must not stop the others, or the approval itself.
    try { await post.sendMail({ from: { name: "letterly.", address: b.from }, to: l.to, subject: l.subject.replace(/\s+/g, " ").slice(0, 200), ...written(l) }); } catch (e) { console.error("mail:", e instanceof Error ? e.message.replace(/\S+@\S+/g, "(address)").slice(0, 200) : "failed"); }
  }
  post.close();
}
const about = async (id: string) => (await adminDb().from("documents").select("title, status, round, owner_id, owner:profiles!documents_owner_id_fkey(full_name, email, mail_alerts, active)").eq("id", id).single()).data;

const reviewers = async (id: string, title: string, writer: string): Promise<Letter[]> => ((await adminDb().rpc("waiting_on", { p_document: id })).data ?? []).map((p) => ({
  to: p.email, name: p.full_name, subject: `Waiting for you: ${title}`, lines: [`${writer || "Someone"} has sent "${title}" and it is your turn to review it.`], button: "Read it and decide", path: `/documents/${id}`,
}));
/** Never throws: it runs after the answer has gone out, and nobody is there to hear. */
const quietly = async (go: () => Promise<void>) => { try { if (mailReady()) await go(); } catch (e) { console.error("mail:", e instanceof Error ? e.message : e); } };

/** A letter has been sent for approval. Sent again within ten minutes, it doesn't fill the same inbox twice. */
export const tellReviewers = (id: string) => quietly(async () => {
  const [d, { count }] = await Promise.all([about(id), adminDb().from("document_events").select("id", { count: "exact", head: true }).eq("document_id", id).eq("action", "submitted").gt("at", new Date(Date.now() - 6e5).toISOString())]);
  if (d && (count ?? 0) <= 1) await send(await reviewers(id, d.title, d.owner?.full_name ?? ""));
});
/** Someone has decided: either the next person's turn has come, or the writer has their answer. */
export const tellAfterDecision = (id: string) => quietly(async () => {
  const d = await about(id);
  if (!d) return;
  if (d.status === "under_review") return send(await reviewers(id, d.title, d.owner?.full_name ?? ""));
  if (!d.owner?.email || !d.owner.mail_alerts || !d.owner.active || (d.status !== "approved" && d.status !== "rejected")) return;
  const yes = d.status === "approved", { data: last } = await adminDb().from("approvals").select("acted_by_name, comment").eq("document_id", id).eq("round", d.round).not("acted_at", "is", null).order("acted_at", { ascending: false }).limit(1).maybeSingle();
  await send([{ to: d.owner.email, name: d.owner.full_name, subject: yes ? `Approved: ${d.title}` : `Needs changes: ${d.title}`, lines: [yes ? `"${d.title}" has been approved${last?.acted_by_name ? ` by ${last.acted_by_name}` : ""}.` : `${last?.acted_by_name || "The reviewer"} has asked for changes to "${d.title}".`], quote: last?.comment || undefined, button: yes ? "Open it" : "Make the changes", path: `/documents/${id}` }]);
});
