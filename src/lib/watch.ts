import type { Result } from "./action";
import type { startFromDescription, talkOver } from "./actions/ai";
import type { planEvent } from "./actions/events";

type Asks = { letter: typeof startFromDescription; talk: typeof talkOver; event: typeof planEvent };
type Answer<K extends keyof Asks> = Awaited<ReturnType<Asks[K]>>;
/** Asks for a whole page, and passes on what has been written while it is on its way. */
export async function watch<K extends keyof Asks>(what: K, form: FormData, show: (text: string) => void): Promise<Answer<K>> {
  const lost = { ok: false, error: "The answer stopped halfway. Check your connection and try again." } as Answer<K>;
  const r = await fetch(`/api/ai/${what}`, { method: "POST", body: form });
  if (!r.ok || !r.body) return r.status === 413 ? ({ ok: false, error: "Those files are too large together. Take some off and try again." } as Answer<K>) : lost;
  const read = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let left = "";
  for (;;) {
    const { value, done } = await read.read().catch(() => ({ value: undefined, done: true }));
    const lines = (left + (value ?? "")).split("\n");
    left = lines.pop() ?? "";
    for (const l of lines) { const x = JSON.parse(l) as { text?: string; done?: Result<unknown> }; if (x.done) return x.done as Answer<K>; if (x.text) show(x.text); }
    if (done) return lost;
  }
}
