import { clamp } from "./spring";

/** The paper plane game, worked out in one go: the whole flight is known at the moment of the throw. The room is 640 by 360, with y going down. */
export type Round = { x: number; y: number; wind: number };
export type Aim = { angle: number; power: number };
export type Flight = { path: { x: number; y: number }[]; end: "tray" | "desk" | "floor" | "over"; off: number };
export const ROOM = { w: 640, h: 360, floor: 322, from: { x: 124, y: 200 } };
export const TRAY = 34, DESK = 58, ANGLES = [5, 75] as const, THROWS = 5;

export function fly({ angle, power }: Aim, r: Round): Flight {
  const a = (clamp(angle, ...ANGLES) * Math.PI) / 180, v = 250 + 430 * clamp(power), h = 1 / 60;
  let { x, y } = ROOM.from, vx = Math.cos(a) * v, vy = -Math.sin(a) * v;
  const path = [{ x, y }], stop = (end: Flight["end"]): Flight => ({ path, end, off: Math.round(x - r.x) });
  for (let i = 0; i < 900; i++) {
    vx += (r.wind - 0.25 * vx) * h; vy += (380 - 0.25 * vy) * h;
    const was = y;
    x += vx * h; y += vy * h;
    if (was <= r.y && y > r.y && Math.abs(x - r.x) <= TRAY) { path.push({ x, y: r.y + 6 }); return stop("tray"); }
    if (Math.abs(x - r.x) < DESK && y > r.y + 10) { path.push({ x, y }); return stop("desk"); }
    if (y >= ROOM.floor) { y = ROOM.floor; path.push({ x, y }); return stop("floor"); }
    path.push({ x, y });
    if (x > ROOM.w + 40 || x < -40) return stop("over");
  }
  return stop("over");
}

/** The same word always gives the same numbers, so everybody gets the same five throws on the same day. */
function dice(word: string) {
  let s = 2166136261;
  for (const c of word) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const aRound = (roll: () => number, near = roll()): Round => ({ x: Math.round(330 + near * 230), y: Math.round(195 + roll() * 85), wind: Math.round(roll() * 12 - 6) * 15 });
/** The tray stands in a different part of the room each time, so one good aim doesn't win all five. */
export const roundsOf = (day: string): Round[] => {
  const roll = dice(day), parts = Array.from({ length: THROWS }, (_, i) => ({ i, at: roll() })).sort((a, b) => a.at - b.at);
  return parts.map(({ i }) => aRound(roll, (i + roll()) / THROWS));
};

export function told({ end, off }: Flight): string {
  if (end === "tray") return "In the tray. Approved!";
  if (end === "desk") return "It hit the desk. So close.";
  if (end === "over") return "Out of the window. A softer throw might do it.";
  return off < 0 ? (off > -110 ? "Just short." : "Too short. Pull further back.") : off < 110 ? "Just past it." : "Too far. Ease off a little.";
}
