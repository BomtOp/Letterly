/** What a document is made of. The same data drives the editor, the preview, the PDF and the Word file. */

export type Align = "left" | "center" | "right" | "justify";
export type Mark = { type: "bold" | "italic" | "underline" | "strike" };
export type Node = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
  marks?: Mark[];
  text?: string;
};
export type DocContent = { type: "doc"; content: Node[] };

export type FieldType = "text" | "textarea" | "date" | "number" | "select" | "time";
export type TemplateField = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  options?: string[];
};
export type Values = Record<string, string>;
/** One copy of the document for each row: the answers that differ from person to person. */
export type Copies = { keys: string[]; rows: string[][] };

export type Sides = { top: number; right: number; bottom: number; left: number };
export type MarkSlot = "club" | "club2" | "department" | "college" | "asset";
/** A logo stands in the row beside the first lines, unless someone has moved it: then `at` is its top left corner on the page. */
export type LogoMark = { slot: MarkSlot; asset_id?: string; at?: { x: number; y: number }; size?: number };
export type FontKey = "tinos" | "arimo" | "source" | "figtree";

/** All lengths are millimetres measured on the page; type sizes are points. */
export type Layout = {
  orientation: "portrait" | "landscape";
  margins: Sides;
  font: FontKey;
  size: number;
  leading: number;
  letterhead_asset_id?: string;
  header: { mode: "banner" | "composed" | "none"; firstPageOnly: boolean; top: number; left: number; width: number };
  marks: LogoMark[];
  marksBox: { show: boolean; side: "right" | "left"; top: number; edge: number; height: number; gap: number };
  frame: { show: boolean; inset: Sides };
  footer: { show: boolean; text: string; pageNumbers: boolean; align: "left" | "center" | "right"; bottom: number };
  /** Put the writer's own signature above their name. */
  sign: boolean;
  /** Put a faint diagonal stamp on unissued PDFs ("DRAFT" or "FOR REVIEW"). */
  watermark: boolean;
  /** Either a person from the directory (or "sender"), or an office such as "hod" with the words to print under its space. */
  signatures: { person_id?: string; role?: string; label?: string }[];
};

export type AssetRef = { id: string; name: string; path: string; w: number; h: number };
export type Signatory = { person_id: string; name: string; line: string };
/** Written by the database (see build_context), so nobody can put a name on a letter that the directory doesn't hold. */
export type Context = {
  institution?: { name: string; short_name: string; address: string; city: string; phone: string; email: string; website: string };
  letterhead?: AssetRef | null;
  college_logo?: AssetRef | null;
  department?: { name: string; code: string; logo: AssetRef | null } | null;
  club?: { name: string; code: string; logo: AssetRef | null } | null;
  /** The other club, when two write together. */
  club2?: { name: string; code: string; logo: AssetRef | null } | null;
  recipient?: { name: string; designation: string; department: string | null } | null;
  sender?: {
    name: string; roll_no: string; designation: string; year_section: string; email: string; phone: string; department: string | null;
  };
  signatories?: Signatory[];
  assets?: Record<string, AssetRef | null>;
};

export type DocumentData = {
  title: string;
  content: DocContent;
  fields: TemplateField[];
  values: Values;
  copies?: Copies | null;
  layout: Layout;
  context: Context;
  date: string;
  ref: string | null;
  /** Photographs in the document, by id. */
  files: Record<string, { path: string; w: number; h: number }>;
  /** person_id → image address. Only the server fills this in, for people who really approved the document. */
  signed?: Record<string, { image?: string; on: string; name?: string }>;
  /** Faint diagonal stamp on unissued PDFs, set by the server from the document's status. */
  watermark?: string;
  /** Verification URL stamped as a QR code on issued PDFs. */
  verifyUrl?: string;
};
