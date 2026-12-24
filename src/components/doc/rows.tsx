import Link from "next/link";
import { StatusMark, StatusTag } from "@/components/status";
import { ago } from "@/lib/utils";
import { CATEGORIES, type Category, type Status } from "@/lib/words";

export type RowDoc = { id: string; title: string; status: Status; category: Category; updated_at: string; ref_no: string | null; owner?: string | null; unit?: string | null };
/** One document on one line. */
export const DocRow = ({ d, menu }: { d: RowDoc; menu?: React.ReactNode }) => (
  <li className="group relative flex items-center gap-4 px-5 py-3.5 transition-colors duration-100 hover:bg-ground">
    <StatusMark status={d.status} className="size-5 sm:hidden" />
    <div className="min-w-0 flex-1">
      <Link href={`/documents/${d.id}`} className="block truncate font-semibold outline-none after:absolute after:inset-0 focus-visible:after:rounded-lg focus-visible:after:outline-2 focus-visible:after:outline-ink">{d.title}</Link>
      <p className="truncate text-sm text-mute">{[CATEGORIES[d.category], d.owner, d.unit].filter(Boolean).join(", ")}</p>
    </div>
    {d.ref_no && <span className="tnum hidden shrink-0 text-sm text-mute md:block">{d.ref_no}</span>}
    <StatusTag status={d.status} className="hidden w-31 shrink-0 sm:inline-flex" />
    <time dateTime={d.updated_at} className="hidden w-26 shrink-0 text-right text-sm text-mute sm:block" suppressHydrationWarning>{ago(d.updated_at)}</time>
    {menu && <div className="relative z-10 -mr-2">{menu}</div>}
  </li>
);
