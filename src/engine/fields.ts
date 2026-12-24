import type { DocumentData, TemplateField } from "./types";

/** Blanks Latterly fills in by itself, from the directory, the writer's profile and the college's details. */
export const BUILT_IN = {
  date: "Date",
  ref: "Reference number",
  photos: "Number of photographs",
  "recipient.name": "Recipient's name",
  "recipient.designation": "Recipient's designation",
  "recipient.department": "Recipient's department",
  "sender.name": "Your name",
  "sender.roll_no": "Your roll number",
  "sender.year_section": "Your year and section",
  "sender.designation": "Your designation",
  "sender.department": "Your department",
  "sender.phone": "Your phone",
  "sender.email": "Your email",
  "institution.name": "College name",
  "institution.address": "College address",
  "institution.city": "College city",
  "department.name": "Department",
  "club.name": "Club",
} as const;
export type BuiltInKey = keyof typeof BUILT_IN;
export const isBuiltIn = (k: string): k is BuiltInKey => Object.hasOwn(BUILT_IN, k);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** 2026-08-05 → 05 August 2026, the way the college writes it. */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m && MONTHS[+m[2] - 1] ? `${m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : iso;
}
export function clock(t: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return t;
  const h = +m[1];
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

export function formatValue(f: TemplateField | undefined, v: string): string {
  if (f?.type === "date") return longDate(v);
  if (f?.type === "time") return clock(v);
  return v;
}

export type Resolved = { text: string; label: string; builtIn: boolean };

type Source = Pick<DocumentData, "fields" | "values" | "context" | "date" | "ref" | "content">;
export function resolveField(key: string, d: Source): Resolved {
  if (isBuiltIn(key)) {
    let text = "";
    if (key === "date") text = longDate(d.date);
    else if (key === "ref") text = d.ref ?? "";
    else if (key === "photos") text = String(d.content.content.filter((n) => n.type === "photo").length);
    else {
      const [group, name] = key.split(".") as [keyof DocumentData["context"], string];
      const from = d.context[group] as Record<string, unknown> | null | undefined;
      text = typeof from?.[name] === "string" ? (from[name] as string) : "";
      if (key === "club.name" && text && d.context.club2?.name) text += ` and ${d.context.club2.name}`;
    }
    return { text, label: BUILT_IN[key], builtIn: true };
  }
  const f = d.fields.find((x) => x.key === key);
  return { text: formatValue(f, (d.values[key] ?? "").trim()), label: f?.label ?? key, builtIn: false };
}

/** Everything still blank that would stop a document being submitted. */
export function missing(d: Source, needsRecipient: boolean): string[] {
  const out = d.fields.filter((f) => f.required && !(d.values[f.key] ?? "").trim()).map((f) => f.label);
  if (needsRecipient && !d.context.recipient) out.unshift("Recipient");
  return out;
}
