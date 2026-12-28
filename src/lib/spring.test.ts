import { describe, expect, it } from "vitest";
import { smooth, spring, step } from "./spring";

const run = (s: ReturnType<typeof spring>, dt: number, seconds: number) => { let top = s.x; for (let t = 0; t < seconds; t += dt) { step(s, dt); top = Math.max(top, s.x); } return top; };

describe("springs", () => {
  it("arrive and rest, on slow screens and fast ones", () => {
    for (const dt of [1 / 120, 1 / 60, 0.04]) { const s = spring(0, 0.3); s.to = 100; const top = run(s, dt, 2); expect(s.x).toBe(100); expect(top).toBeLessThan(100.5); expect(step(s, dt)).toBe(false); }
  });
  it("swing past only when asked to", () => { const s = spring(0, 0.4, 0.4); s.to = 100; expect(run(s, 1 / 60, 3)).toBeGreaterThan(110); expect(s.x).toBe(100); });
  it("keep their speed when the target changes", () => { const s = spring(0, 0.4); s.to = 100; run(s, 1 / 60, 0.1); const { x, v } = s; s.to = 0; expect([s.x, s.v]).toEqual([x, v]); expect(v).toBeGreaterThan(0); });
  it("ease at both ends", () => expect([smooth(-1), smooth(0.5), smooth(2)]).toEqual([0, 0.5, 1]));
});
