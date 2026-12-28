/**
 * Springs for things people can touch. Every one starts from where it is on screen and keeps its speed when its target
 * changes, so nothing jumps when it is caught halfway. One clock moves a group of them and stops once they rest.
 */
export type Spring = { x: number; v: number; to: number; k: number; c: number };

/** `response` is roughly how long it takes to arrive, in seconds. A `damping` under 1 lets it swing past. */
export const spring = (x = 0, response = 0.45, damping = 1): Spring => ({ x, v: 0, to: x, k: (2 * Math.PI / response) ** 2, c: 4 * Math.PI * damping / response });

/** Moves one spring on by `dt` seconds. True while it still has somewhere to go. */
export function step(s: Spring, dt: number): boolean {
  for (let left = dt; left > 1e-6; left -= 0.006) {
    const h = Math.min(0.006, left);
    s.v += (s.k * (s.to - s.x) - s.c * s.v) * h;
    s.x += s.v * h;
  }
  if (Math.abs(s.to - s.x) > 0.002 || Math.abs(s.v) > 0.02) return true;
  s.x = s.to; s.v = 0;
  return false;
}

export function clock(springs: Spring[], draw: () => void) {
  let id = 0, last = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000));
    last = now;
    let busy = false;
    for (const s of springs) busy = step(s, dt) || busy;
    draw();
    id = busy ? requestAnimationFrame(tick) : 0;
  };
  return {
    wake() { if (!id) { last = performance.now(); id = requestAnimationFrame(tick); } },
    stop() { cancelAnimationFrame(id); id = 0; },
  };
}

export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
/** Slow at both ends. */
export const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
