import type { Metadata } from "next";
import Link from "next/link";
import { Front } from "@/components/site/front";
import { Backers } from "@/components/backers";
import { ThemeButton } from "@/components/theme";
import { MadeBy } from "@/components/made-by";
import { Wordmark } from "@/components/wordmark";
import { Button } from "@/components/ui/button";
import { cleanContent } from "@/engine/clean";
import { exampleLayout, mergeLayout } from "@/engine/layout";
import type { AssetRef, Context, DocumentData, TemplateField } from "@/engine/types";
import { assetRef } from "@/lib/context";
import { getMaker } from "@/lib/maker";
import { getMe } from "@/lib/session";
import { joining } from "@/lib/joining";
import { adminDb } from "@/lib/supabase/server";
import { today } from "@/lib/utils";

export const dynamic = "force-dynamic";
const SHELF = ["event-permission", "on-duty-request", "event-report", "official-circular", "event-proposal", "sponsorship-request", "certificate-of-participation", "meeting-notice"];

/** What a shared link says about itself. */
export async function generateMetadata(): Promise<Metadata> {
  const maker = await getMaker();
  return maker ? { authors: [{ name: maker.name }], creator: maker.name, description: `Letters, permissions and event reports on the official letterhead. Built by ${maker.name} for Byte Club and the Department of CSE.` } : {};
}

/** The front door. It shows the college's own letterhead and logos, and never anybody's name. */
export default async function Home() {
  const s = adminDb();
  const [me, { data: i }, { data: assets }, { data: deps }, { data: clubs }, { data: heads }, { data: templates }, maker] = await Promise.all([
    getMe(), s.from("institution").select("*").single(), s.from("assets").select("*").eq("bucket", "brand").eq("archived", false), s.from("departments").select("name, code, logo_asset_id").order("created_at"),
    s.from("clubs").select("name, code, logo_asset_id").order("created_at"), s.from("letterheads").select("layout").eq("is_default", true), s.from("templates").select("*").is("department_id", null).is("club_id", null).eq("archived", false), getMaker(),
  ]);
  const asset = (id: string | null | undefined): AssetRef | null => assetRef(assets?.find((a) => a.id === id));
  const unit = (list: typeof deps, first: string) => { const u = list?.find((x) => x.code === first && x.logo_asset_id) ?? list?.find((x) => x.logo_asset_id) ?? list?.[0]; return u ? { name: u.name, code: u.code, logo: asset(u.logo_asset_id) } : null; };
  const context: Context = {
    institution: { name: i?.name || "Your college", short_name: i?.short_name ?? "", address: i?.address ?? "", city: i?.city ?? "", phone: "", email: "", website: "" },
    letterhead: asset(i?.letterhead_asset_id), college_logo: asset(i?.logo_asset_id), department: unit(deps, "CSE"), club: unit(clubs, "BYTE"), recipient: null, signatories: [], assets: {},
  };
  const base = mergeLayout(heads?.[0]?.layout);
  const shelf = SHELF.flatMap((slug) => templates?.find((t) => t.slug === slug) ?? []).map((t) => {
    const layout = exampleLayout(mergeLayout(heads?.[0]?.layout, t.layout));
    const data: DocumentData = { title: t.name, content: cleanContent(t.content), fields: t.fields as unknown as TemplateField[], values: {}, layout, date: today(), ref: null, files: {}, context: { ...context, signatories: layout.signatures.flatMap((x) => (x.role ? [{ person_id: `role:${x.role}`, name: "", line: x.label ?? "" }] : [])) } };
    return { name: t.name, data };
  });
  const door = me?.active ? { href: "/home", label: "Open letterly" } : { href: "/signin", label: "Sign in" };
  const { open } = me?.active ? { open: false } : await joining();
  return (
    <div className="bg-ground">
      <header className="sticky top-0 z-40 border-b-[2.5px] border-ink bg-ground">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-5 sm:px-8"><div className="flex items-center gap-3 sm:gap-5"><Link href="/" className="rounded-md"><Wordmark /></Link><Backers of={maker} plain className="h-9 max-sm:gap-1.5 sm:h-11" /></div><div className="flex items-center gap-1 sm:gap-2"><ThemeButton />{open && <Button asChild size="sm" variant="lead"><Link href="/signup">Sign up</Link></Button>}<Button asChild size="sm"><Link href={door.href}>{door.label}</Link></Button></div></div>
      </header>
      <Front college={i?.name ?? ""} context={context} layout={base} date={today()} shelf={shelf} maker={maker} door={open ? { href: "/signup", label: "Create an account" } : door} />
      <footer className="border-t-[3px] border-ink bg-surface"><div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-mute sm:px-8"><div className="grid gap-2"><Wordmark className="text-lg" /><MadeBy maker={maker} /></div><p>{open ? "Your letters are private to you." : <>Private to {i?.name || "one college"}. Ask whoever runs letterly for an account.</>}</p></div></footer>
    </div>
  );
}
