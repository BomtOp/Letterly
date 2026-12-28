import { useId } from "react";
import type { Maker } from "@/lib/maker";
import { cn } from "@/lib/utils";

// The points of a comic burst, worked out once and rounded so the server and the browser draw the same one.
const BURST = Array.from({ length: 40 }, (_, i) => { const r = i % 2 ? 88 : 98, a = (i * Math.PI) / 20; return `${(100 + r * Math.cos(a)).toFixed(1)},${(100 + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
const RING = 2 * Math.PI * 66;

/** The maker's seal: the credit turns slowly round the name, and the name jumps when you point at it. `className` sets its size. */
export function Seal({ maker, className }: { maker: Maker | null; className?: string }) {
  const id = useId();
  if (!maker) return null;
  const first = maker.name.split(" ")[0], around = `Built by ${maker.name} ★ Byte Club ★ Department of CSE ★ `;
  return (
    <svg viewBox="0 0 206 206" role="img" aria-label={`Built by ${maker.name} for Byte Club and the Department of CSE`} className={cn("seal day block shrink-0 select-none overflow-visible", className)}>
      <polygon points={BURST} transform="translate(6 6)" className="fill-ink" /><polygon points={BURST} strokeWidth="4.500" strokeLinejoin="round" className="fill-ready stroke-ink" />
      <circle cx="100" cy="100" r="80" className="fill-ink" />
      <g className="seal-ring"><path id={id} d="M100 34a66 66 0 1 1-.01 0" fill="none" />
        <text className="fill-sand font-loud uppercase" fontSize="17"><textPath href={`#${id}`} textLength={RING - 2} lengthAdjust="spacingAndGlyphs">{around}</textPath></text></g>
      <circle cx="100" cy="100" r="56" className="fill-lead" />
      <g className="seal-name"><text x="99" y="100" textAnchor="middle" dominantBaseline="central" fontSize={Math.min(56, 205 / first.length)} strokeWidth="8" strokeLinejoin="round" paintOrder="stroke" transform="rotate(-9 100 100)" className="fill-white stroke-ink font-loud uppercase">{first}</text></g>
    </svg>
  );
}
