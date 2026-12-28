import type { PageSpec } from "./render";

/** `tail` marks a page that holds nothing but photographs placed by hand: it is only there if one of them still stands on it. */
export type Break = { unit: HTMLElement; node?: Text; offset?: number; y: number; tail?: boolean };

/**
 * Decide where pages end. The editor and the PDF both call this, so they always agree.
 * Must stay self-contained: its source is also sent to the browser that prints the PDF.
 */
export function findBreaks(flow: HTMLElement, spec: PageSpec): Break[] {
  const scale = flow.getBoundingClientRect().width / (spec.w - spec.left - spec.right);
  const origin = flow.getBoundingClientRect().top;
  const SKIP = "doc-marks", SPACER = "doc-spacer", FREE = "doc-free";

  // The smallest things that may move to the next page whole.
  const units: HTMLElement[] = [];
  const collect = (el: Element) => {
    for (const c of Array.from(el.children) as HTMLElement[]) {
      if (c.classList.contains(SKIP) || c.classList.contains(SPACER)) continue;
      if (!c.getClientRects().length) continue; // Hidden: it has no place on the page, and would be measured from the wrong corner.
      const wrap = c.classList.contains("tableWrapper");
      const answer = c.tagName === "P" ? c.querySelector(":scope > .chip-block, :scope > * > .chip-block") : null; // A long answer in the editor.
      if (answer) collect(answer);
      else if (/^(UL|OL|TBODY)$/.test(c.tagName) || c.tagName === "TABLE" || wrap) collect(c);
      else if (c.tagName !== "COLGROUP") units.push(c);
    }
  };
  collect(flow);
  const isForced = (el: HTMLElement) => el.classList.contains("doc-break") || el.querySelector(":scope > .doc-break") !== null;
  // A photograph placed by hand takes no room. One straight after a page break still begins that page.
  for (let i = 0; i < units.length; i++) if (units[i].classList.contains(FREE) && !(i && isForced(units[i - 1]))) units.splice(i--, 1);

  const breaks: Break[] = [];
  let start = 0;
  const limit = () => start + (breaks.length ? spec.rest.height : spec.first.height) * scale + 0.5;
  const box = (el: HTMLElement): { top: number; bottom: number } => {
    if (el.classList.contains(FREE)) { const y = box(units[units.indexOf(el) - 1]).bottom; return { top: y, bottom: y }; }
    const r = el.getBoundingClientRect(); return { top: r.top - origin, bottom: r.bottom - origin };
  };

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (i && isForced(units[i - 1])) { const y = box(u).top; breaks.push({ unit: u, y }); start = y; }
    if (u.classList.contains(FREE)) continue;
    let guard = 0;
    while (box(u).bottom > limit() && guard++ < 200) {
      const top = box(u).top;
      if (/^(P|LI)$/.test(u.tagName)) {
        const texts: Text[] = [];
        const walk = document.createTreeWalker(u, NodeFilter.SHOW_TEXT);
        for (let t = walk.nextNode(); t; t = walk.nextNode()) if ((t as Text).data.length) texts.push(t as Text);
        const total = texts.reduce((n, t) => n + t.data.length, 0);
        const at = (k: number): [Text, number] => { let j = 0; while (k >= texts[j].data.length) k -= texts[j++].data.length; return [texts[j], k]; };
        const range = document.createRange();
        const rect = (k: number) => {
          for (let q = k; q < total; q++) {
            const [t, o] = at(q); range.setStart(t, o); range.setEnd(t, o + 1);
            const rs = range.getClientRects();
            if (rs.length) { const r = rs[rs.length - 1]; return { top: r.top - origin, bottom: r.bottom - origin }; }
          }
          return { top: Infinity, bottom: Infinity };
        };
        const firstPast = (y: number) => { let lo = 0, hi = total; while (lo < hi) { const mid = (lo + hi) >> 1; if (rect(mid).bottom > y) hi = mid; else lo = mid + 1; } return lo; };
        if (total) {
          const line = parseFloat(getComputedStyle(u).lineHeight) * (flow.getBoundingClientRect().width / flow.offsetWidth || 1);
          const from = Math.max(top, start);
          let k = firstPast(limit());
          // Never leave one line alone at the top of the next page.
          if (k < total && box(u).bottom - rect(k).top < line * 1.5) k = firstPast(limit() - line);
          if (k > 0 && k < total && rect(k).top - from > line * 1.5) {
            const [node, offset] = at(k);
            const y = rect(k).top;
            breaks.push({ unit: u, node, offset, y });
            start = y;
            continue;
          }
        }
      }
      if (top <= start + 1) break; // Taller than a whole page and can't be split: let it run.
      // A heading stays with what it introduces.
      let j = i;
      // Photographs side by side move together.
      while (j > 0 && u.classList.contains("doc-photo") && units[j - 1].classList.contains("doc-photo") && Math.abs(box(units[j - 1]).top - top) < 1) j--;
      const leads = (a: HTMLElement, b: HTMLElement) => /^H[12]$/.test(a.tagName) || (a.tagName === "TR" && b.tagName === "TR" && a.parentElement === b.parentElement && a.firstElementChild?.tagName === "TH" && (j < 2 || units[j - 2].parentElement !== a.parentElement));
      while (j > 0 && leads(units[j - 1], units[j]) && box(units[j - 1]).top > start + 1) j--;
      const y = box(units[j]).top;
      breaks.push({ unit: units[j], y });
      start = y;
    }
  }
  for (const b of breaks) if (b.unit.classList.contains(FREE)) b.tail = units.slice(units.indexOf(b.unit)).every((u) => u.classList.contains(FREE) || isForced(u));
  return breaks;
}
/** The page a block ends on, which for a photograph is the page its own place in the text is on. */
export const pageOf = (el: Element, breaks: Break[]) => breaks.filter((b) => el.contains(b.unit) || b.unit.compareDocumentPosition(el) & 4).length;

