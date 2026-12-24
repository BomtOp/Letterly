"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Files, House, Landmark, LayoutTemplate, LogOut, Menu as MenuIcon, PenLine, Settings, Shapes, Stamp, UserRound } from "lucide-react";
import { Wordmark } from "./wordmark";
import { Button } from "./ui/button";
import { Avatar } from "./ui/bits";
import { Menu, MenuItem, MenuLine } from "./ui/menu";
import { signOut } from "@/lib/actions/account";
import { cn } from "@/lib/utils";
import { ROLES, isOffice, type Role } from "@/lib/words";

const LINKS = [
  { href: "/home", label: "Home", icon: House },
  { href: "/documents", label: "Documents", icon: Files },
  { href: "/approvals", label: "Approvals", icon: Stamp },
  { href: "/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/directory", label: "Directory", icon: Landmark },
  { href: "/brand", label: "Brand", icon: Shapes },
  { href: "/settings", label: "Settings", icon: Settings, office: true },
];
type Who = { name: string; role: Role };
const Count = ({ n }: { n: number }) => n ? <span className="tnum ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-bold text-white" aria-label={`${n} waiting for you`}>{n > 99 ? "99+" : n}</span> : null;

export function Shell({ me, waiting, college, children }: { me: Who; waiting: number; college: string; children: React.ReactNode }) {
  const path = usePathname();
  const links = LINKS.filter((l) => !l.office || isOffice(me.role));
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
    <div className="min-h-dvh lg:pl-60">
      <a href="#main" className="sr-only z-80 rounded-lg bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-surface px-3.5 pb-3.5 pt-6 lg:flex">
        <Link href="/home" className="mx-2.5 w-fit rounded-md"><Wordmark /></Link>
        <Button asChild variant="lead" className="mx-1 mb-6 mt-7"><Link href="/documents/new"><PenLine />New document</Link></Button>
        <nav aria-label="Main" className="grid gap-0.5">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
              className={cn("flex h-10 items-center gap-3 rounded-control px-3 font-semibold text-mute transition-colors duration-100 hover:bg-ground hover:text-ink", on(href) && "bg-sunk text-ink hover:bg-sunk")}>
              <Icon className="size-[19px]" strokeWidth={2.1} />{label}{href === "/approvals" && <Count n={waiting} />}
            </Link>
          ))}
        </nav>
        <Menu align="start" trigger={
          <button className="mt-auto flex items-center gap-3 rounded-control p-2 text-left transition-colors hover:bg-ground">
            <Avatar name={me.name} className="size-9" /><span className="min-w-0 leading-tight"><b className="block truncate text-sm">{me.name}</b><span className="block truncate text-[13px] text-mute">{ROLES[me.role]}{college && `, ${college}`}</span></span>
          </button>}>{you}</Menu>
      </aside>

      <header className="sticky top-0 z-30 flex h-15 items-center justify-between border-b border-line bg-ground/90 pl-5 pr-3 backdrop-blur-md lg:hidden">
        <Link href="/home" className="rounded-md"><Wordmark /></Link>
        <Menu trigger={<Button variant="ghost" size="icon" aria-label="More"><MenuIcon /></Button>}>
          {links.filter((l) => ["/directory", "/brand", "/settings"].includes(l.href)).map(({ href, label, icon: Icon }) => <MenuItem key={href} asChild><Link href={href}><Icon />{label}</Link></MenuItem>)}
          <MenuLine />{you}
        </Menu>
      </header>

      <main id="main" className="mx-auto w-full max-w-[1120px] px-5 pb-32 pt-8 sm:px-8 lg:pb-20 lg:pt-11">{children}</main>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {[links[0], links[1], null, links[2], links[3]].map((l) => l ? (
          <Link key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined} className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[11.5px] font-semibold text-mute", on(l.href) && "text-ink")}>
            <l.icon className="size-[22px]" strokeWidth={on(l.href) ? 2.4 : 2} />{l.label}
            {l.href === "/approvals" && waiting > 0 && <span className="absolute left-[calc(50%+7px)] top-2 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-ink px-1 text-[11px] font-bold text-white">{waiting > 9 ? "9+" : waiting}</span>}
          </Link>
        ) : (
          <Link key="new" href="/documents/new" aria-label="New document" className="grid place-items-center"><span className="grid size-11 place-items-center rounded-[14px] border-2 border-ink bg-lead shadow-press transition-[transform,box-shadow] duration-100 active:translate-y-[3px] active:shadow-none"><PenLine className="size-5" /></span></Link>
        ))}
      </nav>
    </div>
  );
}

export const Head = ({ title, children, under }: { title: string; children?: React.ReactNode; under?: React.ReactNode }) => (
  <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div><h1 className="text-[32px] sm:text-[36px]">{title}</h1>{under && <p className="mt-1.5 max-w-[60ch] text-mute">{under}</p>}</div>
    {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
  </div>
);
