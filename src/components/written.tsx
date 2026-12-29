"use client";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** The words as they arrive. Only to look at: a screen reader hears that it is being written, and then the finished page, instead of every word twice. */
export function Written({ text, className }: { text: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight; }, [text]);
  if (!text) return null;
  return (
    <div aria-hidden className={cn("rounded-control border-2 border-ink bg-white text-[#1b1830]", className)}>
      <p className="border-b-2 border-[#1b1830]/15 px-3.5 py-1.5 text-[13px] font-bold">Being written. It is checked before it goes on your page.</p>
      <div ref={box} className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words px-3.5 py-3 font-[Tinos,serif] text-[15px] leading-relaxed">{text}</div>
    </div>
  );
}
