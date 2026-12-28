import type { Maker } from "@/lib/maker";
import { cn } from "@/lib/utils";

export type Backing = Pick<Maker, "club" | "department">;
/** The two logos letterly is made for, side by side. `className` sets how tall they are. */
export const Backers = ({ of, className, plain }: { of: Backing | null; className?: string; plain?: boolean }) => of && (of.club || of.department) && (
  <span className={cn("inline-flex w-fit shrink-0 items-center gap-2.5", plain ? "dark:rounded-[10px] dark:bg-white dark:px-1.5 dark:py-1" : "day rounded-control border-2 border-ink bg-surface px-2.5 py-1.5", className)}>
    {of.club && <img src={of.club} alt="Byte Club" className="h-full w-auto object-contain" />}{of.department && <img src={of.department} alt="Department of CSE" className="h-full w-auto object-contain" />}
  </span>
);
