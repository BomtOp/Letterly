"use client";
import { useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { Button } from "./ui/button";
import { toldAboutAdmin } from "@/lib/actions/account";

/** Says once that whoever runs letterly can open your letters. Being shown it is what counts; it stays up until it is closed or the page is left. */
export function Told() {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let at: ReturnType<typeof setTimeout> | undefined;
    const look = () => { clearTimeout(at); if (document.visibilityState === "visible") at = setTimeout(() => void toldAboutAdmin(), 3000); };
    look(); document.addEventListener("visibilitychange", look);
    return () => { clearTimeout(at); document.removeEventListener("visibilitychange", look); };
  }, []);
  if (!open) return null;
  return (
    <section aria-label="Who can open your letters" className="panel mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 !bg-field-say px-5 py-4">
      <Eye aria-hidden className="size-6 shrink-0 max-sm:hidden" />
      <p className="min-w-0 flex-1 basis-72 font-medium"><b>The Super Admin can now open your letters, drafts included.</b> They can read and download them, but not change them. Delete any draft you&rsquo;d rather not keep here.</p>
      <Button size="sm" onClick={() => { setOpen(false); void toldAboutAdmin(); }}>Got it</Button>
    </section>
  );
}
