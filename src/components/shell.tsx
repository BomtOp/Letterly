"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { CalendarDays, Files, House, Landmark, LayoutTemplate, LogOut, Menu as MenuIcon, PenLine, Rocket, Search, Settings, Shapes, Stamp, UserRound, Users } from "lucide-react";
import { Jump } from "./jump";
import { Backers } from "./backers";
import { ThemeButton } from "./theme";
import { Toy } from "./toy";
import { WarmLink } from "./warm-link";
import { Wordmark } from "./wordmark";
import { Button } from "./ui/button";
import { Avatar } from "./ui/bits";
import { Menu, MenuItem, MenuLine } from "./ui/menu";
import { Told } from "./told";
import type { Maker } from "@/lib/maker";
import { signOut } from "@/lib/actions/account";
import type { Sticker } from "@/lib/stickers";
import { cn } from "@/lib/utils";
import { ROLES, canMakeTemplates, isMember, isOffice, type Role } from "@/lib/words";

const all = () => true, college = (r: Role) => !isMember(r);
/** What you come here to do, then what it is made from, then you. `also` holds other words people look for. */
const GROUPS = [
  { name: "Write", links: [
    { href: "/home", label: "Home", icon: House, for: all, also: "start dashboard" },
    { href: "/documents", label: "Documents", icon: Files, for: all, also: "letters reports drafts search history" },
    { href: "/approvals", label: "Approvals", icon: Stamp, for: college, also: "review sign waiting sent" },
    { href: "/events", label: "Events", icon: CalendarDays, for: all, also: "workshop fest budget on duty attendance report permission certificates yearly record calendar qr sign in" },
  ] },
  { name: "College", links: [
    { href: "/templates", label: "Templates", icon: LayoutTemplate, for: canMakeTemplates, also: "wording formats" }, // Everyone else picks from the same ones under New document.
    { href: "/brand", label: "Logos", icon: Shapes, for: all, also: "brand letterheads header club" },
    { href: "/directory", label: "Directory", icon: Landmark, for: college, also: "people principal hod recipients" },
    { href: "/everyone", label: "Everyone", icon: Users, for: (r: Role) => r === "super_admin", also: "people work saved making admin all letters" },
    { href: "/settings", label: "Settings", icon: Settings, for: isOffice, also: "departments clubs routes people accounts" },
  ] },
  { name: "You", links: [{ href: "/account", label: "Your details", icon: UserRound, for: all, also: "signature profile password dark mode appearance name doodles" }, { href: "/play", label: "Play", icon: Rocket, for: all, also: "game paper plane stickers fun break" }] },
];
type Who = { name: string; role: Role };
const Count = ({ n }: { n: number }) => n ? <span className="tnum ml-auto grid h-5 min-w-5 place-items-center rounded-full border-2 border-ink bg-trouble px-1 text-xs font-extrabold text-ink" aria-label={`${n} waiting for you`}>{n > 99 ? "99+" : n}</span> : null;

