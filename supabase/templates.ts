/**
 * The library Letterly starts with. Wording only: every name, number and date is a blank the writer, the directory
 * or the college's own details fill in. After editing, run `npm run templates` to write the migration.
 */
import type { TemplateField } from "../src/engine/types";

type Role = "super_admin" | "management" | "hod" | "faculty" | "club_head" | "student";
export type Seed = {
  slug: string; name: string; description: string;
  category: string; collection: string; chain: "hod" | "hod_principal" | "club" | "report" | "principal";
  recipient?: boolean; roles?: Role[]; fields: TemplateField[]; layout?: object; body: string;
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
const OFFICE_HEAD = `**Ref:** {{ref}}
**Date:** {{date}}`;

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
    fields: [t("event", "Event name"), day("on", "Date"), time("start", "Starts"), time("end", "Ends"), t("venue", "Place"), count("people", "Expected number of people"), long("about", "What the event is"), long("aims", "What students will gain"), long("needs", "What you need from the college", "Rooms, equipment, on-duty attendance"), t("budget", "Estimated budget", "₹ amount, and where it comes from")],
    body: `${TO}

**Subject: Proposal to conduct {{event}}**

**Respected Sir/Madam,**

{{club.name}} proposes to conduct **{{event}}** on {{on}}. The details are given below for your approval.

| Detail | Plan |
| Event | {{event}} |
| Date and time | {{on}}, {{start}} to {{end}} |
| Place | {{venue}} |
| Expected number of people | {{people}} |
| Estimated budget | {{budget}} |

## About the event

{{about}}

## What students will gain

{{aims}}

## What we need

{{needs}}

We request you to kindly approve this proposal so that we can begin the arrangements.

${CLUB_CLOSE}`,
  },
  {
    slug: "event-permission", name: "Event permission letter", description: "A one-page request to hold a club event.", category: "permission", collection: "event", chain: "club", roles: STAFF_AND_CLUBS,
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
    slug: "club-letter", name: "Club letter", description: "A general letter from a club, with the club's logo.", category: "club", collection: "club", chain: "club", roles: STAFF_AND_CLUBS,
    fields: [t("subject", "Subject"), long("message", "Message")],
    body: `${TO}

**Subject: {{subject}}**

**Respected Sir/Madam,**

{{message}}

${CLUB_CLOSE}`,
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
    // Follows the reports the college already files: details first, then description, outcome, conclusion, and photographs at the end.
    slug: "event-report", name: "Post-event report", description: "What happened, who spoke and what students gained, with photographs enclosed at the end.", category: "event_report", collection: "event", chain: "report", recipient: false, roles: STAFF_AND_CLUBS,
    layout: { marks: [], signatures: [{ role: "faculty", label: "Sign of Organizing Faculty" }, { role: "hod", label: "Sign of HOD" }, { role: "management", label: "Approved by Director" }] },
    fields: [
      t("event", "Name of the event"), day("on", "Event date"), time("at", "Time"), t("venue", "Venue"),
      t("speaker", "Speaker or chief guest", "Name, designation and organisation"), t("participants", "Participants", "First and second year students, faculty"),
      long("description", "Event description", "How it began, who spoke, what was covered. Start a line with a dash to make a list."),
      long("outcomes", "Outcome of the event", "What students gained"), long("conclusion", "Conclusion"), long("remarks", "Remarks or suggestions", "", false),
    ],
    body: `# ^ Post-event report

**Name of the event:** {{event}}
**Event date:** {{on}}
**Report submitted:** {{date}}

## Event description

{{description}}

## Outcome of the event

{{outcomes}}

## Conclusion

{{conclusion}}

| Particulars | Details |
| Name of the event | {{event}} |
| Date | {{on}} |
| Time | {{at}} |
| Venue | {{venue}} |
| Speaker or chief guest | {{speaker}} |
| Participants | {{participants}} |

---

**Report prepared by:**
{{sender.name}}
{{sender.designation}}
{{club.name}}

**Enclosures:** {{photos}} photographs

**Any remark/suggestion:**

{{remarks}}

[signatures:spread]

[page]`,
  },
  {
    slug: "expert-talk-report", name: "Expert talk post-event report",
    description: "Structured report for an expert talk or guest lecture: description, major areas addressed, outcomes, speaker summary table and photos.",
    category: "event_report", collection: "event", chain: "report", recipient: false, roles: STAFF_AND_CLUBS,
    layout: { marks: [], signatures: [{ role: "faculty", label: "Sign of Organizing Faculty" }, { role: "hod", label: "Sign of HOD" }, { role: "management", label: "Approved by Director" }] },
    fields: [
      t("event", "Name of the event", "An Expert Talk on \"Future Ready Life Skills\""),
      day("on", "Event date"), time("at", "Time"), t("venue", "Venue", "Auditorium, Block name"),
      t("speaker", "Keynote speaker", "Speaker's full name and title"),
      t("qualifications", "Qualifications", "Degrees, designation and organisation"),
      t("participants", "Participants", "Students and Faculty Members"),
      long("description", "Event description", "Objective of the session, introduction of the speaker and key highlights."),
      long("topics", "Major areas addressed", "Start each line with - to make a bullet list of topics covered."),
      long("outcomes", "Event outcome", "Overall achievement and bullet points (- item) of what participants gained."),
      long("conclusion", "Conclusion", "Short closing summary of the session's impact."),
      long("remarks", "Remarks or suggestions", "", false),
    ],
    body: `# ^ Post Event Report

**Name of the Event:** {{event}}
**Event Date:** {{on}}
**Report Submitted:** {{date}}

## Event Description:

The **{{event}}** was successfully conducted on **{{on}}** at **{{at}}** at **{{venue}}**, {{institution.name}}.

{{description}}

## Major Areas Addressed During the Session:

{{topics}}

## Event Outcome:

{{outcomes}}

{{conclusion}}

| Particulars | Details |
| Name of the Event | {{event}} |
| Date | {{on}} |
| Time | {{at}} |
| Venue | {{venue}} |
| Keynote Speaker | {{speaker}} |
| Qualifications | {{qualifications}} |
| Institution | {{institution.name}} |
| Participants | {{participants}} |

---

**Report Prepared by:**
**{{sender.name}}**
{{sender.designation}}
{{club.name}}

**Enclosures:** {{photos}} Photographs

**Any remark/suggestion:**

{{remarks}}

[signatures:spread]

[page]`,
  },
  {
    slug: "recruitment-report", name: "Club recruitment post-event report",
    description: "Structured report for club recruitment interviews: drive summary, domains evaluated, outcomes, recruitment statistics table and photos.",
    category: "event_report", collection: "event", chain: "report", recipient: false, roles: STAFF_AND_CLUBS,
    layout: { marks: [], signatures: [{ role: "faculty", label: "Sign of Organizing Faculty" }, { role: "hod", label: "Sign of HOD" }, { role: "management", label: "Approved by Director" }] },
    fields: [
      t("event", "Name of the event", "Club Recruitment Interviews 2026–27"),
      t("tenure", "Academic tenure", "2026–27"),
      t("dates", "Interview dates", "30 July 2026 & 31 July 2026"),
      t("eligible", "Eligible students", "II Year & III Year B.Tech students"),
      count("registered", "Total registrations received"),
      count("selected", "Total members selected"),
      long("description", "Event description", "Objective of the drive, interview process, and domains evaluated (start lines with - for bullets)."),
      long("outcomes", "Event outcome", "How the drive fulfilled its objective and how newly recruited members will contribute (- item)."),
      long("remarks", "Remarks or suggestions", "", false),
    ],
    body: `# ^ POST-EVENT REPORT

**Name of the Event:** {{event}}
**Event Date:** {{dates}}
**Report Submitted:** {{date}}

## Event Description:

The **{{event}}** for the **{{tenure}}** tenure was successfully conducted on **{{dates}}** by **{{club.name}}**, {{institution.name}}. The recruitment process was open to **{{eligible}}**.

A total of **{{registered}}** student registrations were received for the recruitment process. After careful evaluation of all candidates, **{{selected}}** students were selected to become members of **{{club.name}}** for the **{{tenure}}** tenure.

{{description}}

## Event Outcome:

{{outcomes}}

## Recruitment Statistics

| Particulars | Details |
| Eligible Students | {{eligible}} |
| Interview Dates | {{dates}} |
| Total Registrations Received | {{registered}} |
| Total Members Selected | {{selected}} |

---

**Report Prepared By:**
**{{sender.name}}**
**{{club.name}}**

Enclosures: {{photos}} Photographs

**Any remark/suggestion:**

{{remarks}}

[signatures:spread]

[page]

^ **Glimpses of the Interview**`,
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

Start writing here.`,
  },
  {
    slug: "department-letterhead", name: "Department letterhead", description: "College letterhead with your department's logo, and an empty page.", category: "administrative", collection: "letterhead", chain: "hod", recipient: false, layout: { marks: [{ slot: "department" }] }, fields: [],
    body: `**Date:** {{date}}

Start writing here.`,
  },
  {
    slug: "club-letterhead", name: "Club letterhead", description: "College letterhead with your club's and department's logos, and an empty page.", category: "club", collection: "letterhead", chain: "club", recipient: false, roles: STAFF_AND_CLUBS, fields: [],
    body: `**Date:** {{date}}

Start writing here.`,
  },
  {
    slug: "cover-letter", name: "Cover letter", description: "A clean, modern cover letter for a job or internship application.", category: "administrative", collection: "student", chain: "hod", recipient: false,
    layout: { marks: [], header: { mode: "none" }, frame: { show: false } },
    fields: [
      t("hiring_manager", "Hiring manager or team", "Hiring Manager"),
      t("company", "Company name"),
      t("role", "Position applied for", "Software Engineering Intern"),
      long("opening", "Opening paragraph", "Why you are excited about this role and company."),
      long("experience", "Key experience and achievements", "Highlight 2–3 relevant projects, skills, or results."),
      long("closing", "Closing paragraph", "Thank them and express interest in an interview."),
    ],
    body: `**{{sender.name}}**
{{sender.email}} · {{sender.phone}}

**Date:** {{date}}

**To
{{hiring_manager}}**
{{company}}

**Subject: Application for {{role}}**

Dear {{hiring_manager}},

{{opening}}

{{experience}}

{{closing}}

Yours sincerely,

**{{sender.name}}**`,
  },
  {
    slug: "resignation-letter", name: "Resignation letter", description: "A polite, formal resignation letter with notice period and handover details.", category: "administrative", collection: "faculty", chain: "hod", recipient: false,
    layout: { marks: [], header: { mode: "none" }, frame: { show: false } },
    fields: [
      t("manager", "Manager's name"),
      t("company", "Organisation name"),
      t("position", "Your current role"),
      day("last_day", "Last working day"),
      long("handover", "Transition & appreciation", "Thank the team and mention how you will help with handover."),
    ],
    body: `**Date:** {{date}}

**To
{{manager}}**
{{company}}

**Subject: Resignation from the position of {{position}}**

Dear {{manager}},

Please accept this letter as formal notification that I am resigning from my position as **{{position}}** at **{{company}}**, with my last working day being **{{last_day}}**.

{{handover}}

Yours sincerely,

**{{sender.name}}**
{{sender.email}}`,
  },
  {
    slug: "formal-request", name: "Personal formal letter", description: "A general-purpose formal letter for banks, landlords, offices, or personal requests.", category: "administrative", collection: "student", chain: "hod", recipient: false,
    layout: { marks: [], header: { mode: "none" }, frame: { show: false } },
    fields: [
      t("to_name", "Recipient name or title", "The Branch Manager"),
      t("to_org", "Organisation / address"),
      t("subject", "Subject"),
      long("body", "Letter body", "State your request or message clearly."),
    ],
    body: `**Date:** {{date}}

**To
{{to_name}}**
{{to_org}}

**Subject: {{subject}}**

Dear Sir/Madam,

{{body}}

Thanking you.

Yours faithfully,

**{{sender.name}}**
{{sender.phone}}
{{sender.email}}`,
  },
  {
    slug: "recommendation-letter", name: "Letter of recommendation", description: "Endorse a colleague, student, or teammate for a job, scholarship, or programme.", category: "administrative", collection: "faculty", chain: "hod", recipient: false,
    layout: { marks: [] },
    fields: [
      t("candidate", "Candidate's full name"),
      t("opportunity", "Role, university, or programme"),
      t("capacity", "How you know them", "as their project mentor for two years"),
      long("strengths", "Strengths and examples", "Specific projects, achievements, and personal qualities."),
    ],
    body: `# ^ Letter of Recommendation

**Date:** {{date}}

**To Whom It May Concern,**

I am pleased to recommend **{{candidate}}** for **{{opportunity}}**. I have known {{candidate}} {{capacity}}, and have consistently been impressed by their dedication and capability.

{{strengths}}

I strongly recommend **{{candidate}}** and am confident they will make a meaningful contribution. Please feel free to contact me if you need any further information.

Yours sincerely,

**{{sender.name}}**
{{sender.designation}}
{{sender.email}}`,
  },
  {
    slug: "meeting-minutes", name: "Meeting minutes", description: "Clean record of attendees, discussion points, decisions, and action items.", category: "administrative", collection: "department", chain: "hod", recipient: false,
    layout: { marks: [] },
    fields: [
      t("meeting", "Meeting title"),
      day("on", "Meeting date"),
      t("location", "Location or link", "Conference Room / Google Meet"),
      t("attendees", "Attendees", "Comma-separated names"),
      long("discussion", "Key discussion points", "Use - for bullet points."),
      long("actions", "Action items & owners", "Who is doing what, and by when."),
    ],
    body: `# ^ Minutes of Meeting

| Field | Details |
| Meeting | {{meeting}} |
| Date | {{on}} |
| Location | {{location}} |
| Attendees | {{attendees}} |

## Key Discussion Points

{{discussion}}

## Action Items

{{actions}}

**Recorded by:** {{sender.name}} on {{date}}`,
  },
  {
    slug: "simple-invoice", name: "Simple invoice / receipt", description: "A clean, printable invoice or payment receipt for freelancers and personal work.", category: "administrative", collection: "student", chain: "hod", recipient: false,
    layout: { marks: [], header: { mode: "none" }, frame: { show: false } },
    fields: [
      t("invoice_no", "Invoice / receipt number", "INV-2026-001"),
      t("client", "Bill to (client name & address)"),
      day("due", "Due date"),
      long("items", "Line items", "List services or items and amounts (or edit the table directly)."),
      t("total", "Total amount", "₹15,000"),
      t("payment", "Payment details", "UPI ID / Bank account details"),
    ],
    body: `# INVOICE

**From:** {{sender.name}} ({{sender.email}})
**Invoice No.:** {{invoice_no}}
**Date:** {{date}}
**Due Date:** {{due}}

**Bill To:**
{{client}}

## Summary of Services

{{items}}

**Total Due: {{total}}**

**Payment Details:** {{payment}}

Thank you for your business.`,
  },
];