/** Turn one long run of text into finished pages, for reading and printing. */
export function buildPages(root: HTMLElement, flowMarkup: string, chrome: string[], spec: PageSpec, find: typeof findBreaks): number {
  const make = (cls: string, css: string) => { const e = document.createElement("div"); e.className = cls; e.style.cssText = css; return e; };
  root.innerHTML = "";
  root.classList.add("doc");
  const flow = make("doc-flow", `${spec.vars};width:${spec.w - spec.left - spec.right}mm;display:flow-root`);
  flow.innerHTML = flowMarkup;
  // The logos hang above the first line, so they need a normal box to be measured in.
  const stage = make("doc-page", `width:${spec.w}mm;padding:${spec.first.top}mm ${spec.right}mm 0 ${spec.left}mm;overflow:visible`);
  flow.style.display = "block";
  stage.append(flow);
  root.append(stage);

  const breaks = find(flow, spec);
  const loose = Array.from(flow.querySelectorAll<HTMLElement>(":scope > .doc-free")).map((el) => ({ el, page: Math.max(0, Number(el.dataset.page) + breaks.filter((b) => b.unit === el || b.unit.compareDocumentPosition(el) & 4).length) }));
  const parts: DocumentFragment[] = [];
  for (const b of breaks) {
    const r = document.createRange();
    r.setStart(flow, 0);
    if (b.node) r.setEnd(b.node, b.offset!); else r.setEndBefore(b.unit);
    const list = b.unit.closest("ol");
    const part = r.extractContents();
    if (b.node) {
      let cut: Element | null = part.lastElementChild;
      while (cut && !/^(P)$/.test(cut.tagName)) cut = cut.lastElementChild;
      cut?.classList.add(getComputedStyle(b.unit).textAlign === "justify" ? "cut" : "cut-left");
    }
    // A table carried over keeps its column widths, and leaves nothing behind if none of its rows stayed.
    const table = b.unit.closest("table"), kept = table ? part.querySelectorAll("table") : null, above = kept?.[kept.length - 1];
    if (table && above && b.unit.tagName === "TR") {
      const cols = above.querySelector("colgroup");
      if (cols && !table.querySelector("colgroup")) table.prepend(cols.cloneNode(true));
      if (!above.querySelector("tr")) above.remove();
    }
    if (list && flow.contains(list)) {
      const lists = part.querySelectorAll("ol");
      const before = lists[lists.length - 1];
      if (before) list.start = (before.start || 1) + before.children.length - (b.node ? 1 : 0);
    }
    if (b.node) b.unit.closest("li")?.classList.add("cut-item");
    parts.push(part);
  }
  const rest = document.createDocumentFragment();
  while (flow.firstChild) rest.append(flow.firstChild);
  parts.push(rest);
  loose.forEach(({ el }) => el.remove());
  // Pages the text needs, and as many more as the photographs placed by hand stand on.
  const total = Math.max(parts.length - breaks.filter((b) => b.tail).length, ...loose.map((x) => x.page + 1));

  root.innerHTML = "";
  for (let i = 0; i < total; i++) {
    const page = make("doc-page", `width:${spec.w}mm;height:${spec.h}mm;${spec.vars}`);
    const at = i ? spec.rest : spec.first;
    page.innerHTML = (i ? chrome[1] : chrome[0]).replaceAll("%PAGE%", String(i + 1)).replaceAll("%PAGES%", String(total));
    const body = make("doc-body doc-flow", `${spec.vars};top:${at.top}mm;left:${spec.left}mm;right:${spec.right}mm;height:${at.height}mm`);
    if (parts[i]) body.append(parts[i]);
    page.append(body, ...loose.filter((x) => x.page === i).map((x) => x.el));
    root.append(page);
  }
  return total;
}