/** The search shortcut, as this person's own keyboard writes it. */
const Keys = () => useSyncExternalStore(() => () => {}, () => (/Mac|iP(hone|ad)/.test(navigator.platform) ? "⌘ K" : "Ctrl K"), () => "Ctrl K");
export function Shell({ me, waiting, college: short, maker, ai, untold, children }: { ai: boolean; untold: boolean; me: Who; waiting: number; college: string; maker: Maker | null; children: React.ReactNode }) {
  const path = usePathname(), router = useRouter();
  // A page fetched early can be older than a letter that was just being written.
  useEffect(() => { const again = () => router.refresh(); addEventListener("letter-saved", again); return () => removeEventListener("letter-saved", again); }, [router]);
  const groups = GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => l.for(me.role)) })), links = groups.flatMap((g) => g.links);
  const bar = [links[0], links[1], null, links[2]], more = links.slice(3);
  const [tell] = useState(untold); // Stays up for this visit, though the server stops asking for it.
  const [seek, setSeek] = useState(false);
  useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); setSeek((x) => !x); } }; addEventListener("keydown", key); return () => removeEventListener("keydown", key); }, []);
  const on = (href: string) => path === href || path.startsWith(`${href}/`) || (href === "/brand" && path.startsWith("/letterheads"));
  const jump = <Jump ai={ai} open={seek} setOpen={setSeek} pages={[...links, { href: "/documents/new", label: "New document", icon: PenLine, also: "write letter create" }]} />;
  // The editor needs the whole window.
  if (/^\/(documents|templates|letterheads)\/[0-9a-f-]{36}$/.test(path)) return <>{children}{jump}</>;
  const out = <MenuItem onSelect={() => void signOut()}><LogOut />Sign out</MenuItem>;
  return (
    <div className="min-h-dvh lg:pl-68">
      <a href="#main" className="sr-only z-80 rounded-lg bg-ink px-4 py-2 text-surface focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      <aside className="panel fixed inset-y-4 left-4 hidden w-60 flex-col px-3 pb-3 pt-6 lg:flex">
        <div className="flex items-center justify-between pl-2.5"><Link href="/home" className="w-fit rounded-md"><Wordmark /></Link><ThemeButton className="-my-2" /></div>
        <Button asChild variant="lead" className="mx-1 mb-3.5 mt-6 shrink-0 [@media(max-height:800px)]:mb-3 [@media(max-height:800px)]:mt-4"><WarmLink href="/documents/new"><PenLine />New document</WarmLink></Button>
        <button type="button" onClick={() => setSeek(true)} aria-keyshortcuts="Control+K Meta+K" className="mx-1 mb-1 flex h-10.5 shrink-0 items-center gap-3 rounded-control border-2 border-ink bg-surface px-3 text-left font-semibold text-mute hover:bg-sand-soft"><Search aria-hidden className="size-[19px]" strokeWidth={2.1} />Search<kbd aria-hidden className="ml-auto rounded-md border-2 border-line px-1.5 font-sans text-xs font-bold"><Keys /></kbd></button>
        <nav aria-label="Main" className="-mx-1 grid min-h-0 flex-1 content-start gap-1 overflow-y-auto overscroll-contain px-1 pb-1">
          {groups.map((g) => <div key={g.name} role="group" aria-label={g.name} className="grid gap-0.5"><p aria-hidden className="px-3 pb-0.5 pt-3 text-[13px] [@media(max-height:800px)]:pt-1.5 font-bold text-mute">{g.name}</p>{g.links.map(({ href, label, icon: Icon }) => (
            <WarmLink key={href} href={href} aria-current={on(href) ? "page" : undefined}
              className={cn("flex h-10 items-center gap-3 rounded-control border-2 border-transparent px-3 [@media(max-height:800px)]:h-9 font-bold text-ink transition-colors duration-100 hover:bg-sand-soft hover:text-ink", on(href) && "border-ink bg-sand text-ink hover:bg-sand")}>
              <Icon className="size-[19px]" strokeWidth={2.1} />{label}{href === "/approvals" && <Count n={waiting} />}
            </WarmLink>
          ))}</div>)}
        </nav>
        <div className="mx-1 mb-3 flex shrink-0 items-center gap-2 pt-2 [@media(max-height:720px)]:hidden"><Backers of={maker} plain className="h-10 gap-1.5" /></div>
        <Menu align="start" trigger={
          <button className="flex shrink-0 items-center gap-3 rounded-control p-2 text-left transition-colors hover:bg-sand-soft">
            <Avatar name={me.name} className="size-9" /><span className="min-w-0 leading-tight"><b className="block truncate text-sm">{me.name}</b><span className="block truncate text-[13px] text-mute">{ROLES[me.role]}{short && !isMember(me.role) && `, ${short}`}</span></span>
          </button>}>{out}</Menu>
      </aside>

      <header className="sticky top-0 z-30 flex h-15 items-center justify-between bg-ground pl-5 pr-3 lg:hidden">
        <div className="flex items-center gap-3"><Link href="/home" className="rounded-md"><Wordmark /></Link><Backers of={maker} plain className="h-9" /></div>
        <div className="flex items-center"><Button variant="ghost" size="icon" aria-label="Search" onClick={() => setSeek(true)}><Search /></Button><ThemeButton /></div>
      </header>

      <main id="main" className="mx-auto w-full max-w-[1120px] px-5 pb-32 pt-8 sm:px-8 lg:pb-20 lg:pt-11">{tell && <Told />}{children}</main>

      <nav aria-label="Main" className="panel fixed inset-x-3 bottom-[max(0.9rem,env(safe-area-inset-bottom))] z-30 grid grid-cols-5 gap-0.5 p-1.5 lg:hidden">
        {bar.map((l) => l ? (
          <WarmLink key={l.href} href={l.href} aria-current={on(l.href) ? "page" : undefined} className={cn("relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-[15px] border-2 border-transparent text-[11px] font-bold text-mute", on(l.href) && "border-ink bg-sand text-ink")}>
            <l.icon className="size-[22px]" strokeWidth={on(l.href) ? 2.4 : 2} />{l.label}
            {l.href === "/approvals" && waiting > 0 && <span className="absolute left-[calc(50%+7px)] top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full border-2 border-ink bg-trouble px-0.5 text-[10px] font-extrabold text-ink">{waiting > 9 ? "9+" : waiting}</span>}
          </WarmLink>
        ) : (
          <Link key="new" href="/documents/new" aria-label="New document" className="grid place-items-center"><span className="grid size-11 place-items-center rounded-[14px] border-[2.5px] border-ink bg-lead shadow-[3px_3px_0_var(--shade)] transition-transform duration-90 active:translate-[3px] active:shadow-none"><PenLine className="size-5" /></span></Link>
        ))}
        <Menu trigger={<button className={cn("flex h-14 flex-col items-center justify-center gap-0.5 rounded-[15px] border-2 border-transparent text-[11px] font-bold text-mute", more.some((l) => on(l.href)) && "border-ink bg-sand text-ink")}><MenuIcon aria-hidden className="size-[22px]" />More</button>}>
          {more.map(({ href, label, icon: Icon }) => <MenuItem key={href} asChild><Link href={href} aria-current={on(href) ? "page" : undefined}><Icon />{label}</Link></MenuItem>)}
          <MenuLine />{out}
        </Menu>
      </nav>
      {jump}
    </div>
  );
}

export const Head = ({ title, children, under, toy }: { title: string; children?: React.ReactNode; under?: React.ReactNode; toy?: Sticker }) => (
  <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
    <div><div className="flex items-center gap-4"><h1 className="text-[42px] sm:text-[52px]">{title}</h1>{toy && <Toy of={toy} className="-my-3" />}</div>{under && <p className="mt-1.5 max-w-[60ch] font-medium text-mute">{under}</p>}</div>
    {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
  </div>
);
