/**
 * The library Letterly starts with. Wording only: every name, number and date is a blank the writer, the directory
 * or the college's own details fill in. After editing, run `npm run templates` to write the migration.
 */
import type { TemplateField } from "../src/engine/types";

type Role = "super_admin" | "management" | "hod" | "faculty" | "club_head" | "student" | "member";
export type Seed = {
  slug: string; name: string; description: string;
  category: string; collection: string; chain: "hod" | "hod_principal" | "club" | "report" | "principal";
  recipient?: boolean; /** Where it stands among the few shown first. */ pinned?: number; roles?: Role[]; /** One of the papers every event has. These are made from the event, not picked from the library. */ paper?: "letter" | "duty" | "budget" | "report"; fields: TemplateField[]; layout?: object; body: string;
};

const t = (key: string, label: string, hint = "", required = true): TemplateField => ({ key, label, type: "text", required, hint });
const long = (key: string, label: string, hint = "", required = true): TemplateField => ({ key, label, type: "textarea", required, hint });
const day = (key: string, label: string): TemplateField => ({ key, label, type: "date", required: true });
const time = (key: string, label: string): TemplateField => ({ key, label, type: "time", required: true });
const count = (key: string, label: string): TemplateField => ({ key, label, type: "number", required: true });

const STAFF: Role[] = ["super_admin", "management", "hod", "faculty"];
const STAFF_AND_CLUBS: Role[] = [...STAFF, "club_head"];

const TO = `**Date:** {{date}}

**To
{{recipient.designation}}**
{{recipient.department}}
{{institution.name}}
{{institution.address}}
{{institution.city}}`;
const STUDENT_CLOSE = `**Thanking you.**

Yours faithfully,

**{{sender.name}}**
{{sender.roll_no}}
{{sender.year_section}}
{{sender.department}}`;
const CLUB_CLOSE = `**Thanking you.**

Yours faithfully,

**{{sender.name}}**
{{sender.designation}}
On behalf of {{club.name}}`;
const OWN_CLOSE = `Yours sincerely,

**{{sender.name}}**
{{sender.designation}}`;
const OFFICE_HEAD = `**Ref:** {{ref}}
**Date:** {{date}}`;

/** The last page of words in every report the college files: who wrote it, how many photographs, and three people's signatures. */
const REPORT_CLOSE = `---

**Report Prepared By:**
**{{sender.name}}**
{{sender.designation}}
{{club.name}}

**Enclosures:** {{photos}} Photographs

**Any remark/suggestion:**

{{remarks}}

[space]

[signatures:spread]

[page]`;
const REPORT_LAYOUT = { leading: 1.4, marks: [], signatures: [{ role: "faculty", label: "Sign of Organizing Faculty" }, { role: "hod", label: "Sign of HOD" }, { role: "management", label: "Approved by Director" }] };
const REPORT_HEAD = (on: string) => `# ^ POST-EVENT REPORT

**Name of the Event:** {{event}}
**Event Date:** {{${on}}}
**Report Submitted:** {{date}}`;

