"use client";
import { useState } from "react";
import { Figure } from "./figure";
import { cn } from "@/lib/utils";

/** What they say when you keep prodding them. */
const MORE = {
  student: ["I brought a pen.", "Is it due today?", "Attendance counts, right?", "That tickles."],
  hod: ["Where's the date?", "One more draft.", "Margins matter.", "I'm working, you know."],
  principal: ["Who booked the hall?", "Carry on.", "Nice letterhead.", "Yes, yes, approved."],
  club: ["We need posters.", "Who has the mic?", "Snacks are sorted.", "Again! Again!"],
} as const;

/** One of the small people, who hops and says something when you point at them, and something else each time you tap. */
export function Person({ says, className, late = 0, ...figure }: React.ComponentProps<typeof Figure> & { says: string; late?: number }) {
  const [n, setN] = useState(0), lines = [says, ...MORE[figure.who]];
  return (
    <span aria-hidden onClick={() => setN(n + 1)} className={cn("person relative block cursor-pointer select-none", className)}>
      <span className="person-says pointer-events-none absolute -top-1 left-1/2 z-20 w-max max-w-36 rounded-control border-[2.5px] border-night bg-white px-2.5 py-1 text-center text-sm font-bold leading-tight text-night">{lines[n % lines.length]}</span>
      <span className="rise block" style={{ animationDelay: `${late}ms` }}><span key={n} className={cn("person-hop block", n > 0 && "hopped")}><Figure {...figure} className="block w-full" /></span></span>
    </span>
  );
}
