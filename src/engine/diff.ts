import { resolveField } from "./fields";
import type { DocumentData, Node } from "./types";

export type DiffPart = { kind: "same" | "add" | "del"; text: string };

function nodeText(nodes: Node[], d: DocumentData): string {
  return nodes
    .map((n) => {
      if (n.type === "text") return n.text ?? "";
      if (n.type === "field") return resolveField(String(n.attrs?.key ?? ""), d).text || `{{${n.attrs?.key}}}`;
      if (n.type === "hardBreak") return "\n";
      if (n.type === "paragraph" || n.type === "heading") return `${nodeText(n.content ?? [], d)}\n`;
      if (n.content) return nodeText(n.content, d);
      return "";
    })
    .join("");
}

export const docPlainText = (d: DocumentData): string => nodeText(d.content.content ?? [], d).replace(/\n{3,}/g, "\n\n").trim();

/** Word-level LCS diff for clean redline comparisons between document versions. */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  const m = a.length, n = b.length;
  // Guard against huge quadratic tables on very long documents
  if (m * n > 250_000) {
    return before === after ? [{ kind: "same", text: after }] : [{ kind: "del", text: before }, { kind: "add", text: after }];
  }
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffPart[] = [];
  const push = (kind: DiffPart["kind"], text: string) => {
    const last = out.at(-1);
    if (last && last.kind === kind) last.text += text;
    else out.push({ kind, text });
  };
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { push("same", a[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push("del", a[i]); i++; }
    else { push("add", b[j]); j++; }
  }
  while (i < m) push("del", a[i++]);
  while (j < n) push("add", b[j++]);
  return out;
}