export const TEMPLATES: Seed[] = [
  {
    slug: "leave-letter", name: "Leave letter", description: "Ask for leave for one or more days, with the reason.", category: "leave", collection: "student", chain: "hod",
    fields: [day("from", "First day of leave"), day("to", "Last day of leave"), long("reason", "Reason", "A sentence is enough: I have to attend a family function in my home town")],
    body: `${TO}

**Subject: Request for leave from {{from}} to {{to}}**

**Respected Sir/Madam,**

I am a student of {{sender.department}}, roll number {{sender.roll_no}}. I request you to grant me leave from **{{from}}** to **{{to}}**.

{{reason}}

I will complete the classwork and submissions I miss during this period. I request you to kindly approve my leave.

${STUDENT_CLOSE}`,
  },
  {
    slug: "medical-leave", name: "Medical leave", description: "Leave on health grounds, with the certificate you are attaching.", category: "leave", collection: "student", chain: "hod",
    fields: [day("from", "First day of leave"), day("to", "Last day of leave"), t("proof", "Document attached", "For example: medical certificate")],
    body: `${TO}

**Subject: Request for medical leave from {{from}} to {{to}}**

**Respected Sir/Madam,**

I was unable to attend classes from **{{from}}** to **{{to}}** for health reasons, and I request you to treat this period as medical leave.

I have attached the following in support of this request: {{proof}}.

I will make up the work I have missed. I request you to kindly consider my attendance for this period.

${STUDENT_CLOSE}`,
  },
  {
    slug: "permission-letter", name: "Permission letter", description: "Ask to use a room, stay late, or carry out an activity on campus.", category: "permission", collection: "student", chain: "hod",
    fields: [t("purpose", "What you need permission for", "to use the seminar hall for a rehearsal"), long("details", "Details", "What will happen, who is involved, and anything you need"), day("from", "From"), day("to", "To"), t("venue", "Place")],
    body: `${TO}

**Subject: Request for permission {{purpose}}**

**Respected Sir/Madam,**

We, the undersigned students of {{sender.department}}, kindly request your permission {{purpose}} at **{{venue}}** from {{from}} to {{to}}.

{{details}}

We assure you that the space will be used responsibly, and that discipline will be maintained throughout. We shall be grateful for your kind consideration and support.

${STUDENT_CLOSE}`,
  },
  {
    slug: "on-duty-request", name: "On-duty request", description: "Ask for attendance while you represent the college.", category: "on_duty", collection: "student", chain: "hod",
    fields: [t("event", "Event"), t("host", "Where it is held"), day("from", "From"), day("to", "To"), long("students", "Students", "One on each line: name, roll number")],
    body: `${TO}

**Subject: Request for on-duty attendance for {{event}}**

**Respected Sir/Madam,**

We will be taking part in **{{event}}** at {{host}} from {{from}} to {{to}}, representing the college.

The students taking part are:

{{students}}

We request you to grant us on-duty attendance for these days. We will submit proof of participation when we return.

${STUDENT_CLOSE}`,
  },
  {
    slug: "bonafide-request", name: "Bonafide request", description: "Ask the college for a bonafide certificate.", category: "bonafide", collection: "student", chain: "hod_principal",
    fields: [t("purpose", "What it is for", "a passport application"), t("year", "Academic year", "2026-27")],
    body: `${TO}

**Subject: Request for a bonafide certificate**

**Respected Sir/Madam,**

I am studying in {{sender.department}} during the academic year {{year}}. My roll number is **{{sender.roll_no}}**.

I need a bonafide certificate for {{purpose}}. I request you to kindly issue it at the earliest.

${STUDENT_CLOSE}`,
  },
  {
    slug: "bonafide-certificate", name: "Bonafide certificate", description: "Certify that someone is a student of the college.", category: "bonafide", collection: "faculty", chain: "principal", recipient: false, roles: STAFF,
    layout: { signatures: [{ role: "management", label: "Principal" }] },
    fields: [t("student", "Student's name"), t("roll", "Roll number"), t("programme", "Programme and year"), t("year", "Academic year", "2026-27"), t("purpose", "What it is for")],
    body: `${OFFICE_HEAD}

# ^ Bonafide certificate

This is to certify that **{{student}}**, bearing roll number **{{roll}}**, is a bonafide student of {{institution.name}}, studying {{programme}} during the academic year {{year}}.

This certificate is issued at the student's request for {{purpose}}.

[signatures:right]`,
  },
  {
    slug: "event-proposal", name: "Event proposal", description: "Everything the college needs to approve an event: aim, plan, budget and requirements.", category: "event_proposal", collection: "event", chain: "club", roles: STAFF_AND_CLUBS,
    fields: [
      t("event", "Event name"), day("on", "Date"), time("start", "Starts"), time("end", "Ends"), t("venue", "Place", "Seminar Hall, Main Block"),
      long("about", "About the event", "What will happen, who it is for, and what students will gain."),
      long("needs", "What you need from the college", "- A projector and two microphones", false),
      long("students", "Students organising it", "- Name, roll number", false),
    ],
    body: `${TO}

**Subject: Request for permission to conduct {{event}}**

**Respected Sir/Madam,**

{{club.name}} kindly requests your permission to conduct **{{event}}** on **{{on}}**, from {{start}} to {{end}}, at **{{venue}}**.

{{about}}

## For the event we request:

{{needs}}

## The students organising it are:

{{students}}

We assure you that the venue will be used responsibly, and that proper discipline will be maintained throughout. We shall be grateful for your kind consideration and support.

${CLUB_CLOSE}`,
  },
  {
    slug: "event-permission", pinned: 1, name: "Event permission letter", description: "A one-page request to hold a club event.", category: "permission", collection: "event", chain: "club", roles: STAFF_AND_CLUBS,
    fields: [t("event", "Event name"), day("on", "Date"), time("start", "Starts"), time("end", "Ends"), t("venue", "Place"), long("about", "About the event")],
    body: `${TO}

**Subject: Request for permission to conduct {{event}}**

**Respected Sir/Madam,**

{{club.name}} kindly requests your permission to conduct **{{event}}** on {{on}}, from {{start}} to {{end}}, at **{{venue}}**.

{{about}}

We will take responsibility for discipline, safety and leaving the place as we found it. We shall be grateful for your approval.

${CLUB_CLOSE}`,
  },
  {
    slug: "club-letter", pinned: 2, name: "Club letter", description: "A general letter from a club, with the club's logo.", category: "club", collection: "club", chain: "club", roles: STAFF_AND_CLUBS,
    fields: [t("subject", "Subject"), long("message", "Message")],
    body: `${TO}

**Subject: {{subject}}**

**Respected Sir/Madam,**

{{message}}

${CLUB_CLOSE}`,
  },
  {
    slug: "normal-letter", pinned: 3, name: "Normal letter", description: "A plain formal letter: who it is to, the subject, and what you want to say.", category: "administrative", collection: "letterhead", chain: "hod",
    fields: [t("subject", "Subject", "Request for a duplicate identity card"), long("message", "Message", "Say what you are asking for, why, and by when.")],
    body: `${TO}

**Subject: {{subject}}**

**Respected Sir/Madam,**

{{message}}

**Thanking you.**

Yours faithfully,

**{{sender.name}}**
{{sender.designation}}
{{sender.roll_no}}
{{sender.year_section}}
{{sender.department}}`,
  },
  {
    slug: "club-recruitment", name: "Club recruitment notice", description: "Invite students to apply for a club's teams.", category: "club", collection: "club", chain: "club", recipient: false, roles: STAFF_AND_CLUBS,
    fields: [t("teams", "Teams recruiting"), t("who", "Who can apply", "Second and third year students"), t("how", "How to apply"), day("last", "Last day to apply")],
    body: `**Date:** {{date}}

# ^ {{club.name}} is recruiting

{{club.name}} invites applications for the following teams: **{{teams}}**.

| Detail | Information |
| Who can apply | {{who}} |
| How to apply | {{how}} |
| Last day to apply | {{last}} |

Shortlisted students will be told the date and place of the interview.

**{{sender.name}}**
{{sender.designation}}
{{club.name}}`,
  },
  {
    slug: "sponsorship-request", name: "Sponsorship request", description: "Invite a company to support an event.", category: "sponsorship", collection: "event", chain: "club", recipient: false, roles: STAFF_AND_CLUBS,
    fields: [t("company", "Company"), t("contact", "Contact person and designation"), t("event", "Event name"), day("on", "Date"), count("people", "Expected number of people"), long("about", "About the event"), long("offer", "What the sponsor receives", "Logo on posters, a stall, time on stage"), t("ask", "Support requested")],
    body: `**Date:** {{date}}

**To
{{contact}}**
{{company}}

**Subject: Invitation to sponsor {{event}}**

**Dear Sir/Madam,**

{{club.name}} of {{institution.name}} is organising **{{event}}** on {{on}}, and expects about {{people}} people to take part.

{{about}}

We would be glad to have {{company}} with us as a sponsor. In return, we offer:

{{offer}}

We request your support of **{{ask}}**. We would be happy to meet you and answer any questions.

${CLUB_CLOSE}
{{sender.phone}}
{{sender.email}}`,
  },
  {
    slug: "official-circular", name: "Official circular", description: "An instruction or announcement to students or staff.", category: "circular", collection: "faculty", chain: "principal", recipient: false, roles: STAFF,
    layout: { signatures: [{ role: "management", label: "Principal" }] },
    fields: [t("audience", "Who it is for", "All students of second year"), t("subject", "Subject"), long("message", "Message")],
    body: `${OFFICE_HEAD}

# ^ Circular

**To:** {{audience}}

**Subject: {{subject}}**

{{message}}

[signatures:right]`,
  },
  {
    slug: "meeting-notice", name: "Meeting notice", description: "Call a meeting, with its agenda.", category: "circular", collection: "faculty", chain: "hod", recipient: false, roles: STAFF,
    layout: { signatures: [{ role: "hod", label: "Head of Department" }] },
    fields: [t("audience", "Who should attend"), t("meeting", "Meeting"), day("on", "Date"), time("at", "Time"), t("venue", "Place"), long("agenda", "Agenda", "One item on each line")],
    body: `${OFFICE_HEAD}

# ^ Meeting notice

**To:** {{audience}}

You are requested to attend the {{meeting}} on **{{on}}** at **{{at}}** in **{{venue}}**.

## Agenda

{{agenda}}

[signatures:right]`,
  },
  {
    // Follows the reports the college already files: details first, then description, outcome and conclusion, the particulars, who signs, and photographs two or four to a page.
    slug: "event-report", pinned: 4, name: "Post-event report", description: "What happened, who spoke and what students gained, with the particulars, three signatures and pages of photographs.", category: "event_report", collection: "event", chain: "report", recipient: false, roles: STAFF_AND_CLUBS,
    layout: REPORT_LAYOUT,
    fields: [
      t("event", "Name of the event", "Orientation Programme for First Year Students"), day("on", "Event date"), time("at", "Time"), t("venue", "Venue", "Seminar Hall, Main Block"),
      t("purpose", "Why it was held", "to welcome new students and introduce the departments"),
      t("speaker", "Speaker or chief guest", "Name, with title", false), t("post", "Their designation or qualifications", "Head of Placements, Lakeside University", false),
      t("participants", "Participants", "First and second year students, and faculty"),
      long("description", "Event description", "How it opened, who spoke and what each one said, what students took part in, and how it closed. Leave an empty line between paragraphs."),
      long("topics", "Major areas addressed", "- Building confidence\n- Working in a team", false),
      long("outcomes", "Outcome of the event", "What students now know or can do. Start a line with a dash to make a list."), long("conclusion", "Conclusion", "One paragraph on how it went, and who made it possible."), long("remarks", "Remarks or suggestions", "Usually left empty, to be written in by hand.", false),
    ],
    body: `${REPORT_HEAD("on")}

## Event Description

The **{{event}}** was successfully conducted on **{{on}}** at **{{at}}** in the **{{venue}}**, **{{institution.name}}**. It was organised {{purpose}}.

The gathering was addressed by **{{speaker}}**.

{{description}}

## Major Areas Addressed

{{topics}}

## Outcome of the Event

{{outcomes}}

## Conclusion

{{conclusion}}

| Particulars | Details |
| **Name of the Event** | {{event}} |
| **Date** | {{on}} |
| **Time** | {{at}} |
| **Venue** | {{venue}} |
| **Speaker or Chief Guest** | {{speaker}} |
| **Designation** | {{post}} |
| **Institution** | {{institution.name}} |
| **Participants** | {{participants}} |

${REPORT_CLOSE}`,
  },
  {
    slug: "expert-talk-report", name: "Expert talk report", description: "For a talk or guest lecture: the speaker and their qualifications, the areas covered, and what students gained.", category: "event_report", collection: "event", chain: "report", recipient: false, roles: STAFF_AND_CLUBS,
    layout: REPORT_LAYOUT,
    fields: [
      t("event", "Title of the talk", "Future Ready Skills for New Engineers"), day("on", "Event date"), time("at", "Time"), t("venue", "Venue", "Auditorium, Main Block"),
      t("speaker", "Keynote speaker", "Name, with title"), t("qualifications", "Their qualifications", "M.A. in Psychology, MBA"), t("participants", "Participants", "Students and faculty members"),
      t("purpose", "Aim of the talk", "equipping students with communication and life skills"),
      long("description", "What the speaker covered", "The main points, the examples used, and how students responded. Leave an empty line between paragraphs."),
      long("topics", "Major areas addressed", "- Building confidence\n- Working in a team"),
      long("outcomes", "What participants gained", "- Greater confidence\n- Better communication"), long("conclusion", "Conclusion", "One paragraph on how useful the talk was."), long("remarks", "Remarks or suggestions", "Usually left empty, to be written in by hand.", false),
    ],
    body: `# ^ POST-EVENT REPORT

**Name of the Event:** An Expert Talk on “{{event}}”
**Event Date:** {{on}}
**Report Submitted:** {{date}}

## Event Description

The **Expert Talk on “{{event}}”** was successfully conducted on **{{on}}** at **{{at}}** at the **{{venue}}**, **{{institution.name}}**.

The session was organised with the objective of {{purpose}}. It was delivered by **{{speaker}}**, who served as the **Keynote Speaker** and holds qualifications including **{{qualifications}}**.

{{description}}

## Major Areas Addressed During the Session

{{topics}}

## Event Outcome

The participants gained valuable insights into:

{{outcomes}}

{{conclusion}}

| Particulars | Details |
| **Name of the Event** | Expert Talk on “{{event}}” |
| **Date** | {{on}} |
| **Time** | {{at}} |
| **Venue** | {{venue}} |
| **Keynote Speaker** | {{speaker}} |
| **Qualifications** | {{qualifications}} |
| **Institution** | {{institution.name}} |
| **Participants** | {{participants}} |

${REPORT_CLOSE}`,
  },
  {
    slug: "recruitment-report", name: "Club recruitment report", description: "For a club's recruitment drive: how candidates were chosen, the numbers, and photographs of the interviews.", category: "event_report", collection: "event", chain: "report", recipient: false, roles: STAFF_AND_CLUBS,
    layout: REPORT_LAYOUT,
    fields: [
      t("event", "Name of the event", "Club Recruitment Interviews"), t("tenure", "Academic tenure", "2026–27"), t("dates", "Interview dates", "30 and 31 July 2026"), t("eligible", "Who could apply", "Second and third year B.Tech students"),
      count("registered", "Registrations received"), count("selected", "Members selected"),
      long("description", "How it was run", "The rounds, the domains, and what interviewers looked for."), long("outcomes", "Outcome of the event", "What the new members will take on."), long("remarks", "Remarks or suggestions", "Usually left empty, to be written in by hand.", false),
    ],
    body: `${REPORT_HEAD("dates")}

## Event Description

The **{{event}}** for the **{{tenure}}** tenure were successfully conducted on **{{dates}}** by **{{club.name}}**, **{{institution.name}}**. The process was open to **{{eligible}}**.

A total of **{{registered}}** registrations were received. After careful evaluation of every candidate, **{{selected}}** students were selected as members of **{{club.name}}**.

{{description}}

## Outcome of the Event

{{outcomes}}

| Particulars | Details |
| **Eligible Students** | {{eligible}} |
| **Interview Dates** | {{dates}} |
| **Registrations Received** | {{registered}} |
| **Members Selected** | {{selected}} |

${REPORT_CLOSE}`,
  },
  ...(["Participation", "Appreciation"] as const).map((kind): Seed => ({
    slug: `certificate-of-${kind.toLowerCase()}`, name: `Certificate of ${kind.toLowerCase()}`,
    description: kind === "Participation" ? "For people who took part in an event." : "Thank a volunteer, judge or speaker.",
    category: "certificate", collection: "event", chain: "club", recipient: false, roles: STAFF_AND_CLUBS,
    fields: [t("name", "Name on the certificate"), t("event", "Event"), day("on", "Date"), ...(kind === "Appreciation" ? [t("role", "What they did", "volunteering as stage coordinator")] : [])],
    layout: {
      signatures: [{ role: "club_head", label: "Club Head" }, { role: "hod", label: "Head of Department" }, { role: "management", label: "Principal" }],
      orientation: "landscape", size: 15, leading: 1.5, margins: { top: 62, right: 38, bottom: 20, left: 38 },
      header: { mode: "banner", left: 57, top: 13, width: 183 }, marksBox: { top: 36, edge: 22, height: 26 }, footer: { show: false },
      frame: { show: true, inset: { top: 8, right: 8, bottom: 8, left: 8 } },
    },
    body: `# ^ Certificate of ${kind.toLowerCase()}

^ This certificate is presented to

# ^ {{name}}

^ ${kind === "Participation" ? "for taking part in" : "in appreciation of {{role}} at"} **{{event}}**, organised by {{club.name}}
^ at {{institution.name}} on {{on}}.

[signatures:spread]`,
  })),
  {
    slug: "faculty-letter", name: "Faculty letter", description: "A formal letter from a member of staff.", category: "administrative", collection: "faculty", chain: "hod_principal", roles: STAFF,
    fields: [t("subject", "Subject"), long("message", "Message")],
    body: `${TO}

**Subject: {{subject}}**

**Respected Sir/Madam,**

{{message}}

**Thanking you.**

Yours sincerely,

**{{sender.name}}**
{{sender.designation}}
{{sender.department}}`,
  },
  {
    slug: "faculty-leave", name: "Staff leave application", description: "Leave for faculty, with class arrangements.", category: "leave", collection: "faculty", chain: "hod_principal", roles: STAFF,
    fields: [t("kind", "Kind of leave", "Casual leave"), day("from", "From"), day("to", "To"), long("reason", "Reason"), long("cover", "Class arrangements", "Who takes which class")],
    body: `${TO}

**Subject: Application for {{kind}} from {{from}} to {{to}}**

**Respected Sir/Madam,**

I request you to grant me {{kind}} from **{{from}}** to **{{to}}**.

{{reason}}

The following arrangements have been made for my classes:

{{cover}}

Yours sincerely,

**{{sender.name}}**
{{sender.designation}}
{{sender.department}}`,
  },
  {
    slug: "office-order", name: "Office order", description: "Appoint a committee or assign duties.", category: "administrative", collection: "faculty", chain: "principal", recipient: false, roles: ["super_admin", "management", "hod"],
    layout: { signatures: [{ role: "management", label: "Principal" }] },
    fields: [t("subject", "Subject"), long("order", "Order"), day("effective", "Takes effect on"), long("copies", "Copies to", "One on each line", false)],
    body: `${OFFICE_HEAD}

# ^ Office order

**Subject: {{subject}}**

{{order}}

This order takes effect on **{{effective}}**.

[signatures:right]

**Copy to:**
{{copies}}`,
  },
  {
    slug: "guest-invitation", name: "Guest invitation", description: "Invite a chief guest or speaker to an event.", category: "administrative", collection: "event", chain: "club", recipient: false, roles: STAFF_AND_CLUBS,
    fields: [t("guest", "Guest's name"), t("guest_title", "Guest's designation and organisation"), t("event", "Event"), day("on", "Date"), time("at", "Time"), t("venue", "Place"), long("about", "About the event and the guest's part in it")],
    body: `**Date:** {{date}}

**To
{{guest}}**
{{guest_title}}

**Subject: Invitation to {{event}}**

**Respected Sir/Madam,**

On behalf of {{institution.name}}, {{club.name}} is pleased to invite you to **{{event}}** on {{on}} at {{at}}, in {{venue}}.

{{about}}

Your presence would mean a great deal to our students. We look forward to welcoming you.

${CLUB_CLOSE}`,
  },
  {
    slug: "department-letter", name: "Department letter", description: "A letter on the department's letterhead.", category: "administrative", collection: "department", chain: "hod", roles: STAFF, layout: { marks: [{ slot: "department" }], signatures: [{ person_id: "sender" }] },
    fields: [t("subject", "Subject"), long("message", "Message")],
    body: `${OFFICE_HEAD}

**To
{{recipient.designation}}**
{{recipient.department}}
{{institution.name}}
{{institution.address}}
{{institution.city}}

**Subject: {{subject}}**

**Respected Sir/Madam,**

{{message}}

Yours sincerely,

[signatures:left]`,
  },
  {
    slug: "college-letterhead", name: "College letterhead", description: "The official letterhead with an empty page. Write anything.", category: "administrative", collection: "letterhead", chain: "principal", recipient: false, roles: STAFF, layout: { marks: [] }, fields: [],
    body: `**Date:** {{date}}

Start writing here.

${OWN_CLOSE}`,
  },
  {
    slug: "department-letterhead", name: "Department letterhead", description: "College letterhead with your department's logo, and an empty page.", category: "administrative", collection: "letterhead", chain: "hod", recipient: false, layout: { marks: [{ slot: "department" }] }, fields: [],
    body: `**Date:** {{date}}

Start writing here.

${OWN_CLOSE}`,
  },
  {
    slug: "club-letterhead", name: "Club letterhead", description: "College letterhead with your club's and department's logos, and an empty page.", category: "club", collection: "letterhead", chain: "club", recipient: false, roles: STAFF_AND_CLUBS, fields: [],
    body: `**Date:** {{date}}

Start writing here.

${OWN_CLOSE}`,
  },
];

