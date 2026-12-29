import "server-only";
import { z } from "zod";
import { Problem } from "./action";
import { numbered, PAPERS, type Paper } from "./papers";
import { today } from "./utils";

export const wrap = (s: string) => `<writer>\n${s.replace(/<\/?writer>/gi, "")}\n</writer>`;
/** Models are poor at working out weekdays, so the last week and the next two are spelled out. */
export const calendar = () => {
  const t = Date.parse(today()), on = (n: number) => { const d = new Date(t + n * 864e5); return `${d.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })} ${d.toISOString().slice(0, 10)}`; };
  return `Today is ${on(0)}. The week before it: ${Array.from({ length: 7 }, (_, i) => on(i - 7)).join(", ")}. The days after it: ${Array.from({ length: 14 }, (_, i) => on(i + 1)).join(", ")}.`;
};
/** What the browser sends: the request as JSON, with pictures beside it. */
export const papers = z.array(z.object({ name: z.string().max(200), text: z.string().max(PAPERS.words + 200) })).max(PAPERS.files).default([]);
export const said = z.string().trim().max(4000, "Keep it under 4,000 characters.");
export async function sent<S extends z.ZodType>(form: FormData, schema: S): Promise<{ p: z.output<S>; images: string[] }> {
  const read = schema.safeParse(JSON.parse(String(form.get("ask") ?? "null")));
  if (!read.success) throw new Problem(read.error.issues[0]?.message ?? "Check what you entered.");
  const files = form.getAll("picture").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > PAPERS.pictures) throw new Problem(`Letterly can look at ${PAPERS.pictures} pictures or scanned pages at a time. Take some off and try again.`);
  if (files.some((f) => !/^image\/(png|jpeg|webp)$/.test(f.type))) throw new Problem("Use PNG, JPEG or WebP pictures.");
  if (files.reduce((n, f) => n + f.size, 0) > 4_500_000) throw new Problem("Those pictures are too large together. Take some off and try again.");
  return { p: read.data, images: await Promise.all(files.map(async (f) => `data:${f.type};base64,${Buffer.from(await f.arrayBuffer()).toString("base64")}`)) };
}
/** The words of the files, cut to what one request can carry. */
export function reading(list: Paper[], most = PAPERS.words) {
  let room = most;
  return numbered(list.map((f) => { const text = f.text.replace(/<\/?(?:files|writer|about)>/gi, "").slice(0, Math.max(0, room)); room -= text.length; return { name: f.name, text }; }).filter((f) => f.text.trim()));
}
export const enclosed = (text: string, images: string[], hide: (s: string) => string) => `${text ? `\n\n<files>\n${hide(text)}\n</files>` : ""}${images.length ? `\n\n${images.length === 1 ? "One picture is" : `${images.length} pictures are`} attached, from the writer's files. Read ${images.length === 1 ? "it" : "them"} carefully, tables and handwriting included.` : ""}`;
