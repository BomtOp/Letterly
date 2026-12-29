import type { Database } from "./database.types";

type E = Database["public"]["Enums"];
export type Role = E["app_role"];
export type Status = E["doc_status"];
export type Category = E["doc_category"];
export type Collection = E["template_collection"];
export type AssetKind = E["asset_kind"];
export type PersonCategory = E["person_category"];

export const ROLES: Record<Role, string> = { super_admin: "Super Admin", management: "Management", hod: "HOD", faculty: "Faculty", club_head: "Club Head", student: "Student", member: "Member" };
export const STATUSES: Record<Status, string> = { draft: "Draft", submitted: "Submitted", under_review: "Under review", approved: "Approved", rejected: "Rejected", issued: "Issued" };
export const CATEGORIES: Record<Category, string> = {
  leave: "Leave letters", permission: "Permission letters", on_duty: "On-duty requests", bonafide: "Bonafide", event_proposal: "Event proposals", club: "Club letters",
  sponsorship: "Sponsorship requests", circular: "Circulars and notices", event_report: "Post-event reports", certificate: "Certificates", administrative: "Administrative letters",
};
export const COLLECTIONS: Record<Collection, string> = { student: "Student letters", event: "Events", club: "Clubs", faculty: "Faculty and management", department: "Departments", letterhead: "Letterheads" };
export const ASSET_KINDS: Record<AssetKind, string> = {
  letterhead: "Letterheads", college_logo: "College logos", department_logo: "Department logos", club_logo: "Club logos", accreditation: "Accreditation", partner: "Sponsors and partners", photo: "Photographs", signature: "Signatures",
};
export const PERSON_CATEGORIES: Record<PersonCategory, string> = {
  chairman: "Chairman", vice_chairman: "Vice Chairman", secretary: "Secretary", director: "Director", principal: "Principal", dean: "Deans", hod: "Heads of department",
  faculty_coordinator: "Faculty coordinators", administrative_officer: "Administrative officers", club_head: "Club heads", student_representative: "Student representatives",
};
export const keysOf = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
export const isOffice = (r: Role) => r === "super_admin" || r === "management";
export const isStaff = (r: Role) => isOffice(r) || r === "hod" || r === "faculty";
/** Signed up from outside the college: their own letters only, no directory or approvals, and a smaller share of AI help. */
export const isMember = (r: Role) => r === "member";
/** Who may give certificates for an event: staff, and the head of the club holding it. The database checks the same. */
export const mayCertify = (me: { role: Role; club_id: string | null }, club: string | null) => isStaff(me.role) || (me.role === "club_head" && !!club && club === me.club_id);
export const canMakeTemplates = (r: Role) => isOffice(r) || r === "hod" || r === "club_head";
