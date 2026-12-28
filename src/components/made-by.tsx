import type { Maker } from "@/lib/maker";
import { Backers } from "./backers";
import { cn } from "@/lib/utils";

/** Who made this, and who for. The small one, for the foot of a page. */
export const MadeBy = ({ maker, className }: { maker: Maker | null; className?: string }) => maker && (
  <div className={cn("flex w-fit flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-mute", className)}>
    <span className="tape !text-[17px] text-ink">Built by {maker.name}</span><span>for <b className="text-ink">Byte Club</b> and the <b className="text-ink">Department of CSE</b></span>
    <Backers of={maker} className="h-13" />
  </div>
);
