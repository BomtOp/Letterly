import { readFile } from "node:fs/promises";
import path from "node:path";
import { eachCopy } from "./copies";
import { DOCUMENT_CSS } from "./css";
import { buildPages, findBreaks } from "./paginate";
import { chromeHtml, esc, flowHtml, pageSpec } from "./render";
import type { DocumentData, FontKey } from "./types";

const FILES: Record<FontKey, [pkg: string, family: string]> = {
  tinos: ["tinos", "Tinos"], arimo: ["arimo", "Arimo"], source: ["source-serif-4", "Source Serif 4"], figtree: ["figtree", "Figtree"],
};
// The same subsets a browser would load; ₹ lives in latin-ext.
const RANGE = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
  "latin-ext": "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
};
const cache = new Map<FontKey, Promise<string>>();

export function fontCss(key: FontKey): Promise<string> {
  let css = cache.get(key);
  if (!css) {
    const [pkg, family] = FILES[key];
    css = Promise.all((["latin", "latin-ext"] as const).flatMap((subset) => ([400, 700] as const).flatMap((weight) => (["normal", "italic"] as const).map(async (style) => {
      const file = path.join(process.cwd(), "node_modules/@fontsource", pkg, "files", `${pkg}-${subset}-${weight}-${style}.woff2`);
      const data = (await readFile(file)).toString("base64");
      return `@font-face{font-family:"${family}";font-style:${style};font-weight:${weight};src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${RANGE[subset]}}`;
    })))).then((all) => all.join(""));
    css.catch(() => cache.delete(key));
    cache.set(key, css);
  }
  return css;
}

/** A complete web page holding the finished document, or every copy of it, with nothing left to fetch. */
export async function standaloneHtml(d: DocumentData, images: Map<string, string>): Promise<string> {
  const url = (p: string) => images.get(p) ?? "";
  const spec = pageSpec(d.layout);
  // "<" is escaped so that nothing in a document can close the script element.
  const json = (x: unknown) => JSON.stringify(x).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
  // A picture may appear on every page of a hundred copies, so each travels once and the pages point to it.
  const pictures = new Map<string, number>();
  const pack = (html: string) => html.replace(/(?<=src=")data:image\/[^"]+/g, (p) => { if (!pictures.has(p)) pictures.set(p, pictures.size); return `picture:${pictures.get(p)}`; });
  const flows = eachCopy(d).map((c) => pack(flowHtml(c, url)));
  const chrome = [chromeHtml(d.layout, d, url, 0, 0), chromeHtml(d.layout, d, url, 1, 0)].map(pack);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>
${await fontCss(d.layout.font)}
@page{size:${spec.w}mm ${spec.h}mm;margin:0}
html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
${DOCUMENT_CSS}
.doc-page{break-after:page;break-inside:avoid}#root>:last-child>.doc-page:last-child{break-after:auto}
</style></head><body><div id="root"></div><script>
(async()=>{const __name=(f)=>f;const find=${findBreaks.toString()};const build=${buildPages.toString()};
const root=document.getElementById("root");
const pictures=${json([...pictures.keys()])}.map((p)=>{const at=p.indexOf(",");return URL.createObjectURL(new Blob([Uint8Array.from(atob(p.slice(at+1)),(c)=>c.charCodeAt(0))],{type:p.slice(5,p.indexOf(";"))}))});
const show=(s)=>s.replace(/src="picture:([0-9]+)"/g,(_,n)=>'src="'+pictures[n]+'"');
const flows=${json(flows)}.map(show),chrome=${json(chrome)}.map(show);
const probe=document.createElement("div");probe.className="doc doc-flow";probe.style.cssText=${json(spec.vars)};probe.innerHTML="<b>b\u20b9</b><i>i\u20b9</i>r\u20b9<b><i>x\u20b9</i></b>";document.body.append(probe);
await document.fonts.ready;await new Promise(r=>requestAnimationFrame(r));await document.fonts.ready;probe.remove();
const hold=document.createElement("div");hold.innerHTML=[...new Set(flows.join("").match(/<img[^>]*>/g))].join("");await Promise.all([...hold.querySelectorAll("img")].map(i=>i.decode().catch(()=>{})));
window.pageCount=0;for(const flow of flows){const copy=document.createElement("div");root.append(copy);window.pageCount+=build(copy,flow,chrome,${json(spec)},find);}
await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})));window.ready=true})().catch(e=>{window.failed=String(e)});
</script></body></html>`;
}
