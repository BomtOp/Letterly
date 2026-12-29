import { expect, it } from "vitest";
import { soFar } from "./so-far";
const whole = JSON.stringify({ letter: '**Date:** {{date}}\n\n## Plan\n| a | b |\n"Quoted" \\ é', values: [] });
it("never shows half a blank, a bracket or an escape, wherever it is cut", () => {
  for (let i = 0; i <= whole.length; i++) { const t = soFar(whole.slice(0, i), (x) => x.replace(/\{\{(\w+)\}\}/g, "[$1]")); expect(t).not.toMatch(/[{}]|\*\*|\\n|undefined/); }
  expect(soFar(whole, (x) => x.replace("{{date}}", "[Date]"))).toBe('Date: [Date]\n\nPlan\na   b\n"Quoted" \\ é');
});
it("shows the answers when there is no page", () => expect(soFar('{"letter":"","values":[{"key":"a","value":"One"},{"key":"b","value":"Tw')).toBe("One\n\nTw"));
it("reads characters written as codes", () => expect(soFar('{"letter":"caf\\u00e9 \\u00')).toBe("café"));
