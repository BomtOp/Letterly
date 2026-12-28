import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import { Backers } from "@/components/backers";
import { Seal } from "@/components/seal";
import { ThemeButton } from "@/components/theme";
import { MadeBy } from "@/components/made-by";
import { getMaker } from "@/lib/maker";
import { Figure } from "@/components/figure";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const maker = await getMaker();
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-col px-6 py-7 sm:px-12">
        <div className="flex items-center justify-between gap-4"><Link href="/" className="w-fit rounded-md"><Wordmark /></Link><div className="flex items-center gap-2"><Backers of={maker} plain className="h-11" /><ThemeButton /></div></div>
        <div className="my-auto w-full max-w-[380px] self-center py-12">{children}</div>
        <MadeBy maker={maker} />
      </main>
      <aside aria-hidden className="halftone relative hidden place-items-center overflow-hidden border-l-[3px] border-ink bg-field-sand lg:grid">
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
          <Seal maker={maker} className="absolute -right-20 -top-18 w-42 rotate-6" />
          <Figure who="hod" wave className="absolute -bottom-12 -right-28 w-38" />
          <Figure who="student" className="absolute -bottom-14 -left-24 w-34" />
        </div>
      </aside>
    </div>
  );
}
