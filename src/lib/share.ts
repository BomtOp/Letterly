"use client";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";

const canShare = () => { try { return !!navigator.canShare?.({ files: [new File(["x"], "x.pdf", { type: "application/pdf" })] }); } catch { return false; } };
/** Whether this device can hand a PDF to WhatsApp, Mail and the like. */
export const useCanShare = () => useSyncExternalStore(() => () => {}, canShare, () => false);

const name = (r: Response) => decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "document.pdf");
export async function fetchFile(id: string, kind: "pdf" | "docx"): Promise<File> {
  const r = await fetch(`/api/documents/${id}/${kind}`);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || "The download didn't work. Try again.");
  return new File([await r.blob()], name(r), { type: kind === "pdf" ? "application/pdf" : r.headers.get("content-type") ?? "" });
}
export async function sharePdf(id: string): Promise<void> {
  const wait = toast.loading("Getting the PDF ready");
  try {
    const file = await fetchFile(id, "pdf");
    toast.dismiss(wait);
    const give = () => navigator.share({ files: [file], title: file.name.replace(/\.pdf$/, "") });
    await give().catch((e: DOMException) => {
      if (e.name === "AbortError") return; // Closed without choosing anyone.
      // The device only shares straight after a tap, and making the PDF can take longer than that.
      toast("The PDF is ready", { duration: 30_000, action: { label: "Share", onClick: () => void give().catch(() => {}) } });
    });
  } catch (e) { toast.error((e instanceof Error && e.message) || "The PDF couldn't be shared. Try again.", { id: wait }); }
}
