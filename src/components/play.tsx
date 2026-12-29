"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ChevronRight } from "lucide-react";
import { Picture, Toy } from "./toy";
import { Toggle } from "./ui/bits";
import { DOODLES_KEY } from "@/lib/theme";
import { THROWS } from "@/lib/flight";
import { useKept } from "@/lib/play";
import { STICKERS, type Sticker } from "@/lib/stickers";
import { cn, today } from "@/lib/utils";

const still = () => () => {};
/** The stickers this person can get to. A blank place gives a clue. */
export function StickerBook({ of }: { of: Sticker[] }) {
  const { found } = useKept(), have = of.filter((s) => found.includes(s)).length;
  return (
    <section aria-labelledby="book">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3"><h2 id="book" className="tape">Sticker book</h2><p className="font-bold">{have === of.length ? "All of them. Well done." : `${have} of ${of.length} found`}</p></div>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{of.map((s, i) => {
        const got = found.includes(s), { name, clue } = STICKERS[s];
        return (
          <li key={s} className={cn("grid content-start justify-items-center gap-3 rounded-panel border-[2.5px] px-4 pb-5 pt-6 text-center", got ? "border-ink bg-surface shadow-card" : "border-dashed border-line-strong")}>
            {got ? <Toy of={s} className={cn("size-19 sm:size-19", i % 2 ? "rotate-6" : "-rotate-6")} /> : <span aria-hidden className="size-19 opacity-30 brightness-0 dark:invert"><Picture of={s} /></span>}
            <div><p className="font-bold leading-tight">{got ? name : "Not found yet"}</p><p className="mt-1 text-sm text-mute">{clue}</p></div>
          </li>
        );
      })}</ul>
    </section>
  );
}

/** The day's throws, at the foot of the home page. */
export function TodaysThrows() {
  const k = useKept(), day = useSyncExternalStore(still, () => today(), () => ""), tries = k.day === day ? k.tries : 0;
  return (
    <Link href="/play" className="toy panel mt-11 flex items-center gap-4 !bg-field-say px-5 py-4 transition-transform duration-90 active:translate-1 active:shadow-none">
      <span className="lift-plane w-14 shrink-0"><Picture of="plane" /></span>
      <span className="min-w-0 flex-1"><b className="block text-lg leading-snug">{!tries ? "Five throws, one tray" : tries < THROWS ? `${THROWS - tries} ${THROWS - tries === 1 ? "throw" : "throws"} left today` : `${k.hits} of ${THROWS} landed today`}</b><span className="block text-mute">{tries < THROWS ? "Get the plane to the Principal. Everyone has the same wind today." : "New winds tomorrow. Practice is always open."}</span></span>
      <ChevronRight aria-hidden className="size-5 shrink-0" />
    </Link>
  );
}

const changes = (again: () => void) => { const o = new MutationObserver(again); o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-play"] }); return () => o.disconnect(); };
/** For people who would rather have none of it. */
export function DoodleSwitch() {
  const on = useSyncExternalStore(changes, () => document.documentElement.dataset.play !== "off", () => true);
  const set = (v: boolean) => { try { localStorage.setItem(DOODLES_KEY, v ? "on" : "off"); } catch { /* For this visit only. */ } if (v) delete document.documentElement.dataset.play; else document.documentElement.dataset.play = "off"; };
  return <div className="mt-5"><Toggle label="Doodles and games" checked={on} onChange={set} /><p className="mt-1 text-sm text-mute">The things you can press and throw, and the paper that flies when something goes well. Kept on this device.</p></div>;
}
