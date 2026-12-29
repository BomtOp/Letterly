import { strFromU8, unzipSync } from "fflate";
import { isHeic, PICTURES, plainPicture } from "./heic";
import { csvRows, PAPERS, rowsText, type Paper } from "./papers";

/** What the picker offers. */
export const READS = `${PICTURES},.pdf,.docx,.xlsx,.pptx,.csv,.tsv,.txt,.md`;
export type Read = Paper & { /** Photographs, and pages that are only pictures. */ pictures: File[]; /** Something the writer should know about how it was read. */ note?: string };
/** Said to the writer as it is. */
export class Unread extends Error {}

const SIDE = 1600;
const jpeg = async (canvas: HTMLCanvasElement, name: string) => {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.8));
  if (!blob) throw new Unread(`${name} couldn't be opened.`);
  return new File([blob], `${name.replace(/\.\w+$/, "")}.jpg`, { type: "image/jpeg" });
};
const sheet = (w: number, h: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, c };
};
async function picture(file: File): Promise<File> {
  const p = await createImageBitmap(await plainPicture(file), { imageOrientation: "from-image" }).catch(() => null);
  if (!p) throw new Unread(`${file.name} couldn't be opened. Save it as a JPEG or PNG and try again.`);
  const k = Math.min(1, SIDE / Math.max(p.width, p.height)), { canvas, c } = sheet(p.width * k, p.height * k);
  c.imageSmoothingQuality = "high";
  c.drawImage(p, 0, 0, canvas.width, canvas.height);
  p.close();
  return jpeg(canvas, file.name);
}

/** The first page of a PDF, or a picture, sharp enough to print on. */
export async function pageImage(file: File): Promise<File> {
  if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return file;
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise.catch((e: Error) => { throw new Unread(e.name === "PasswordException" ? `${file.name} is locked with a password. Save a copy without it first.` : `${file.name} couldn't be opened.`); });
    const page = await doc.getPage(1), at = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: 2800 / Math.max(at.width, at.height) }), { canvas } = sheet(viewport.width, viewport.height);
    await page.render({ canvas, viewport }).promise;
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.92));
    if (!blob) throw new Unread(`${file.name} couldn't be opened.`);
    return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
  } finally { void task.destroy(); }
}

/** Words in the order they sit on the page. A wide gap in a line is a new column. */
async function pdf(file: File): Promise<Omit<Read, "name">> {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise.catch((e: Error) => { throw new Unread(e.name === "PasswordException" ? `${file.name} is locked with a password. Save a copy without it first.` : `${file.name} couldn't be opened.`); });
    const out: string[] = [], pictures: File[] = [];
    let skipped = 0, size = 0;
    for (let n = 1; n <= doc.numPages && size < PAPERS.words; n++) {
      const page = await doc.getPage(n), { items } = await page.getTextContent();
      const bits = items.flatMap((i) => ("str" in i && i.str.trim() ? [{ s: i.str, x: i.transform[4] as number, y: i.transform[5] as number, w: i.width, h: Math.abs(i.transform[3] as number) || i.height || 10 }] : []));
      const lines: (typeof bits)[] = [];
      for (const b of bits.sort((p, q) => q.y - p.y || p.x - q.x)) { const l = lines.at(-1); if (l && Math.abs(l[0].y - b.y) < b.h * 0.5) l.push(b); else lines.push([b]); }
      const text = lines.map((l) => l.sort((p, q) => p.x - q.x).reduce((s, b, i) => { const gap = i ? b.x - (l[i - 1].x + l[i - 1].w) : 0; return s + (!i ? "" : gap > b.h * 1.4 ? "  |  " : gap > b.h * 0.12 ? " " : "") + b.s; }, "").replace(/[ \t]+/g, " ").trim()).join("\n");
      if (text.replace(/\s/g, "").length >= 40) { out.push(text); size += text.length; continue; }
      if (pictures.length >= PAPERS.pictures) { skipped++; continue; }
      const at = page.getViewport({ scale: 1 }), scale = SIDE / Math.max(at.width, at.height), viewport = page.getViewport({ scale }), { canvas } = sheet(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      pictures.push(await jpeg(canvas, `${file.name} page ${n}`));
    }
    return { text: out.join("\n\n"), pictures, note: skipped ? `Only the first ${PAPERS.pictures} scanned pages of ${file.name} were read.` : undefined };
  } finally { void task.destroy(); }
}

