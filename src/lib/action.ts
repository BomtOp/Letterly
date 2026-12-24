import "server-only";
import { z } from "zod";
import { cleanContent, whole } from "@/engine/clean";
import type { DocContent } from "@/engine/types";
import { getMe, type Profile } from "./session";

export type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };
/** Something a person can act on. Anything else that goes wrong is logged and kept vague. */
export class Problem extends Error {}

/** Content from the browser, cleaned. Refused if it lost anything on the way. */
export function received(x: unknown): DocContent {
  const c = cleanContent(x);
  if (!whole(c)) throw new Problem("The page didn't arrive in one piece, so it wasn't saved. Reload and try again.");
  return c;
}

type DbError = { message: string; code?: string } | null;
/** Our own database messages (raised with P0001) are written for people; the rest are not. */
export function check(error: DbError, fallback = "That didn't save. Try again."): void {
  if (!error) return;
  if (error.code === "P0001") throw new Problem(error.message);
  if (error.code === "42501" || error.code === "PGRST116") throw new Problem("You don't have permission to do that.");
  if (error.code === "23505") throw new Problem("Something with that name or code already exists.");
  if (error.code === "23503") throw new Problem("It's still in use, so it can't be removed.");
  console.error("database:", error);
  throw new Problem(fallback);
}

/** Every write goes through here: signed in, checked input, and errors that read like sentences. */
export function action<S extends z.ZodType, T>(schema: S, run: (input: z.output<S>, me: Profile) => Promise<T>) {
  return async (input: z.input<S>): Promise<Result<T>> => {
    try {
      const me = await getMe();
      if (!me?.active) throw new Problem("Sign in again to carry on.");
      const parsed = schema.safeParse(input);
      if (!parsed.success) throw new Problem(parsed.error.issues[0]?.message ?? "Check what you entered.");
      return { ok: true, data: await run(parsed.data, me) };
    } catch (e) {
      if (e instanceof Problem) return { ok: false, error: e.message };
      console.error(e);
      return { ok: false, error: "Something went wrong on our side. Try again." };
    }
  };
}
