import { because, said, spaced, TITLES, type Certificate, type Design, type Signer } from "@/lib/certificate";
import { FONTS } from "./layout";
import { qrSvg } from "./qr";
import { esc } from "./render";
import type { Context } from "./types";

/** A4 on its side. The app and the PDF share this, so what you see is what prints. */
export const CERT = { w: 297, h: 210 };
export const CERTIFICATE_CSS = `
.cert{position:relative;width:297mm;height:210mm;background:#fff;color:#1b1830;overflow:hidden;font-family:"Source Serif 4",Georgia,serif;text-align:center;box-sizing:border-box}
.cert *{box-sizing:border-box;margin:0;padding:0}
.cert-edge{position:absolute;inset:8mm;border:1.1mm solid #1b1830}
.cert-line{position:absolute;inset:10.6mm;border:.35mm solid #c2821a}
.cert-corner{position:absolute;width:15mm;height:15mm;background:#ffd23f;border:1.1mm solid #1b1830}
.cert-head{position:absolute;top:16mm;left:52mm;width:193mm;height:19mm;display:flex;align-items:center;justify-content:center}
.cert-head img{display:block;max-width:100%;max-height:100%}
.cert-head b{font-size:23pt;line-height:1.15;font-weight:700}
.cert-logos{position:absolute;top:39mm;left:28mm;right:28mm;height:25mm;display:flex;justify-content:space-between;align-items:center}
.cert-logos img{display:block;max-width:44mm;max-height:25mm}
.cert-text{position:absolute;top:41mm;left:30mm;right:30mm;height:108mm;display:flex;flex-direction:column;align-items:center;justify-content:space-between}
.cert .cert-text h2{font-family:inherit;font-size:31pt;line-height:1.1;font-weight:700;letter-spacing:-.01em;max-width:142mm;color:#1b1830}
.cert-to{font-size:13.5pt;line-height:1.3}
.cert-name{font-style:italic;line-height:1.15;max-width:215mm;padding:0 8mm 1.6mm;border-bottom:.5mm solid #c2821a;overflow-wrap:anywhere}
.cert-roll{font-size:12pt;line-height:1.2;margin-top:2mm}
.cert-why{line-height:1.45;max-width:222mm;overflow-wrap:anywhere;text-wrap:balance}
.cert-foot{position:absolute;left:26mm;right:26mm;bottom:15mm;display:flex;align-items:flex-end;gap:9mm}
.cert-code{width:46mm;flex:none;text-align:left;font:400 7.5pt/1.35 "Source Serif 4",Georgia,serif;display:grid;gap:1.2mm}
.cert-code svg{display:block;width:22mm;height:22mm}
.cert-code b{display:block;font-size:9.5pt;letter-spacing:.02em}
.cert-signs{flex:1;display:flex;justify-content:space-around;align-items:flex-start;gap:7mm}
.cert-sign{flex:1;max-width:62mm;border-top:.35mm solid #1b1830;padding-top:1.6mm;font-size:11pt;line-height:1.25;min-height:13mm;overflow-wrap:anywhere}
.cert-sign b{display:block;font-weight:700}
`;
export type CertificatePage = { certificate: Certificate; signers: Signer[]; context: Context; /** Where a code is checked, such as https://…/certificate. */ site: string };

