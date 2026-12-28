/** One stylesheet for a page of a document. The app and the PDF both use it, so what you see is what prints. */
export const DOCUMENT_CSS = `
.doc{color:#000;text-align:left;font-kerning:normal;-webkit-font-smoothing:auto}
.doc *{box-sizing:border-box}
.doc-page{position:relative;background:#fff;overflow:hidden;color:#000}
.doc-body{position:absolute;overflow:visible}
.doc-flow{font-family:var(--doc-font);font-size:var(--doc-size);line-height:var(--doc-leading);color:#000;overflow-wrap:break-word;font-weight:400;letter-spacing:0;font-feature-settings:normal}
.doc-flow p,.doc-flow h1,.doc-flow h2,.doc-flow ul,.doc-flow ol,.doc-flow table,.doc-flow hr{margin:0 0 calc(var(--doc-size)*var(--doc-leading));padding:0}
.doc-flow p{text-align:justify;min-height:calc(var(--doc-size)*var(--doc-leading));white-space:pre-wrap}
.doc-flow h1{font-size:1.5em;line-height:1.2;font-weight:700;letter-spacing:0;margin-bottom:.55em}
.doc-flow h2{font-size:1.12em;line-height:1.25;font-weight:700;letter-spacing:0;margin-bottom:.5em}
.doc-flow ul{list-style:disc;padding-left:7mm}
.doc-flow ol{list-style:decimal;padding-left:7mm}
.doc-flow li{margin:0 0 .25em;padding:0}
.doc-flow li>p{margin:0}
.doc-flow li>ul,.doc-flow li>ol{margin:.25em 0 0}
.doc-flow strong{font-weight:700}
.doc-flow hr{border:0;border-top:.6pt solid #000;height:0}
.doc-flow table{width:100%;border-collapse:collapse;table-layout:fixed}
.doc-flow td,.doc-flow th{border:.6pt solid #000;padding:1.4mm 2mm;vertical-align:top;text-align:left;font-weight:400}
.doc-flow th{font-weight:700}
.doc-flow td p,.doc-flow th p{margin:0;text-align:left}
.doc-flow th p{font-weight:700}
.doc-flow .cut{margin-bottom:0;text-align-last:justify}
.doc-flow .cut-left{margin-bottom:0}
.doc-flow .cut-item{list-style:none}
.doc-marks{user-select:none;pointer-events:none}
.doc-mark{position:absolute}
.doc-mark,.doc-letterhead img{display:block;max-width:none}
.doc-letterhead{position:absolute}
.doc-letterhead img{width:100%;height:auto}
.doc-composed{display:flex;align-items:center;gap:5mm;border-bottom:.8pt solid #000;padding-bottom:2.5mm;font-family:var(--doc-font)}
.doc-composed img{height:17mm;width:auto}
.doc-composed b{display:block;font-size:17pt;line-height:1.15;font-weight:700}
.doc-composed span{display:block;font-size:9pt;line-height:1.35}
.doc-frame{position:absolute;border:.5pt solid #000;pointer-events:none}
.doc-foot{position:absolute;display:flex;gap:6mm;font-family:var(--doc-font);font-size:11pt;line-height:1.2}
.doc-signs{display:flex;flex-wrap:wrap;gap:8mm;margin:0 0 calc(var(--doc-size)*var(--doc-leading));break-inside:avoid}
.doc-signs[data-align=right]{justify-content:flex-end}.doc-signs[data-align=center]{justify-content:center}.doc-signs[data-align=spread]{justify-content:space-between}
.doc-sign{min-width:38mm;max-width:70mm}
.doc-signs[data-align=center] .doc-sign,.doc-signs[data-align=spread] .doc-sign{text-align:center}
.doc-sign-space{height:15mm;display:flex;align-items:flex-end}
.doc-signs[data-align=center] .doc-sign-space,.doc-signs[data-align=spread] .doc-sign-space{justify-content:center}
.doc-sign-space img{max-height:14mm;max-width:48mm;display:block}
.doc-mine{display:block;height:14mm;margin-bottom:1mm;text-align:left}
.doc-mine img{height:14mm;max-width:52mm;object-fit:contain;object-position:left bottom;display:block}
.doc-mine small,.doc-sign-space small{font:500 7.5pt/1.3 Figtree,sans-serif;color:#4a4562}
.doc-sign b{display:block;font-weight:700}
.doc-photo{display:inline-flex;flex-direction:column;vertical-align:top;width:var(--w);margin:0 var(--r) 4mm var(--l)}
.doc-photo img{display:block;width:100%;max-width:none;height:var(--h);object-fit:cover;object-position:var(--at)}
.doc-free{position:absolute;margin:0;visibility:hidden}
.doc-page>.doc-free,.ProseMirror>.doc-free{visibility:visible}
.doc-photo-cap{margin-top:1.5mm;font-size:.85em;font-style:italic;color:#333;text-align:center}
.doc-break{height:0;margin:0}
.doc-blank{white-space:pre}
.doc-watermark{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;user-select:none;overflow:hidden;z-index:999}
.doc-watermark span{font:700 72pt/1 Arimo,Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:rgba(0,0,0,.07);transform:rotate(-35deg);white-space:nowrap}
.doc-qr{position:absolute;display:flex;align-items:center;gap:2mm;pointer-events:none}
.doc-qr svg{width:13mm;height:13mm;display:block;border:.4pt solid #000}
.doc-qr span{font:500 6.5pt/1.25 Arimo,Arial,sans-serif;color:#333;max-width:28mm}
`;
