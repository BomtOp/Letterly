import "server-only";
import { safeFile } from "./utils";

/** Send a finished file in pieces. The host limits an ordinary response to 4.5 MB, and a report full of photographs is larger. */
export function download(file: Buffer, title: string, ext: "pdf" | "docx", type: string, how: "inline" | "attachment" = "attachment"): Response {
  const name = safeFile(title);
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      if (at >= file.length) return c.close();
      c.enqueue(new Uint8Array(file.subarray(at, (at += 256 * 1024))));
    },
  });
  return new Response(body, {
    headers: { "Content-Type": type, "Content-Disposition": `${how}; filename="${name.replace(/[^\x20-\x7e]/g, "_")}.${ext}"; filename*=UTF-8''${encodeURIComponent(name)}.${ext}`, "Cache-Control": "private, no-store" },
  });
}