/** Excel saves text in several ways, and only some of them are UTF-8. */
const words = async (file: File) => {
  const b = new Uint8Array(await file.arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1252").decode(b); }
};
type Zip = Record<string, Uint8Array>;
const open = async (file: File): Promise<Zip> => {
  try { return unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => /\.(xml|rels)$/.test(f.name) && f.originalSize < 60_000_000 }); } catch { throw new Unread(`${file.name} couldn't be opened. It may be damaged, or locked with a password.`); }
};
const xml = (zip: Zip, path: string) => (zip[path] ? new DOMParser().parseFromString(strFromU8(zip[path]), "application/xml") : null);
const all = (e: Element | Document | null | undefined, name: string) => [...(e?.getElementsByTagNameNS("*", name) ?? [])];
const attr = (e: Element | undefined, name: string) => (e ? [...e.attributes].find((a) => a.localName === name)?.value ?? "" : "");
const numbered = (zip: Zip, like: RegExp) => Object.keys(zip).filter((k) => like.test(k)).sort((a, b) => Number(/\d+/.exec(a.split("/").at(-1)!)?.[0]) - Number(/\d+/.exec(b.split("/").at(-1)!)?.[0]));

function docx(zip: Zip): string {
  // Text boxes are stored twice, once for older versions of Word.
  const words = (p: Element) => all(p, "*").filter((e) => ["t", "tab", "br"].includes(e.localName) && !e.closest("Fallback")).map((e) => (e.localName === "t" ? e.textContent : e.localName === "tab" ? " " : "\n")).join("");
  const walk = (box: Element): string[] => [...box.children].flatMap((e) => {
    if (e.localName === "p") {
      const s = words(e).trim(), style = attr(all(e, "pStyle")[0], "val");
      return s ? [/^(Heading|Title)/i.test(style) ? `## ${s}` : all(e, "numPr").length ? `- ${s}` : s] : [];
    }
    if (e.localName === "tbl") return [rowsText([...e.children].filter((r) => r.localName === "tr").map((r) => [...r.children].filter((c) => c.localName === "tc").map((c) => all(c, "p").map(words).join(" "))))];
    return ["sdt", "sdtContent", "ins"].includes(e.localName) ? walk(e) : [];
  });
  const body = all(xml(zip, "word/document.xml"), "body")[0];
  return body ? walk(body).join("\n\n") : "";
}
function xlsx(zip: Zip): string {
  const said = all(xml(zip, "xl/sharedStrings.xml"), "si").map((s) => all(s, "t").filter((t) => !t.closest("rPh")).map((t) => t.textContent).join(""));
  const styles = xml(zip, "xl/styles.xml"), custom = new Map(all(styles, "numFmt").map((f) => [attr(f, "numFmtId"), attr(f, "formatCode")]));
  const kinds = all(all(styles, "cellXfs")[0], "xf").map((x) => { const id = attr(x, "numFmtId"), code = (custom.get(id) ?? "").replace(/"[^"]*"|\[[^\]]*\]/g, ""), n = Number(id); return (n >= 14 && n <= 17) || n === 22 || /[dy]/i.test(code) ? "date" : (n >= 18 && n <= 21) || (n >= 45 && n <= 47) || /h/i.test(code) ? "time" : n === 9 || n === 10 || /%/.test(code) ? "percent" : ""; });
  // A hidden sheet was hidden for a reason.
  const names = all(xml(zip, "xl/workbook.xml"), "sheet").filter((s) => !/hidden/i.test(attr(s, "state"))), links = new Map(all(xml(zip, "xl/_rels/workbook.xml.rels"), "Relationship").map((r) => [attr(r, "Id"), attr(r, "Target")]));
  const value = (c: Element): string => {
    const type = attr(c, "t"), v = all(c, "v")[0]?.textContent ?? "";
    if (type === "s") return said[Number(v)] ?? "";
    if (type === "inlineStr") return all(c, "t").map((t) => t.textContent).join("");
    if (type === "b") return v === "1" ? "Yes" : "No";
    if (type === "d") return v.slice(0, 10);
    if ((type && type !== "n") || !v || Number.isNaN(Number(v))) return v;
    const kind = kinds[Number(attr(c, "s"))];
    if (kind === "percent") return `${Number((Number(v) * 100).toFixed(4))}%`;
    // Excel counts days from the end of 1899.
    if (kind && Number(v) >= 0) { const d = new Date(Math.round((Number(v) - 25569) * 86400) * 1000).toISOString(); return kind === "date" ? d.slice(0, 10) : d.slice(11, 16); }
    return String(Number(Number(v).toPrecision(12)));
  };
  return names.flatMap((s) => {
    const to = links.get([...s.attributes].find((a) => a.localName === "id")?.value ?? "") ?? "", page = xml(zip, to.startsWith("/") ? to.slice(1) : `xl/${to}`);
    const rows = all(page, "row").map((r) => { const out: string[] = []; for (const c of all(r, "c")) { const at = [...(/^[A-Z]+/.exec(attr(c, "r"))?.[0] ?? "")].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0); out[at ? at - 1 : out.length] = value(c); } return Array.from(out, (x) => x ?? ""); });
    const text = rowsText(rows);
    return text ? [`${names.length > 1 ? `Sheet: ${attr(s, "name")}\n` : ""}${text}`] : [];
  }).join("\n\n");
}
const pptx = (zip: Zip) => numbered(zip, /^ppt\/slides\/slide\d+\.xml$/).map((k, i) => {
  const page = xml(zip, k), loose = all(page, "p").filter((p) => !p.closest("tbl")).map((p) => all(p, "t").map((t) => t.textContent).join("").trim()).filter(Boolean);
  const tables = all(page, "tbl").map((t) => rowsText(all(t, "tr").map((r) => all(r, "tc").map((c) => all(c, "t").map((x) => x.textContent).join("")))));
  return `Slide ${i + 1}\n${[...loose, ...tables].join("\n")}`;
}).join("\n\n");

/** Reads a file in the browser, so only its words, or a smaller copy of its picture, ever leave it. */
export async function readFile(file: File): Promise<Read> {
  const kind = /\.(\w+)$/.exec(file.name)?.[1].toLowerCase() ?? "", name = file.name;
  if (file.size > 25_000_000) throw new Unread(`${name} is over 25 MB. Use a smaller copy.`);
  if (file.type.startsWith("image/") || isHeic(file)) return { name, text: "", pictures: [await picture(file)] };
  if (["doc", "xls", "ppt", "rtf", "odt", "pages", "numbers"].includes(kind)) throw new Unread(`${name} is in a format letterly can't read. Save it as a PDF, or as .docx, .xlsx or .pptx, and try again.`);
  const got = kind === "pdf" ? await pdf(file) : { pictures: [] as File[], text: kind === "docx" ? docx(await open(file)) : kind === "xlsx" ? xlsx(await open(file)) : kind === "pptx" ? pptx(await open(file)) : ["csv", "tsv"].includes(kind) ? rowsText(csvRows(await words(file))) : kind === "txt" || kind === "md" || file.type.startsWith("text/") ? await words(file) : "" };
  if (!got.text.trim() && !got.pictures.length) throw new Unread(`Letterly found nothing to read in ${name}. Try a photo, PDF, Word, Excel, PowerPoint, CSV or text file.`);
  return { name, ...got };
}