const MADE_FOR = `| Detail | Information |
| Event | {{event}} |
| Date | {{dates}} |
| Time | {{times}} |
| Venue | {{venue}} |
| Expected number of people | {{people}} |`;
/** What an event is made of. The event fills every blank it can, and keeps them in step when a date or a venue changes. */
export const EVENT_PAPERS: Seed[] = [
  {
    slug: "event-paper-letter", paper: "letter", name: "Event: permission letter", description: "Made from an event. Asks permission to hold it, with its details in a table.", category: "permission", collection: "event", chain: "club",
    fields: [t("event", "Event name"), t("dates", "Date", "28 April 2027 to 30 April 2027"), t("times", "Time", "10:00 AM to 4:00 PM", false), t("venue", "Venue"), t("people", "Expected number of people", "", false), long("about", "About the event", "What will happen and who it is for."), long("needs", "What you need from the college", "- A projector and two microphones", false), t("total", "Estimated budget", "", false)],
    body: `${TO}

**Subject: Request for permission to conduct {{event}}**

**Respected Sir/Madam,**

{{club.name}} kindly requests your permission to conduct **{{event}}**. The details are given below.

${MADE_FOR}
| Estimated budget | {{total}} |

{{about}}

## For the event we request:

{{needs}}

We will take responsibility for discipline, safety and leaving the place as we found it. We shall be grateful for your approval.

${CLUB_CLOSE}`,
  },
  {
    slug: "event-paper-duty", paper: "duty", name: "Event: on-duty attendance list", description: "Made from an event. Asks for on-duty attendance for the students on its list.", category: "on_duty", collection: "event", chain: "hod",
    fields: [t("event", "Event name"), t("dates", "Date", "28 April 2027 to 30 April 2027"), t("times", "Time", "10:00 AM to 4:00 PM", false), t("venue", "Venue"), long("students", "Students", "One on each line: name, roll number")],
    body: `${TO}

**Subject: Request for on-duty attendance for {{event}}**

**Respected Sir/Madam,**

We request on-duty attendance for the students listed below, who will be at **{{event}}**. The details are given first.

| Detail | Information |
| Event | {{event}} |
| Date | {{dates}} |
| Time | {{times}} |
| Venue | {{venue}} |

{{students}}

We request you to kindly treat them as on duty for this period.

${CLUB_CLOSE}`,
  },
  {
    slug: "event-paper-budget", paper: "budget", name: "Event: budget", description: "Made from an event. Its costs in a table, added up.", category: "event_proposal", collection: "event", chain: "club",
    fields: [t("event", "Event name"), t("dates", "Date", "28 April 2027 to 30 April 2027"), t("venue", "Venue"), t("people", "Expected number of people", "", false), long("items", "Costs", "A table of items, quantities and amounts"), t("total", "Total", "Rs. 21,600")],
    body: `${TO}

**Subject: Estimated budget for {{event}}**

**Respected Sir/Madam,**

{{club.name}} submits the estimated budget for **{{event}}** for your approval.

| Detail | Information |
| Event | {{event}} |
| Date | {{dates}} |
| Venue | {{venue}} |
| Expected number of people | {{people}} |

{{items}}

The estimated total is **{{total}}**. We request you to kindly approve this budget.

${CLUB_CLOSE}`,
  },
];
const report = TEMPLATES.find((x) => x.slug === "event-report")!;
EVENT_PAPERS.push({ ...report, slug: "event-paper-report", paper: "report", pinned: undefined, name: "Event: report", description: "Made from an event once it is over. Its details are already in, so only what happened is left to write.",
  roles: undefined, fields: report.fields.map((f) => (f.key === "on" ? t("dates", "Event date") : f.key === "at" ? t("times", "Time") : f)), body: report.body.replaceAll("{{on}}", "{{dates}}").replaceAll("{{at}}", "{{times}}").replace("was successfully conducted on **{{dates}}** at **{{times}}** in the", "was successfully conducted (**{{dates}}**, **{{times}}**) in the") });