/** One certificate. Long names and long events get smaller letters rather than running off the page. */
export function certificateHtml({ certificate: c, signers, context: x, site }: CertificatePage, url: (path: string) => string): string {
  const why = because(c), size = c.name.length <= 26 ? 31 : Math.max(17, (31 * 26) / c.name.length), length = why.before.length + why.event.length + why.after.length, small = length <= 230 ? 15 : length <= 340 ? 13 : 11.5;
  const club = x.club?.logo, dept = x.department?.logo, img = (a: { path: string } | null | undefined, alt: string) => (a ? `<img src="${esc(url(a.path))}" alt="${esc(alt)}">` : "<span></span>");
  const corner = (at: string) => `<div class="cert-corner" style="${at}"></div>`;
  return `<div class="cert"><div class="cert-edge"></div><div class="cert-line"></div>${corner("top:8mm;left:8mm")}${corner("top:8mm;right:8mm")}${corner("bottom:8mm;left:8mm")}${corner("bottom:8mm;right:8mm")}
<div class="cert-head">${x.letterhead ? img(x.letterhead, x.institution?.name ?? "") : `<b>${esc(x.institution?.name)}</b>`}</div>
<div class="cert-logos">${img(club, x.club?.name ?? "")}${img(dept, x.department?.name ?? "")}</div>
<div class="cert-text"><h2>${TITLES[c.kind]}</h2><p class="cert-to">This certificate is presented to</p>
<div><p class="cert-name" style="font-size:${size.toFixed(1)}pt">${esc(c.name)}</p>${c.roll ? `<p class="cert-roll">${esc(c.roll)}</p>` : ""}</div>
<p class="cert-why" style="font-size:${small}pt">${esc(why.before)} <b>${esc(why.event)}</b>${esc(why.after)}</p></div>
<div class="cert-foot"><div class="cert-code">${c.code ? qrSvg(`${site}/${c.code}`) : ""}<span>Scan to check it, or enter this code at ${esc(site.replace(/^https?:\/\//, ""))}<b>${esc(spaced(c.code) || "The code goes here")}</b></span></div>
<div class="cert-signs">${signers.filter((s) => s.post || s.name).map((s) => `<div class="cert-sign">${s.name ? `<b>${esc(s.name)}</b>` : ""}${esc(s.post)}</div>`).join("")}</div></div></div>`;
}

export const OWN_CSS = `
.own{position:relative;background:#fff;overflow:hidden}
.own *{box-sizing:border-box;margin:0;padding:0}
.own>img{position:absolute;inset:0;width:100%;height:100%;display:block}
.own-item{position:absolute;white-space:nowrap;line-height:1.25;overflow:visible}
.own-code{position:absolute;background:#fff;color:#1b1830;text-align:center;font-family:Arimo,Arial,sans-serif;font-weight:400;white-space:nowrap}
.own-code svg{display:block;width:100%;height:auto}
`;
/** One person's details on a design of the writer's own. */
export function ownHtml({ design: d, certificate: c, site }: { design: Design; certificate: Certificate; site: string }, url: (path: string) => string): string {
  return `<div class="own" style="width:${d.width}mm;height:${d.height}mm"><img src="${esc(url(d.path))}" alt="">${d.items.map((i) => {
    if (i.part === "code") return `<div class="own-code" style="left:${i.x}mm;top:${i.y}mm;width:${i.w}mm;padding:${i.w * 0.05}mm ${i.w * 0.05}mm ${i.w * 0.04}mm;font-size:${(i.w * 0.105).toFixed(2)}mm;line-height:1.35">${qrSvg(`${site}/${c.code || "000000000000"}`)}${esc(said("code", c) || "The code")}</div>`;
    return `<div class="own-item" data-fit style="left:${i.x}mm;top:${i.y}mm;width:${i.w}mm;font-size:${i.size}pt;line-height:${i.size * 1.25}pt;text-align:${i.align};font-family:${FONTS[i.font].css.replace(/"/g, "'")};font-weight:${i.bold ? 700 : 400};font-style:${i.italic ? "italic" : "normal"};color:${esc(i.color)}">${esc(said(i.part, c))}</div>`;
  }).join("")}</div>`;
}
/** Makes words that are too long for their place smaller. It also runs inside the PDF browser, so it stands on its own. */
export function fitWords(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>("[data-fit]").forEach((e) => {
    e.style.fontSize = e.dataset.size ??= e.style.fontSize;
    const range = document.createRange();
    range.selectNodeContents(e);
    const wide = range.getBoundingClientRect().width, room = e.getBoundingClientRect().width;
    if (wide > room && room > 0) e.style.fontSize = `calc(${e.dataset.size} * ${(room / wide) * 0.995})`;
  });
}
