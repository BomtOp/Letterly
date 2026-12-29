import { describe, expect, it, vi } from "vitest";
import { written } from "./mail";
vi.mock("server-only", () => ({}));
vi.mock("./supabase/server", () => ({ adminDb: () => ({}) }));

describe("an email", () => {
  const e = written({ to: "a@test.example", name: "Asha <b>", subject: "Hi", lines: ['"A & B" is waiting.'], quote: "<script>x</script>", button: "Read it", path: "/documents/1" });
  it("never lets what people wrote become part of the page", () => { expect(e.html).not.toMatch(/<script|<b>/); expect(e.html).toContain("&#60;script&#62;"); });
  it("says the same in plain text, with the whole address of the letter", () => { expect(e.text).toContain('"A & B" is waiting.'); expect(e.text).toMatch(/Read it: https?:\/\/\S+\/documents\/1/); expect(e.text).toContain("turn these emails off"); });
});
