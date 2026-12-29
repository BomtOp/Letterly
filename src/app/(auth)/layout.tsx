import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import { Backers } from "@/components/backers";
import { ThemeButton } from "@/components/theme";
import { getMaker } from "@/lib/maker";
import { Doodle } from "@/components/doodle";
import { Lively } from "@/components/lively";
import { Person } from "@/components/person";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const maker = await getMaker();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-col px-6 py-7 sm:px-12">
        <div className="flex items-center justify-between gap-4"><Link href="/" className="w-fit rounded-md"><Wordmark /></Link><div className="flex items-center gap-2"><Backers of={maker} plain className="h-11" /><ThemeButton /></div></div>
        <div className="my-auto w-full max-w-[380px] self-center py-12">{children}</div>
      </main>
      <aside aria-hidden className="hidden lg:block"><Lively className="halftone relative grid h-full place-items-center overflow-hidden border-l-[3px] border-ink bg-field-sand">
        <div className="absolute inset-x-0 bottom-0 h-[24%] border-t-[3px] border-ink bg-field-lead" />
        <div className="relative translate-y-[6%]">
          <div className="paper w-[19rem] -rotate-2 rounded-[3px] px-9 py-10">
            <div className="mb-5 h-9 rounded bg-sunk" />
            <Backers of={maker} plain className="float-right h-14" />
            {[26, 34, 30].map((w) => <div key={w} className="mb-2.5 h-2 rounded-full bg-line-strong" style={{ width: `${w}%` }} />)}
            <div className="mb-6 mt-7 h-2.5 w-4/5 rounded-full bg-ink" />
            {[100, 96, 100, 88, 100, 58].map((w, i) => <div key={i} className="mb-3 h-2 rounded-full bg-line" style={{ width: `${w}%` }} />)}
            <div className="mt-12 h-2 w-24 rounded-full bg-ink" /><div className="mt-2.5 h-2 w-32 rounded-full bg-line-strong" />
          </div>
          <Person who="hod" wave says="Come on in." className="!absolute -bottom-12 -right-28 w-38" />
          <Person who="student" says="Mine took a minute." className="!absolute -bottom-14 -left-24 w-34" />
        </div>
        <Doodle of="plane" depth={30} late={120} className="left-[12%] top-[10%] w-20" /><Doodle of="tick" depth={14} late={220} className="right-[12%] top-[13%] w-16" /><Doodle of="spark" depth={20} late={300} className="left-[9%] top-[46%] w-12" /><Doodle of="clip" depth={24} late={380} className="right-[9%] top-[44%] w-14" />
      </Lively></aside>
    </div>
  );
}
