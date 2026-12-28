import type { Node } from "./types";

const cellText = (cell: Node): string =>
  (cell.content ?? [])
    .map((p) => (p.content ?? []).map((c) => c.text ?? "").join(""))
    .join(" ")
    .trim();

const parseNum = (s: string): { value: number; currency: string } | null => {
  const m = /^([₹$€£])?\s*(-?\d[\d,]*(?:\.\d+)?)$/.exec(s.trim());
  if (!m) return null;
  const val = Number(m[2].replace(/,/g, ""));
  return Number.isFinite(val) ? { value: val, currency: m[1] ?? "" } : null;
};

const formatNum = (val: number, currency: string): string => {
  const formatted = Number.isInteger(val) ? val.toLocaleString("en-IN") : val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency ? `${currency}${formatted}` : formatted;
};

/**
 * Evaluates simple table formulas (`=SUM(ABOVE)`, `=AVG(ABOVE)`, `=COUNT(ABOVE)`) in a table node.
 * Returns a new table node with computed display text while preserving all structure.
 */
export function evaluateTableFormulas(table: Node): Node {
  if (table.type !== "table" || !table.content?.length) return table;
  const rows = table.content;
  let changed = false;

  const nextRows = rows.map((row, rIdx) => {
    const cells = row.content ?? [];
    const nextCells = cells.map((cell, cIdx) => {
      const raw = cellText(cell);
      const fm = /^=\s*(SUM|AVG|COUNT)\s*\(\s*ABOVE\s*\)\s*$/i.exec(raw);
      if (!fm) return cell;
      const fn = fm[1].toUpperCase();
      const nums: number[] = [];
      let currency = "";
      for (let i = 0; i < rIdx; i++) {
        const above = rows[i]?.content?.[cIdx];
        if (!above) continue;
        const parsed = parseNum(cellText(above));
        if (parsed) {
          nums.push(parsed.value);
          if (!currency && parsed.currency) currency = parsed.currency;
        }
      }
      const result =
        fn === "COUNT" ? String(nums.length)
        : fn === "AVG" ? formatNum(nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0, currency)
        : formatNum(nums.reduce((a, b) => a + b, 0), currency);
      changed = true;
      return { ...cell, content: [{ type: "paragraph", content: [{ type: "text", text: result, marks: [{ type: "bold" as const }] }] }] };
    });
    return { ...row, content: nextCells };
  });

  return changed ? { ...table, content: nextRows } : table;
}
