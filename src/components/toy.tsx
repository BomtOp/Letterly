"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { Loose } from "./lively";
import { burst } from "@/lib/burst";
import { found } from "@/lib/play";
import { STICKERS, type Sticker } from "@/lib/stickers";
import { cn } from "@/lib/utils";

const INK = "#1B1830", CLOTH = ["#27A8FF", "#FF6FB1", "#FFD23F", "#FF9330"];
/** Each one is drawn in parts, and the parts with a `t-` class move when it is pressed. `n` is how many times that was. */
const ART: Record<Sticker, (n: number) => React.ReactNode> = {
  folder: () => <><path d="M8 22h22l7 8h35v38H8z" fill="#FF9330" /><g className="t-sheet"><path d="M20 24h40v36H20z" fill="#fff" /><path d="M27 33h26M27 42h26M27 51h14" /></g><path d="M8 38h64v30H8z" fill="#FFD23F" /></>,
  bulb: (n) => <><g className="t-rays" opacity={n % 2 ? 1 : 0}><path d="M40 1v-5M12 12 8 8M68 12l4-4M4 36h-6M76 36h6" /></g><path d="M40 6c-15 0-25 10-25 24 0 12 9 16 11 26h28c2-10 11-14 11-26C65 16 55 6 40 6z" fill={n % 2 ? "#FFD23F" : "#fff"} /><path d="m32 34 8 7 8-7M40 41v14" fill="none" /><path d="M29 57h22v9H29zM34 67h12v6H34z" fill="#27A8FF" /></>,
  popper: () => <g className="t-kick"><path d="M8 72 26 26l28 28z" fill="#FF6FB1" /><path d="m19 45 16 16M13 59l8 8" /><ellipse cx="40" cy="40" rx="20" ry="8" transform="rotate(45 40 40)" fill="#FFD23F" /><path d="M50 26q2-12 12-14M57 36q12-8 18 0M46 18l-3-8" fill="none" /></g>,
  paint: (n) => <><path d="M14 30C14-2 60-2 60 30" fill="none" /><path d="M10 28h54l-5 44H15z" fill="#fff" /><path className="t-splat" d="M10 28h54l-2 18c-3 10-9 8-11 0-2 20-13 20-14 2-3 9-10 8-11-1-3 8-12 8-14-1z" fill={CLOTH[n % 4]} /><ellipse cx="37" cy="28" rx="27" ry="7" fill={CLOTH[n % 4]} /><g className="t-dab"><path d="M58 24 74-2" strokeWidth="9" /><path d="M58 24 74-2" stroke="#FFE9BD" strokeWidth="4" /></g></>,
  pen: () => <><path className="t-line" d="M4 70q10-16 18-2t18 0 18-2 16-3" fill="none" stroke="#FF6FB1" strokeWidth="5" /><g className="t-pen"><g transform="rotate(38 40 34)"><path d="M32 2q8-6 16 0v38H32z" fill="#27A8FF" /><path d="M32 13h16" /><path d="M32 40h16l-8 20z" fill="#FFE9BD" /><path d="m37.500 53.500 2.500 6.500 2.500-6.500z" fill={INK} /></g></g></>,
  stamp: (n) => <><g className="t-mark" opacity={n ? 1 : 0} stroke={["#c2185b", "#1f57c3", "#1b7a43"][n % 3]}><rect x="12" y="60" width="56" height="17" rx="4" fill="none" /><path d="M22 69h36" /></g><g className="t-thump"><path d="M31 24a10 10 0 1 1 18 0c-3 6-1 12 3 17H28c4-5 6-11 3-17z" fill="#FF9330" /><path d="M14 41h52v14H14z" fill="#FFD23F" /><path d="M18 55h44v6H18z" fill={INK} /></g></>,
  bell: () => <><g className="t-ring" fill="none" opacity="0"><path d="M6 24Q0 34 4 44M74 24q6 10 2 20" /></g><g className="t-ding"><circle cx="40" cy="15" r="6" fill="#FF6FB1" /><path d="M12 54c0-22 12-33 28-33s28 11 28 33z" fill="#FFD23F" /><path d="M22 46c1-9 6-14 12-16" fill="none" stroke="#fff" /></g><path d="M6 54h68v13H6z" fill="#27A8FF" /></>,
  scissors: () => <><g className="t-up"><path d="M22 54 74 14q2 9-6 15L34 56z" fill="#fff" /><circle cx="17" cy="60" r="10" fill="none" stroke="#FF6FB1" strokeWidth="7" /></g><g className="t-down"><path d="M22 26 74 66q2-9-6-15L34 24z" fill="#fff" /><circle cx="17" cy="20" r="10" fill="none" stroke="#27A8FF" strokeWidth="7" /></g><circle cx="46" cy="40" r="3" fill={INK} /></>,
  gear: () => <g className="t-spin"><path d="M34 4h12l2 9 7 3 8-5 8 8-5 8 3 7 9 2v12l-9 2-3 7 5 8-8 8-8-5-7 3-2 9H34l-2-9-7-3-8 5-8-8 5-8-3-7-9-2V36l9-2 3-7-5-8 8-8 8 5 7-3z" transform="translate(4 0) scale(.9)" fill="#27A8FF" /><circle cx="40" cy="38" r="11" fill="#FFD23F" /></g>,
  plane: () => <g className="t-loop"><path d="M4 34 74 6 52 66 35 47z" fill="#fff" /><path d="M4 34l31 13" fill="none" /><path d="M74 6 35 47v18z" fill="#27A8FF" /></g>,
  trick: () => <g className="t-ding"><path d="M22 10h36v22c0 12-8 18-18 18s-18-6-18-18z" fill="#FFD23F" /><path d="M22 16H9c0 14 6 20 14 21M58 16h13c0 14-6 20-14 21" fill="none" /><path d="M36 50h8v10h-8z" fill="#FF9330" /><path d="M24 60h32v11H24z" fill="#FF6FB1" /></g>,
  owl: () => <g className="t-ding"><path d="M14 18 22 6l10 8h16l10-8 8 12v28c0 16-12 26-26 26S14 62 14 46z" fill="#FF9330" /><path d="M28 50q12-8 24 0v12q-12 9-24 0z" fill="#FFE9BD" /><circle cx="28" cy="30" r="11" fill="#fff" /><circle cx="52" cy="30" r="11" fill="#fff" /><circle cx="28" cy="30" r="4" fill={INK} /><circle cx="52" cy="30" r="4" fill={INK} /><path d="m36 38 4 7 4-7z" fill="#FFD23F" /></g>,
  ghost: () => <g className="t-boo"><path d="M14 72V34C14 16 25 6 40 6s26 10 26 28v38l-9-8-8 8-9-8-9 8-8-8z" fill="#fff" /><ellipse cx="31" cy="32" rx="4" ry="6" fill={INK} /><ellipse cx="49" cy="32" rx="4" ry="6" fill={INK} /><circle cx="24" cy="43" r="4" fill="#FF6FB1" stroke="none" /><circle cx="56" cy="43" r="4" fill="#FF6FB1" stroke="none" /><ellipse cx="40" cy="46" rx="4" ry="5" fill={INK} /></g>,
};
const NAMES: Partial<Record<Sticker, string>> = { folder: "Open the folder", bulb: "Switch the bulb", popper: "Pull the popper", paint: "Change the paint", pen: "Scribble with the pen", stamp: "Press the stamp", bell: "Ring the bell", scissors: "Snip the scissors", gear: "Spin the gear", ghost: "Say boo" };

