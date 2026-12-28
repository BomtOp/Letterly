import { Figure } from "./figure";
import { cn } from "@/lib/utils";

/** One of the small people, who hops and says something when you point at them or tap them. */
export const Person = ({ says, className, late = 0, ...figure }: React.ComponentProps<typeof Figure> & { says: string; late?: number }) => (
  <span aria-hidden className={cn("person relative block select-none", className)}>
    <span className="person-says pointer-events-none absolute -top-1 left-1/2 z-20 w-max max-w-36 rounded-control border-[2.5px] border-night bg-white px-2.5 py-1 text-center text-sm font-bold leading-tight text-night">{says}</span>
    <span className="rise block" style={{ animationDelay: `${late}ms` }}><span className="person-hop block"><Figure {...figure} className="block w-full" /></span></span>
  </span>
);
