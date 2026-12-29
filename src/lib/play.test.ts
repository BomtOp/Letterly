import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { found, readKept, threw } from "./play";

let box: Record<string, string> = {};
beforeEach(() => { box = {}; vi.stubGlobal("localStorage", { getItem: (k: string) => box[k] ?? "{}", setItem: (k: string, v: string) => { box[k] = v; } }); vi.stubGlobal("dispatchEvent", () => true); });
afterEach(() => vi.unstubAllGlobals());
const now = () => readKept(Object.values(box)[0] ?? null);

describe("the sticker book", () => {
  it("gives a sticker once", () => { expect(found("stamp")).toBe(true); expect(found("stamp")).toBe(false); expect(now().found).toEqual(["stamp"]); });
  it("counts five throws a day, then starts again the next day", () => {
    for (let i = 0; i < 7; i++) threw("a", true);
    expect(now()).toMatchObject({ tries: 5, hits: 5, best: 5, row: 7 });
    threw("b", false);
    expect(now()).toMatchObject({ day: "b", tries: 1, hits: 0, best: 5, row: 0 });
  });
  it("has stickers for a landing and for three in a row", () => { expect([threw("a", true), threw("a", true), threw("a", true)]).toEqual([["plane"], [], ["trick"]]); });
  it("survives whatever is in the box", () => {
    for (const bad of [null, "", "{", "null", "[]", "7", '{"found":"stamp","tries":-4,"best":99}', '{"found":["stamp","<b>",3]}']) { const k = readKept(bad); expect(k.tries).toBe(0); expect(k.best).toBeLessThanOrEqual(5); expect(k.found.every((s) => s === "stamp")).toBe(true); }
  });
});
