/** Ready-made parts for a letter. They hold no facts, so nothing made up can end up in one. */
export type Snippet = { id: string; title: string; body: string };

export const SNIPPETS: Snippet[] = [
  {
    id: "od-request",
    title: "On-duty request",
    body: "We kindly request you to grant On-Duty (OD) attendance for the participating students and student coordinators listed below for the duration of the event.",
  },
  {
    id: "budget-table",
    title: "Budget table that adds itself up",
    body: "| Item | Quantity | Estimated Cost |\n| Refreshments & Hospitality | | |\n| Certificates & Printing | | |\n| Mementos / Speaker Honorarium | | |\n| **Total** | | =SUM(ABOVE) |",
  },
  {
    id: "formal-close",
    title: "Promise of good order",
    body: "We assure you that the event will be conducted in a disciplined and orderly manner without disrupting regular academic schedules. Thanking you in anticipation.",
  },
];
