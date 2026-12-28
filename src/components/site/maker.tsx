"use client";
import { useRef } from "react";
import { useInView } from "motion/react";
import { Figure } from "../figure";
import type { Maker } from "@/lib/maker";

/** The name lands letter by letter, once, when you reach it. */
const Letters = ({ text, from, className }: { text: string; from: number; className: string }) => (
  <span className={className}>{text.split(" ").map((w, i, all) => { const n = from + all.slice(0, i).join("").length; return <span key={i} className="mr-[0.24em] inline-block whitespace-nowrap last:mr-0">{[...w].map((c, k) => <span key={k} className="slam inline-block" style={{ "--i": n + k } as React.CSSProperties}>{c}</span>)}</span>; })}</span>
);
const Badge = ({ logo, name, className, i }: { logo: string | null; name: string; className: string; i: number }) => (
  <li className={`slam ${className}`} style={{ "--i": i } as React.CSSProperties}>
    <div className="panel day flex h-full items-center gap-4 p-4 transition-transform duration-200 ease-out-quick hover:-translate-y-1.5 hover:rotate-0 sm:gap-5 sm:p-5">
      {logo && <img src={logo} alt="" className="size-18 shrink-0 object-contain sm:size-24" />}<span className="font-loud text-[clamp(1.6rem,3vw,2.4rem)] leading-none tracking-[0.025em]">{name}</span>
    </div>
  </li>
);

export function MakerBand({ maker }: { maker: Maker }) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, amount: 0.35 });
  const [first, ...rest] = maker.name.split(" "), last = rest.join(" ");
  return (
    <div id="maker" ref={box} data-seen={seen} className="maker relative scroll-mt-16 overflow-hidden border-t-[3px] border-ink bg-field-ready">
      <div aria-hidden className="maker-rays absolute left-1/2 top-[44%] aspect-square w-[240vmax] -translate-x-1/2 -translate-y-1/2" />
      <section className="relative pb-20 pt-16 text-center sm:pb-28 sm:pt-24">
        <p className="tape mx-auto !text-[clamp(1.6rem,3.4vw,2.6rem)]">Built by</p>
        <h2 aria-label={maker.name} className="mt-6"><span aria-hidden className="block">
          <Letters text={first} from={0} className="shout maker-first block text-[clamp(7rem,25vw,19rem)] leading-[0.86]" />
          {last && <Letters text={last} from={first.length} className="shout mt-3 block text-[clamp(2.7rem,9.4vw,7.4rem)] leading-[0.95] sm:mt-5" />}
        </span></h2>
        {maker.about.length > 0 && <p className="mx-auto mt-7 max-w-[34ch] text-balance text-[clamp(1.125rem,2vw,1.5rem)] font-bold leading-snug">{maker.about.join(", ")}</p>}
        <div className="relative mx-auto mt-12 max-w-3xl text-left">
          <p className="mb-5 text-balance text-center text-[clamp(1.25rem,2.2vw,1.7rem)] font-extrabold leading-snug">Engineered in Next.js, TypeScript and PostgreSQL for</p>
          <ul className="grid gap-5 sm:grid-cols-2 sm:gap-7"><Badge i={14} logo={maker.club} name="Byte Club" className="-rotate-2" /><Badge i={18} logo={maker.department} name="Department of CSE" className="rotate-2" /></ul>
        </div>
        <Figure who="student" wave className="absolute -bottom-1 left-3 w-32 max-xl:hidden" /><Figure who="club" holding className="absolute -bottom-1 right-3 w-32 max-xl:hidden" />
      </section>
    </div>
  );
}
