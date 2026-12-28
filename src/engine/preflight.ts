import { resolveField } from "./fields";
import type { DocumentData, Node } from "./types";

export type PreflightIssue = {
  id: string;
  severity: "warn" | "info";
  title: string;
  detail: string;
};

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"] as const;

function extractText(nodes: Node[], d: DocumentData): string {
  return nodes
    .map((n) => {
      if (n.type === "text") return n.text ?? "";
      if (n.type === "field") return resolveField(String(n.attrs?.key ?? ""), d).text || "";
      if (n.type === "hardBreak") return "\n";
      return n.content ? extractText(n.content, d) : "";
    })
    .join(" ");
}

/** Fast, 100% local pre-flight audit of a document before sending for approval or exporting. */
export function preflightCheck(d: DocumentData): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const text = extractText(d.content.content ?? [], d).replace(/\s+/g, " ").trim();

  // 1. Check weekday + date mismatches (e.g., "Friday, 14 August 2026")
  const dateRe = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)[,\s]+(\d{1,2})(?:st|nd|rd|th)?\s+(january|february|march|april|may|june|july|august|september|october|november|december)\s+(\d{4})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = dateRe.exec(text)) !== null) {
    const [, rawDay, rawDate, rawMonth, rawYear] = m;
    const monthIdx = MONTHS.indexOf(rawMonth.toLowerCase() as (typeof MONTHS)[number]);
    const dt = new Date(Date.UTC(Number(rawYear), monthIdx, Number(rawDate)));
    if (!Number.isNaN(dt.getTime())) {
      const actual = DAYS[dt.getUTCDay()];
      if (actual !== rawDay.toLowerCase()) {
        const cap = actual[0].toUpperCase() + actual.slice(1);
        issues.push({
          id: `date-${m.index}`,
          severity: "warn",
          title: `Date mismatch: ${m[0]}`,
          detail: `${rawDate} ${rawMonth} ${rawYear} is actually a ${cap}, not a ${rawDay}.`,
        });
      }
    }
  }

  // 2. Mentioned photographs / enclosures with 0 photos attached
  const photoCount = Object.keys(d.files).length;
  if (photoCount === 0 && /\b(photographs?\s+enclosed|enclosures?:\s*0?\s*photo|glimpses\s+of)\b/i.test(text)) {
    issues.push({
      id: "missing-photos",
      severity: "warn",
      title: "Photos mentioned, none added",
      detail: "The document mentions enclosed photographs, but no photos have been added yet.",
    });
  }

  // 3. Informal / casual markers in official correspondence
  if (/[!]{1,}/.test(text)) {
    issues.push({
      id: "exclamation",
      severity: "info",
      title: "Exclamation mark found",
      detail: "Formal letters usually avoid exclamation marks. Consider replacing with a full stop.",
    });
  }
  if (/\b(plz|pls|asap|thx|hey|bro|guys)\b/i.test(text)) {
    issues.push({
      id: "casual-words",
      severity: "warn",
      title: "Casual wording detected",
      detail: "Informal abbreviations or greetings were found. Use formal English before submitting.",
    });
  }

  // 4. Configured signatures in Layout but no [signatures] block on the page
  const hasSignBlock = (d.content.content ?? []).some((n) => n.type === "signatures");
  if ((d.layout.signatures?.length ?? 0) > 0 && !hasSignBlock) {
    issues.push({
      id: "missing-sign-block",
      severity: "info",
      title: "Signature space not placed on page",
      detail: "Signatories are set under Layout, but no signature block is inserted in the document.",
    });
  }

  return issues;
}
