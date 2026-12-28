/** Reusable smart text snippets (built-in + user-saved in localStorage). */

export type Snippet = { id: string; title: string; body: string; custom?: boolean };

export const BUILT_IN_SNIPPETS: Snippet[] = [
  {
    id: "od-request",
    title: "On-Duty Attendance Clause",
    body: "We kindly request you to grant On-Duty (OD) attendance for the participating students and student coordinators listed below for the duration of the event.",
  },
  {
    id: "budget-table",
    title: "Event Budget Table (with Auto-Sum)",
    body: "| Item | Quantity | Estimated Cost |\n| Refreshments & Hospitality | 1 | ₹3,000 |\n| Certificates & Printing | 1 | ₹1,500 |\n| Mementos / Speaker Honorarium | 1 | ₹2,000 |\n| **Total** | | =SUM(ABOVE) |",
  },
  {
    id: "naac-outcome",
    title: "Post-Event Outcome Statement",
    body: "The session successfully bridged classroom theory with practical industry insights, equipping participants with actionable skills, confidence, and clarity on emerging opportunities.",
  },
  {
    id: "formal-close",
    title: "Formal Closing",
    body: "We assure you that the event will be conducted in a disciplined and orderly manner without disrupting regular academic schedules. Thanking you in anticipation.",
  },
];

const KEY = "letterly-snippets-v1";

export function loadSnippets(): Snippet[] {
  if (typeof window === "undefined") return BUILT_IN_SNIPPETS;
  try {
    const raw = localStorage.getItem(KEY);
    const custom = raw ? (JSON.parse(raw) as Snippet[]) : [];
    return [...BUILT_IN_SNIPPETS, ...custom.filter((s) => s?.id && s?.title && s?.body)];
  } catch {
    return BUILT_IN_SNIPPETS;
  }
}

export function saveCustomSnippet(title: string, body: string): Snippet[] {
  const next: Snippet = { id: `custom-${Date.now()}`, title: title.trim().slice(0, 60), body: body.trim().slice(0, 2000), custom: true };
  const existing = loadSnippets().filter((s) => s.custom);
  const updated = [...existing, next];
  try { localStorage.setItem(KEY, JSON.stringify(updated)); } catch { /* ignore quota */ }
  return [...BUILT_IN_SNIPPETS, ...updated];
}
