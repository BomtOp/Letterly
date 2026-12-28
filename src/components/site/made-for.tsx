import { Backers, type Backing } from "../backers";

/** Who letterly is for. */
export const MadeFor = ({ of }: { of: Backing | null }) => of && (of.club || of.department) && (
  <div className="border-t-[3px] border-ink bg-surface">
    <section className="flex flex-wrap items-center justify-center gap-x-8 gap-y-5 py-9 text-center sm:py-11">
      <p className="max-w-[34ch] text-balance text-lg font-bold leading-snug sm:text-left">Engineered in Next.js, TypeScript and PostgreSQL for Byte Club and the Department of CSE</p>
      <Backers of={of} plain className="h-16 gap-5 sm:h-20" />
    </section>
  </div>
);
