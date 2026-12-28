import "server-only";
import { adminDb } from "./supabase/server";

export type NotifyEvent = {
  type: "submitted" | "approved" | "rejected" | "issued" | "commented";
  documentId: string;
  title: string;
  refNo?: string | null;
  actor: string;
  detail?: string;
};

/** Fire-and-forget webhook / email notification. Never blocks or fails a user action. */
export async function notify(event: NotifyEvent): Promise<void> {
  try {
    const admin = adminDb();
    const { data: inst } = await admin.from("institution").select("name").single();
    const webhookUrl = process.env.NOTIFY_WEBHOOK_URL || (inst as unknown as { webhook_url?: string } | null)?.webhook_url;
    if (webhookUrl && /^https?:\/\//i.test(webhookUrl)) {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...event, organization: inst?.name ?? "", at: new Date().toISOString() }),
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    }
  } catch {
    // Notifications are best-effort.
  }
}
