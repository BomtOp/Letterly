import { cn } from "@/lib/utils";

/** The outline of a page, shown the moment a link is pressed. It stays invisible for a blink, so a quick page never flashes. */
const Wait = ({ label = "Loading", className, children }: { label?: string; className?: string; children: React.ReactNode }) => <div role="status" aria-label={label} className={cn("waiting", className)}>{children}</div>;
export const Bone = ({ className }: { className?: string }) => <span aria-hidden className={cn("bone block rounded-control", className)} />;

const Title = ({ button }: { button?: boolean }) => <div className="mb-8 flex items-end justify-between gap-6"><div><Bone className="h-11 w-56 sm:h-13" /><Bone className="mt-3 h-4 w-72 max-w-full" /></div>{button && <Bone className="h-11 w-36 max-sm:hidden" />}</div>;
const Rows = ({ n = 6 }: { n?: number }) => <div className="panel divide-y divide-line overflow-hidden">{Array.from({ length: n }, (_, i) => <div key={i} className="flex items-center gap-4 px-5 py-4"><div className="flex-1"><Bone className="h-4 w-2/5" /><Bone className="mt-2 h-3 w-1/4" /></div><Bone className="hidden h-4 w-24 sm:block" /></div>)}</div>;
const Shelf = ({ n = 8 }: { n?: number }) => <div className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: n }, (_, i) => <div key={i}><Bone className="aspect-[4/3.6] !rounded-[18px]" /><Bone className="mt-3.5 h-4 w-3/4" /><Bone className="mt-2 h-3 w-full" /></div>)}</div>;

export const WaitingHome = () => <Wait><Bone className="mb-8 min-h-56 !rounded-panel" /><Bone className="mb-5 h-8 w-44" /><Shelf n={4} /><Bone className="mb-5 mt-11 h-8 w-44" /><Rows n={3} /></Wait>;
export const WaitingList = () => <Wait><Title /><Bone className="mb-3 h-11.5" /><Bone className="mb-5 h-9 w-3/5" /><Rows n={8} /></Wait>;
export const WaitingShelf = () => <Wait><Title button /><Bone className="mb-6 h-9 w-3/5" /><Shelf /></Wait>;
export const WaitingPage = () => <Wait><Title /><div className="grid gap-5 sm:grid-cols-2">{[0, 1, 2, 3].map((i) => <Bone key={i} className="h-40 !rounded-panel" />)}</div></Wait>;
/** The editor: a bar across the top, a sheet, and the questions beside it. */
export const WaitingEditor = () => (
  <Wait label="Opening" className="flex h-dvh flex-col overflow-hidden">
    <div className="flex h-15 items-center justify-between border-b-[2.5px] border-ink bg-surface px-5"><Bone className="h-5 w-48" /><Bone className="h-9 w-32" /></div>
    <div className="flex min-h-0 flex-1">
      <div className="dots flex-1 overflow-hidden bg-sunk px-6 pt-14"><div className="mx-auto aspect-[210/297] w-full max-w-[794px] bg-white px-[8%] pt-[6%] shadow-page outline-2 outline-ink"><Bone className="h-12" /><Bone className="mx-auto mt-10 h-5 w-1/2" />{[0, 1, 2, 3, 4, 5].map((i) => <Bone key={i} className={cn("mt-5 h-3.5", i === 5 && "w-3/5")} />)}</div></div>
      <div className="hidden w-[350px] border-l-[2.5px] border-ink bg-surface p-5 lg:block">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="mb-5"><Bone className="h-3.5 w-28" /><Bone className="mt-2 h-10" /></div>)}</div>
    </div>
  </Wait>
);
