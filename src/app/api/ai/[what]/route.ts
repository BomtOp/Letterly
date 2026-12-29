import { startFromDescription, talkOver } from "@/lib/actions/ai";
import { planEvent } from "@/lib/actions/events";
import type { Result } from "@/lib/action";
import { live, type Live } from "@/lib/live";

export const maxDuration = 200; // Two tries of a minute and a half at the very worst.
const DOES: Record<string, (f: FormData) => Promise<Result<unknown>>> = { letter: startFromDescription, talk: talkOver, event: planEvent };

/** Whole pages take a while to write, so they are sent as they are written: a line for each step, and last the finished and checked answer. */
export async function POST(request: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params, go = Object.hasOwn(DOES, what) ? DOES[what] : null;
  // Only our own pages may ask. Browsers always say where a form was sent from.
  const from = request.headers.get("origin"), here = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!go) return new Response(null, { status: 404 });
  if (!from || !URL.canParse(from) || new URL(from).host !== here) return new Response(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  if (!form) return new Response(null, { status: 400 });
  const words = new TextEncoder();
  let gone = false;
  return new Response(new ReadableStream({
    async start(out) {
      const say = (x: unknown) => { if (gone) return; try { out.enqueue(words.encode(`${JSON.stringify(x)}\n`)); } catch { gone = true; } };
      const watch: Live = { show: (text) => { if (text) say({ text }); } };
      say({ text: "" }); // So the page knows it was heard.
      say({ done: await live.run(watch, () => go(form)) });
      if (!gone) out.close();
    },
    cancel() { gone = true; },
  }), { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" } });
}
