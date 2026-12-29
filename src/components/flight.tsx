"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Figure } from "./figure";
import { useTell } from "./toy";
import { Button } from "./ui/button";
import { cheer } from "@/lib/burst";
import { ANGLES, DESK, ROOM, THROWS, TRAY, aRound, fly, roundsOf, told, type Aim, type Round } from "@/lib/flight";
import { found, threw, useKept } from "@/lib/play";
import { calm, clamp } from "@/lib/spring";
import { cn, today } from "@/lib/utils";

const still = () => () => {};
const INK = "#1B1830", REST: Aim = { angle: 42, power: 0.5 };
const line = (p: { x: number; y: number }[]) => p.map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const lean = (a: { x: number; y: number }, b: { x: number; y: number }) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const pose = ({ x, y }: { x: number; y: number }, turn: number) => `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})`;

/** Throw the letter into the Principal's tray. Five throws a day are the same for everybody, and after those it is only practice. */
export function Flight({ className }: { className?: string }) {
  const kept = useKept(), tell = useTell(), day = useSyncExternalStore(still, () => today(), () => "");
  const tries = kept.day === day ? kept.tries : 0, hits = kept.day === day ? kept.hits : 0, daily = tries < THROWS;
  const rounds = useMemo(() => roundsOf(day), [day]);
  const [aim, setAim] = useState(REST), [loose, setLoose] = useState<Round | null>(null), [said, setSaid] = useState(""), [now, setNow] = useState<"aim" | "air" | "down">("aim"), [last, setLast] = useState<{ path: string; hit: boolean; round: Round } | null>(null);
  const plane = useRef<SVGGElement>(null), svg = useRef<SVGSVGElement>(null), pull = useRef<{ id: number; x: number; y: number } | null>(null), frame = useRef(0), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // While one is in the air or being looked at, the room stays as it was.
  const round = now === "aim" ? (daily ? rounds[tries] : loose ?? rounds[THROWS - 1]) : last!.round;
  useEffect(() => () => { cancelAnimationFrame(frame.current); clearTimeout(timer.current); }, []);

  const guide = useMemo(() => fly(aim, round).path.slice(0, 44).filter((_, i) => i % 4 === 3), [aim, round]);
  const send = useCallback((a: Aim) => {
    if (now !== "aim") return;
    const f = fly(a, round), hit = f.end === "tray", at = day || today();
    setNow("air"); setSaid(""); setLast({ path: line(f.path), hit, round });
    const down = () => {
      const end = f.path.at(-1)!, turn = hit ? 0 : f.end === "floor" ? 6 : lean(f.path.at(-2)!, end);
      plane.current?.setAttribute("transform", pose(end, turn));
      setNow("down"); setSaid(told(f));
      if (hit) cheer();
      for (const s of threw(at, hit)) tell(s);
      if (Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date())) % 24 >= 22 && found("owl")) tell("owl");
      timer.current = setTimeout(() => {
        // In practice the tray stays put until it is hit, so that a miss teaches something.
        if (tries >= THROWS - 1) setLoose(hit || daily ? aRound(Math.random) : round);
        setNow("aim");
      }, hit ? 1900 : 1300);
    };
    if (calm()) return down();
    const from = performance.now();
    const tick = (t: number) => {
      const i = ((t - from) / 1000) * 60, k = Math.floor(i);
      if (k >= f.path.length - 1) return down();
      const p = f.path[Math.max(0, k)], q = f.path[Math.max(0, k) + 1], m = clamp(i - k);
      plane.current?.setAttribute("transform", pose({ x: p.x + (q.x - p.x) * m, y: p.y + (q.y - p.y) * m }, lean(p, q)));
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, [now, round, day, tries, daily, tell]);

  const at = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * ROOM.w, y: ((e.clientY - r.top) / r.height) * ROOM.h }; };
  const drawn = (e: React.PointerEvent): Aim => { const p = at(e), dx = pull.current!.x - p.x, dy = p.y - pull.current!.y; return { angle: clamp((Math.atan2(dy, Math.max(0.01, dx)) * 180) / Math.PI, ...ANGLES), power: clamp(Math.hypot(dx, dy) / 150) }; };
  const back = now === "aim" ? { x: ROOM.from.x - Math.cos((aim.angle * Math.PI) / 180) * aim.power * 34, y: ROOM.from.y + Math.sin((aim.angle * Math.PI) / 180) * aim.power * 34 } : null;
  const wind = Math.abs(round.wind / 15), way = round.wind < 0 ? "against you" : "behind you";
  return (
    <div className={cn("panel overflow-hidden", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-b-[2.5px] border-ink bg-sand px-4 py-2.5 font-bold sm:px-5">
        <p className="flex items-center gap-1.5">{wind ? <>{round.wind < 0 ? <ArrowLeft aria-hidden className="size-5" strokeWidth={2.6} /> : <ArrowRight aria-hidden className="size-5" strokeWidth={2.6} />}Wind {wind}, {way}</> : "No wind"}</p>
        <p className="flex items-center gap-2">{daily ? <><span className="sr-only">{`Throw ${tries + 1} of ${THROWS} today, ${hits} landed`}</span><span aria-hidden>Today</span></> : `Today: ${hits} of ${THROWS}. Now it's practice.`}
          {daily && <span aria-hidden className="flex gap-1">{Array.from({ length: THROWS }, (_, i) => <i key={i} className={cn("size-3.5 rounded-full border-2 border-ink", i < hits ? "bg-ready" : i < tries ? "bg-ink/30" : "bg-white")} />)}</span>}</p>
      </div>
      <div className="relative">
      <svg ref={svg} viewBox={`0 0 ${ROOM.w} ${ROOM.h}`} aria-hidden className="block w-full select-none bg-field-say">
        <g className="text-surface" fill="currentColor" opacity=".75"><ellipse cx="250" cy="62" rx="44" ry="13" /><ellipse cx="282" cy="52" rx="26" ry="15" /><ellipse cx="520" cy="42" rx="36" ry="10" /></g>
        <rect x="-4" y={ROOM.floor} width={ROOM.w + 8} height="60" className="fill-field-lead stroke-ink" strokeWidth="3" />
        <g className="stroke-ink" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"><path d={`M208 ${ROOM.floor}V236`} />{wind ? <path d={`M208 238h${(round.wind / 90) * 44}l${round.wind > 0 ? 6 : -6} 9h${(-round.wind / 90) * 44 - (round.wind > 0 ? 6 : -6)}z`} fill="#FF6FB1" /> : <path d="M208 238v26l7-3v-20z" fill="#FF6FB1" />}</g>
        <Figure who="student" at={{ x: 8, y: ROOM.floor - 128, width: 90, height: 131 }} />
        <Figure who="principal" wave={now === "down" && last?.hit} at={{ x: round.x - 30, y: round.y - 74, width: 74, height: 108 }} />
        <g stroke={INK} strokeWidth="3" strokeLinejoin="round"><rect x={round.x - DESK} y={round.y + 16} width={DESK * 2} height={ROOM.floor - round.y - 16} fill="#FF9330" /><path d={`M${round.x - DESK + 14} ${round.y + 32}h${DESK * 2 - 28}`} /><path d={`M${round.x - TRAY} ${round.y - 2}l5 17h${TRAY * 2 - 10}l5-17`} fill="#27A8FF" /></g>
        {now === "aim" ? <>{last && !last.hit && !daily && <path d={last.path} fill="none" className="stroke-ink" opacity=".25" strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" />}{guide.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4 - i * 0.22} className="fill-ink" />)}</>
          : now === "down" && <path d={last!.path} fill="none" className="stroke-ink" opacity=".45" strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" />}
        <g ref={plane} transform={back ? pose(back, -aim.angle) : undefined} stroke={INK} strokeWidth="2.6" strokeLinejoin="round"><path className="plane-edge" d="M24 0-22-13-12 0l-10 13z" fill="#fff" /><path d="M24 0-12 0l-6 8z" fill="#27A8FF" /></g>
      </svg>
        {now === "aim" && <div aria-hidden className="absolute inset-y-0 left-0 w-1/2 cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); pull.current = { id: e.pointerId, ...at(e) }; }}
          onPointerMove={(e) => { if (pull.current?.id === e.pointerId) { const a = drawn(e); if (a.power > 0.06) setAim(a); } }}
          onPointerUp={(e) => { if (pull.current?.id !== e.pointerId) return; const a = drawn(e); pull.current = null; if (a.power > 0.06) { setAim(a); send(a); } }}
          onPointerCancel={() => { pull.current = null; }} />}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(aim); }} className="grid items-end gap-x-6 gap-y-4 border-t-[2.5px] border-ink p-4 sm:grid-cols-[1fr_1fr_auto] sm:p-5">
        <p role="status" className="min-h-6 text-lg font-bold sm:col-span-3">{said || (now === "air" ? "" : "Pull the plane back and let go, or set it below.")}</p>
        <label className="grid gap-1.5 text-sm font-bold">Angle<input type="range" min={ANGLES[0]} max={ANGLES[1]} step="1" value={Math.round(aim.angle)} aria-valuetext={`${Math.round(aim.angle)} degrees`} onChange={(e) => setAim({ ...aim, angle: Number(e.target.value) })} className="slide" /></label>
        <label className="grid gap-1.5 text-sm font-bold">Strength<input type="range" min="0" max="100" step="1" value={Math.round(aim.power * 100)} aria-valuetext={`${Math.round(aim.power * 100)} percent`} onChange={(e) => setAim({ ...aim, power: Number(e.target.value) / 100 })} className="slide" /></label>
        <Button type="submit" variant="lead" aria-disabled={now !== "aim"}>Throw it</Button>
      </form>
    </div>
  );
}
