"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Toggle } from "./ui/bits";
import { setMailAlerts } from "@/lib/actions/account";

export function MailSwitch({ on: start }: { on: boolean }) {
  const [on, setOn] = useState(start);
  const set = async (next: boolean) => { setOn(next); const r = await setMailAlerts({ on: next }).catch(() => null); if (!r?.ok) { setOn(!next); toast.error(r?.error ?? "That didn't save. Try again."); } };
  return <><Toggle label="Email me about approvals" checked={on} onChange={(v) => void set(v)} /><p className="mt-1 text-sm text-mute">When a letter is waiting for you, and when one of yours is approved or needs changes.</p></>;
}
