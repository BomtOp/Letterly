import type { DocContent, DocumentData, Node } from "./types";

/**
 * Automatically arranges consecutive photographs in a document:
 * adjacent portrait/square photos are paired side-by-side (`size: "half"`),
 * while wide landscape photos stay full-width (`size: "full"`).
 */
export function autoArrangePhotos(content: DocContent, files: DocumentData["files"]): DocContent {
  const nodes = content.content ?? [];
  const next: Node[] = nodes.map((n) => ({ ...n, ...(n.attrs ? { attrs: { ...n.attrs } } : {}) }));

  const isPortrait = (n: Node | undefined): boolean => {
    if (!n || n.type !== "photo") return false;
    const f = files[String(n.attrs?.id ?? "")];
    return !!f && f.h >= f.w * 0.85;
  };

  // A size or place set by hand would win over the layout chosen here.
  const settle = (n: Node) => { n.attrs = Object.fromEntries(Object.entries(n.attrs ?? {}).filter(([k]) => !["width", "ratio", "at"].includes(k))); };

  for (let i = 0; i < next.length; i++) {
    const cur = next[i];
    if (cur.type !== "photo") continue;
    settle(cur);
    if (isPortrait(cur) && isPortrait(next[i + 1])) {
      cur.attrs = { ...cur.attrs, size: "half" };
      settle(next[i + 1]);
      next[i + 1].attrs = { ...next[i + 1].attrs, size: "half" };
      i++;
    } else {
      cur.attrs = { ...cur.attrs, size: "full" };
    }
  }

  return { type: "doc", content: next };
}
