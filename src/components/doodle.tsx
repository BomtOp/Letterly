import { Loose } from "./lively";
import { cn } from "@/lib/utils";

const INK = "#1B1830";
const PICTURES = {
  plane: <><path d="M4 34 74 6 52 66 35 47z" fill="#fff" /><path d="M74 6 35 47v18l9-10M4 34l31 13" fill="none" /><path d="M74 6 35 47v18z" fill="#27A8FF" /></>,
  pen: <g transform="rotate(38 40 40)"><path d="M31 6q9-7 18 0v44H31z" fill="#FF6FB1" /><path d="M31 18h18" /><path d="M31 50h18l-9 23z" fill="#FFE9BD" /><path d="m37 65 3 8 3-8z" fill={INK} /><path d="M49 10h6v22" fill="none" /></g>,
  clip: <path d="M26 24v30a14 14 0 0 0 28 0V20a10 10 0 0 0-20 0v32a5 5 0 0 0 10 0V26" fill="none" strokeWidth="6" stroke="#27A8FF" />,
  star: <path d="m40 5 10 22 24 3-18 16 5 24-21-12-21 12 5-24L6 30l24-3z" fill="#FFD23F" />,
  tick: <><circle cx="40" cy="40" r="32" fill="#27A8FF" /><path d="m25 41 11 11 20-23" fill="none" strokeWidth="7" stroke="#fff" /></>,
  spark: <path d="M40 4q4 30 36 36-32 6-36 36-4-30-36-36 32-6 36-36z" fill="#FF6FB1" />,
};

/** A hand-drawn thing in ink. Tap it, or pick it up and throw it: it comes back. `depth` is how far it drifts from the pointer. */
export function Doodle({ of, depth = 18, late = 0, className }: { of: keyof typeof PICTURES; depth?: number; late?: number; className?: string }) {
  return (
    <span aria-hidden data-depth={depth} className={cn("doodle absolute z-10 block", className)}>
      <span className="pop block" style={{ animationDelay: `${late}ms` }}><Loose>
        <svg viewBox="-3 -3 90 90" className="bob block w-full overflow-visible" style={{ animationDelay: `${-late * 7}ms` }} stroke={INK} strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">{PICTURES[of]}</svg>
      </Loose></span>
    </span>
  );
}
