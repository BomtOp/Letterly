import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("./supabase/server", () => ({ db: async () => ({ rpc: async () => ({ data: true }) }) }));

/** What each model does when asked, in turn: an answer, a status code, or nothing at all. */
let plan: Record<string, (string | number)[]> = {}, asked: string[] = [], server: Server;
let ask: typeof import("./ai").ask;
beforeAll(async () => {
  server = createServer((q, r) => {
    let body = "";
    q.on("data", (d) => (body += d)).on("end", () => {
      const { model } = JSON.parse(body), does = plan[model]?.shift() ?? 503;
      asked.push(model);
      if (does === "silence") return;
      r.writeHead(typeof does === "number" ? does : 200, { "content-type": "application/json" });
      r.end(JSON.stringify(typeof does === "number" ? { error: { message: does === 401 ? "bad key" : "overloaded" } } : { choices: [{ finish_reason: "stop", message: { content: does } }] }));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  Object.assign(process.env, { GEMINI_API_KEY: "x", GEMINI_BASE_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, GEMINI_WRITER: "strong,stronger", GEMINI_MODEL: "quick,quicker", GEMINI_PATIENCE_MS: "300", GEMINI_LONGEST_MS: "4000" });
  vi.spyOn(console, "warn").mockImplementation(() => {}); vi.spyOn(console, "error").mockImplementation(() => {});
  ({ ask } = await import("./ai"));
});
afterAll(() => { server.closeAllConnections(); server.close(); });
beforeEach(() => { plan = {}; asked = []; });
const page = () => ask("page", z.object({ by: z.string() }), "", "", { long: true }).then((r) => r.by);
const by = (m: string) => JSON.stringify({ by: m });

it("lets the strong model write, and asks nobody else", async () => { plan = { strong: [by("strong")] }; expect(await page()).toBe("strong"); expect(asked).toEqual(["strong"]); });
it("doesn't wait for a strong model that says nothing", async () => { plan = { strong: ["silence"], quick: [by("quick")] }; const t = Date.now(); expect(await page()).toBe("quick"); expect(Date.now() - t).toBeLessThan(1500); });
it("goes on to the next one after a wrong answer", async () => { plan = { strong: ["no"], stronger: [by("stronger")] }; expect(await page()).toBe("stronger"); });
it("asks busy ones again when nobody else can", async () => { plan = { strong: [503, by("strong")], stronger: [404], quick: [404], quicker: [404] }; expect(await page()).toBe("strong"); });
it("stops at once for a bad key", async () => { plan = { strong: [401] }; await expect(page()).rejects.toThrow("check its key"); expect(asked).toEqual(["strong"]); });
it("says so when all are busy", async () => { await expect(page()).rejects.toThrow("busy"); });
it("gives up in the end when nobody says anything", async () => { plan = Object.fromEntries(["strong", "stronger", "quick", "quicker"].map((m) => [m, ["silence", "silence"]])); await expect(page()).rejects.toThrow("busy"); });
