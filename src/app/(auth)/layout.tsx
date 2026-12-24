import Link from "next/link";
import { Wordmark } from "@/components/wordmark";
import { Figure } from "@/components/figure";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <main className="flex flex-col px-6 py-7 sm:px-12">
        <Link href="/" className="w-fit rounded-md"><Wordmark /></Link>
        <div className="my-auto w-full max-w-[380px] self-center py-12">{children}</div>
      </main>
      <aside aria-hidden className="dots relative hidden place-items-center overflow-hidden border-l border-line bg-sunk lg:grid">
        <div className="relative">
          <div className="paper w-[19rem] rounded-[3px] px-9 py-10">
            <div className="mb-8 h-9 rounded bg-sunk" />
            {[40, 62, 54].map((w) => <div key={w} className="mb-2.5 h-2 rounded-full bg-line-strong" style={{ width: `${w}%` }} />)}
            <div className="mb-6 mt-7 h-2.5 w-4/5 rounded-full bg-ink" />
            {[100, 96, 100, 88, 100, 58].map((w, i) => <div key={i} className="mb-3 h-2 rounded-full bg-line" style={{ width: `${w}%` }} />)}
            <div className="mt-12 h-2 w-24 rounded-full bg-ink" /><div className="mt-2.5 h-2 w-32 rounded-full bg-line-strong" />
          </div>
          <Figure who="hod" className="absolute -bottom-10 -right-24 w-32" />
          <Figure who="student" className="absolute -bottom-10 -left-20 w-28" />
        </div>
      </aside>
    </div>
  );
}
