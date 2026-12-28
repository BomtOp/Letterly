"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Thumb } from "./page-view";
import { createDocument } from "@/lib/actions/documents";
import type { DocumentData } from "@/engine/types";
import { cn } from "@/lib/utils";

/** A real page from the college's own letterhead. Press it and it becomes a draft. */
export function StartCard({ id, name, description, data, children }: { id: string; name: string; description?: string; data: DocumentData; children?: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    const r = await createDocument({ template_id: id });
    if (r.ok) router.push(`/documents/${r.data}`);
    else { toast.error(r.error); setBusy(false); }
  };
  const wide = data.layout.orientation === "landscape";
  return (
    <div className="group relative">
      <button onClick={start} disabled={busy} className="block w-full text-left">
        <span className="relative block aspect-[4/3.6] overflow-hidden rounded-[18px] border-[2.5px] border-ink bg-(--tint,var(--sand)) px-[13%] pt-[9%] shadow-press transition-transform duration-90 group-active:translate-1 group-active:shadow-none">
          <span className={cn("block origin-bottom outline-2 outline-ink transition-transform duration-200 ease-out-quick group-hover:-translate-y-2 group-hover:-rotate-1", wide && "mt-[16%]")}><Thumb data={data} /></span>
          {busy && <span className="absolute inset-0 grid place-items-center bg-surface/70"><LoaderCircle className="size-6 animate-spin" /></span>}
        </span>
        <span className="mt-3.5 block pr-8 font-bold leading-snug">{name}</span>
        {description && <span className="mt-0.5 line-clamp-2 block text-sm text-mute">{description}</span>}
      </button>
      {children}
    </div>
  );
}