export const Picture = ({ of, n = 0, className }: { of: Sticker; n?: number; className?: string }) => <svg key={n} aria-hidden viewBox="-6 -8 92 92" className={cn("toy-art block w-full overflow-visible", n > 0 && "go", className)} stroke={INK} strokeWidth="3.4" strokeLinejoin="round" strokeLinecap="round">{ART[of](n)}</svg>;

/** Says so when a sticker goes in the book. */
export function useTell() {
  const { push } = useRouter();
  return useCallback((s: Sticker) => void toast(`New sticker: ${STICKERS[s].name}`, { action: document.documentElement.hasAttribute("data-in") ? { label: "See them", onClick: () => push("/play") } : undefined }), [push]);
}

/** The plaything beside a page's name. Press it and it does its one trick, or pick it up and throw it. */
export function Toy({ of, className }: { of: Sticker; className?: string }) {
  const [n, setN] = useState(0), tell = useTell();
  const go = (e: React.MouseEvent) => {
    setN(n + 1);
    const r = e.currentTarget.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (of === "popper") burst(x, y, { n: 26, up: 190, lean: 60 }); else if (!(n % 5)) burst(x, y, { n: 6, up: 70 });
    if (found(of)) tell(of);
  };
  return <button type="button" onClick={go} aria-label={NAMES[of] ?? STICKERS[of].name} className={cn("toy block size-14 shrink-0 touch-manipulation rounded-control sm:size-16", className)}><Loose><Picture of={of} n={n} /></Loose></button>;
}
