import type { Certificate, Design } from "@/lib/certificate";
import { CERT, CERTIFICATE_CSS, certificateHtml, fitWords, OWN_CSS, ownHtml, type CertificatePage } from "./certificate";
import { esc } from "./render";
import { fontCss } from "./standalone";

export type Batch = { title: string; site: string; certificates: Certificate[] } & ({ design: Design } | { design: null; signers: CertificatePage["signers"]; context: CertificatePage["context"] });
export const paper = (b: Batch) => (b.design ? { w: b.design.width, h: b.design.height } : CERT);

/** Every certificate as one web page with nothing left to fetch. Each picture travels once, however many people there are. */
export async function certificatesHtml(b: Batch, images: Map<string, string>): Promise<string> {
  const used = [...images.keys()], json = (x: unknown) => JSON.stringify(x).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ");
  const url = (path: string) => (images.has(path) ? `picture:${used.indexOf(path)}` : ""), { w, h } = paper(b);
  const all = b.certificates.map((certificate) => (b.design ? ownHtml({ design: b.design, certificate, site: b.site }, url) : certificateHtml({ certificate, signers: b.signers, context: b.context, site: b.site }, url)));
  const fonts = b.design ? [...new Set([...b.design.items.map((i) => i.font), "arimo" as const])] : ["source" as const];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(b.title)}</title><style>
${(await Promise.all(fonts.map(fontCss))).join("")}
@page{size:${w}mm ${h}mm;margin:0}
html,body{margin:0;padding:0;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
${b.design ? OWN_CSS : CERTIFICATE_CSS}
body>div{break-after:page;break-inside:avoid}body>div:last-of-type{break-after:auto}
</style></head><body><script>
(async()=>{const __name=(f)=>f;const fit=${fitWords.toString()};const pictures=${json(used.map((p) => images.get(p)))}.map((p)=>{const at=p.indexOf(",");return URL.createObjectURL(new Blob([Uint8Array.from(atob(p.slice(at+1)),(c)=>c.charCodeAt(0))],{type:p.slice(5,p.indexOf(";"))}))});
document.body.innerHTML=${json(all.join(""))}.replace(/src="picture:([0-9]+)"/g,(_,n)=>'src="'+pictures[n]+'"');
await document.fonts.ready;await new Promise(r=>requestAnimationFrame(r));await document.fonts.ready;fit(document);await Promise.all([...document.images].map((i)=>i.decode().catch(()=>{})));window.ready=true})().catch(e=>{window.failed=String(e)});
</script></body></html>`;
}
