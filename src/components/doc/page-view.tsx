"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { pageSize } from "@/engine/layout";
import { buildPages, findBreaks } from "@/engine/paginate";
import { chromeHtml, docVars, flowHtml, pageSpec } from "@/engine/render";
import type { DocumentData } from "@/engine/types";
import { brandUrl, small } from "@/lib/assets";
import { cn } from "@/lib/utils";

export const MM = 96 / 25.4;
/** Between the sheets in the editor, in pixels. */
export const SHEET_GAP = 30;
export type Links = Record<string, string>;
export const urlOf = (links: Links = {}, w: 640 | 1920 = 1920) => (path: string) => links[path] ?? small(brandUrl(path), w);

/** Load the one typeface a document uses, if it isn't Times. */
export async function loadFont(key: DocumentData["layout"]["font"]) {
  if (key === "arimo") await Promise.all([import("@fontsource/arimo/400.css"), import("@fontsource/arimo/700.css"), import("@fontsource/arimo/400-italic.css")]);
  if (key === "source") await Promise.all([import("@fontsource/source-serif-4/400.css"), import("@fontsource/source-serif-4/700.css"), import("@fontsource/source-serif-4/400-italic.css")]);
  if (key === "figtree") await Promise.all([import("@fontsource/figtree/400.css"), import("@fontsource/figtree/700.css"), import("@fontsource/figtree/400-italic.css")]);
}

/** The first page, small. No measuring, so a grid of these is cheap. */
export function Thumb({ data, links, className }: { data: DocumentData; links?: Links; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const { w, h } = pageSize(data.layout);
  const spec = pageSpec(data.layout);
  const url = urlOf(links, 640);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setScale(el.clientWidth / (w * MM));
    const ro = new ResizeObserver(fit); fit(); ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  useEffect(() => void loadFont(data.layout.font), [data.layout.font]);
  const html = useMemo(() => `<div style="display:contents;${docVars(data.layout).replace(/"/g, "'")}">${chromeHtml(data.layout, data, url, 0, 1)}</div><div class="doc-body doc-flow" style="top:${spec.first.top}mm;left:${spec.left}mm;right:${spec.right}mm;height:${spec.first.height}mm;clip-path:inset(-30mm -30mm 0);${docVars(data.layout).replace(/"/g, "'")}">${flowHtml(data, url)}</div>`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data]);
  return (
    <div ref={box} className={cn("doc relative w-full overflow-hidden bg-white", className)} style={{ aspectRatio: `${w}/${h}` }} aria-hidden inert>
      <div className="doc-page absolute left-0 top-0 origin-top-left" style={{ width: `${w}mm`, height: `${h}mm`, transform: `scale(${scale})`, visibility: scale ? "visible" : "hidden" }} dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}

/** The finished document, page by page, exactly as it prints. */
export function Pages({ data, links, onCount }: { data: DocumentData; links?: Links; onCount?: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);
  const { w, h } = pageSize(data.layout);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setScale(Math.min(1.1, (el.clientWidth - 14) / (w * MM)));
    const ro = new ResizeObserver(fit); fit(); ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  useEffect(() => {
    let live = true;
    const url = urlOf(links);
    const draw = () => {
      if (!live || !root.current) return;
      const n = buildPages(root.current, flowHtml(data, url), [chromeHtml(data.layout, data, url, 0, 0), chromeHtml(data.layout, data, url, 1, 0)], pageSpec(data.layout), findBreaks);
      setHeight(n * h * MM + (n - 1) * 28);
      onCount?.(n);
    };
    draw();
    void loadFont(data.layout.font).then(() => document.fonts.ready).then(draw);
    return () => { live = false; };
  }, [data, links, h, onCount]);
  return (
    <div ref={box} className="w-full">
      <div className="mx-auto" style={{ width: w * MM * scale, height: height * scale }}>
        <div ref={root} className="grid origin-top-left gap-7 [&>.doc-page]:shadow-page [&>.doc-page]:outline-2 [&>.doc-page]:outline-ink" style={{ width: `${w}mm`, transform: `scale(${scale})` }} />
      </div>
    </div>
  );
}
