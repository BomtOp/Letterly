import { describe, expect, it } from "vitest";
import { ANGLES, ROOM, fly, roundsOf, told } from "./flight";

const lands = (r: Parameters<typeof fly>[1]) => { let n = 0; for (let angle = ANGLES[0]; angle <= ANGLES[1]; angle += 5) for (let power = 0; power <= 1; power += 0.05) if (fly({ angle, power }, r).end === "tray") n++; return n; };

describe("the paper plane", () => {
  it("can reach the tray on every throw of every day for two years", () => {
    for (let d = 0; d < 730; d++) for (const r of roundsOf(new Date(Date.UTC(2026, 11, 29 + d)).toISOString().slice(0, 10))) expect(lands(r), JSON.stringify(r)).toBeGreaterThan(4);
  });
  it("gives everybody the same day, and another day tomorrow", () => {
    expect(roundsOf("2026-12-29")).toEqual(roundsOf("2026-12-29"));
    expect(roundsOf("2026-12-29")).not.toEqual(roundsOf("2026-12-30"));
  });
  it("always comes down, stays in the room and says something", () => {
    for (const r of roundsOf("x")) for (const angle of [-90, 5, 40, 75, 400]) for (const power of [-1, 0, 0.5, 1, 9]) {
      const f = fly({ angle, power }, r);
      expect(f.path.length).toBeLessThan(900); expect(f.path.every((p) => p.y <= ROOM.floor)).toBe(true); expect(told(f)).toBeTruthy();
    }
  });
  it("is carried by the wind", () => {
    const at = (wind: number) => fly({ angle: 40, power: 0.2 }, { x: 5000, y: 200, wind }).path.at(-1)!.x;
    expect(at(90)).toBeGreaterThan(at(0)); expect(at(-90)).toBeLessThan(at(0));
  });
});
