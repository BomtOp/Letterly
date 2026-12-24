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
        <span className="relative block aspect-[4/3.6] overflow-hidden rounded-[14px] border border-line bg-sunk px-[13%] pt-[9%] transition-colors duration-150 group-hover:border-line-strong">
          <span className={cn("block origin-bottom outline-1 outline-ink/25 transition-[transform,outline-color,box-shadow] duration-200 ease-out-quick group-hover:-translate-y-1.5 group-hover:shadow-[4px_4px_0_var(--ink)] group-hover:outline-2 group-hover:outline-ink", wide && "mt-[16%]")}><Thumb data={data} /></span>
          {busy && <span className="absolute inset-0 grid place-items-center bg-sunk/70"><LoaderCircle className="size-6 animate-spin" /></span>}
        </span>
        <span className="mt-2.5 block pr-8 font-semibold leading-snug">{name}</span>
        {description && <span className="mt-0.5 line-clamp-2 block text-sm text-mute">{description}</span>}
      </button>
      {children}
    </div>
  );
}
