"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Files, House, Landmark, LayoutTemplate, LogOut, Menu as MenuIcon, PenLine, Settings, Shapes, Stamp, UserRound } from "lucide-react";
import { Seal } from "./seal";
import { Backers } from "./backers";
import { ThemeButton } from "./theme";
import { MadeBy } from "./made-by";
import { WarmLink } from "./warm-link";
import { Wordmark } from "./wordmark";
import { Button } from "./ui/button";
import { Avatar } from "./ui/bits";
import { Menu, MenuItem, MenuLine } from "./ui/menu";
import type { Maker } from "@/lib/maker";
import { signOut } from "@/lib/actions/account";
import { cn } from "@/lib/utils";
import { ROLES, isMember, isOffice, type Role } from "@/lib/words";

const LINKS = [
  { href: "/home", label: "Home", icon: House },
  { href: "/documents", label: "Documents", icon: Files },
  { href: "/approvals", label: "Approvals", icon: Stamp, college: true },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/directory", label: "Directory", icon: Landmark, college: true },
  { href: "/brand", label: "Brand", icon: Shapes },
  { href: "/settings", label: "Settings", icon: Settings, office: true },
];
type Who = { name: string; role: Role };
const Count = ({ n }: { n: number }) => n ? <span className="tnum ml-auto grid h-5 min-w-5 place-items-center rounded-full border-2 border-ink bg-trouble px-1 text-xs font-extrabold text-ink" aria-label={`${n} waiting for you`}>{n > 99 ? "99+" : n}</span> : null;

export function Shell({ me, waiting, college, maker, children }: { me: Who; waiting: number; college: string; maker: Maker | null; children: React.ReactNode }) {
  const path = usePathname(), router = useRouter();
  // A page fetched early can be older than a letter that was just being written.
  useEffect(() => { const again = () => router.refresh(); addEventListener("letter-saved", again); return () => removeEventListener("letter-saved", again); }, [router]);
  const links = LINKS.filter((l) => (!l.office || isOffice(me.role)) && (!l.college || !isMember(me.role)));
  const on = (href: string) => path === href || path.startsWith(`${href}/`) || (href === "/brand" && path.startsWith("/letterheads"));
  // The editor needs the whole window.
  if (/^\/(documents|templates|letterheads)\/[0-9a-f-]{36}$/.test(path)) return <>{children}</>;
  const you = (
    <>
      <MenuItem asChild><Link href="/account"><UserRound />Your details</Link></MenuItem>
      <MenuLine />
      <MenuItem onSelect={() => void signOut()}><LogOut />Sign out</MenuItem>
    </>
  );
  return (
    <div className="min-h-dvh lg:pl-68">
      <a href="#main" className="sr-only z-80 rounded-lg bg-ink px-4 py-2 text-surface focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <aside className="panel fixed inset-y-4 left-4 hidden w-60 flex-col overflow-y-auto px-3 pb-3 pt-6 lg:flex">
        <div className="flex items-center justify-between pl-2.5"><Link href="/home" className="w-fit rounded-md"><Wordmark /></Link><ThemeButton className="-my-2" /></div>
        <Button asChild variant="lead" className="mx-1 mb-6 mt-6"><WarmLink href="/documents/new"><PenLine />New document</WarmLink></Button>
        <nav aria-label="Main" className="grid gap-1">
          {links.map(({ href, label, icon: Icon }) => (
            <WarmLink key={href} href={href} aria-current={on(href) ? "page" : undefined}
              className={cn("flex h-10.5 items-center gap-3 rounded-control border-2 border-transparent px-3 font-bold text-mute transition-colors duration-100 hover:bg-sand-soft hover:text-ink", on(href) && "border-ink bg-sand text-ink hover:bg-sand")}>
              <Icon className="size-[19px]" strokeWidth={2.1} />{label}{href === "/approvals" && <Count n={waiting} />}
            </WarmLink>
          ))}
        </nav>
        <div className="mx-1 mb-3 mt-auto flex items-center gap-2 pt-4"><Seal maker={maker} className="w-20 -rotate-6" /><Backers of={maker} plain className="h-10 gap-1.5" /></div>
        <Menu align="start" trigger={
          <button className="flex items-center gap-3 rounded-control p-2 text-left transition-colors hover:bg-sand-soft">
            <Avatar name={me.name} className="size-9" /><span className="min-w-0 leading-tight"><b className="block truncate text-sm">{me.name}</b><span className="block truncate text-[13px] text-mute">{ROLES[me.role]}{college && !isMember(me.role) && `, ${college}`}</span></span>
          </button>}>{you}</Menu>
      </aside>

      <header className="sticky top-0 z-30 flex h-15 items-center justify-between bg-ground pl-5 pr-3 lg:hidden">
        <div className="flex items-center gap-3"><Link href="/home" className="rounded-md"><Wordmark /></Link><Backers of={maker} plain className="h-9" /></div>
        <div className="flex items-center"><ThemeButton /><Menu trigger={<Button variant="ghost" size="icon" aria-label="More"><MenuIcon /></Button>}>
          {links.filter((l) => ["/directory", "/brand", "/settings"].includes(l.href)).map(({ href, label, icon: Icon }) => <MenuItem key={href} asChild><Link href={href}><Icon />{label}</Link></MenuItem>)}
          <MenuLine />{you}
        </Menu></div>
      </header>

      <main id="main" className="mx-auto w-full max-w-[1120px] px-5 pb-32 pt-8 sm:px-8 lg:pb-20 lg:pt-11">{children}<MadeBy maker={maker} className="mx-auto mt-16 justify-center text-center" /></main>

      <nav aria-label="Main" className="panel fixed inset-x-3 bottom-[max(0.9rem,env(safe-area-inset-bottom))] z-30 grid grid-cols-5 gap-0.5 p-1.5 lg:hidden">
        {[links[0], links[1], null, links[2], links[3]].map((l) => l ? (
          <WarmLink key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined} className={cn("relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-[15px] border-2 border-transparent text-[11px] font-bold text-mute", on(l.href) && "border-ink bg-sand text-ink")}>
            <l.icon className="size-[22px]" strokeWidth={on(l.href) ? 2.4 : 2} />{l.label}
            {l.href === "/approvals" && waiting > 0 && <span className="absolute left-[calc(50%+7px)] top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-ink bg-trouble px-0.5 text-[10px] font-extrabold text-ink">{waiting > 9 ? "9+" : waiting}</span>}
          </WarmLink>
        ) : (
          <Link key="new" href="/documents/new" aria-label="New document" className="grid place-items-center"><span className="grid size-11 place-items-center rounded-[14px] border-[2.5px] border-ink bg-lead shadow-[3px_3px_0_var(--shade)] transition-transform duration-90 active:translate-[3px] active:shadow-none"><PenLine className="size-5" /></span></Link>
        ))}
      </nav>
    </div>
  );
}

export const Head = ({ title, children, under }: { title: string; children?: React.ReactNode; under?: React.ReactNode }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div><h1 className="text-[42px] sm:text-[52px]">{title}</h1>{under && <p className="mt-1.5 max-w-[60ch] font-medium text-mute">{under}</p>}</div>
    {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
  </div>
);
