import Link from "next/link";
import { Front } from "@/components/site/front";
import { Backers } from "@/components/backers";
import { ThemeButton } from "@/components/theme";
import { MadeBy } from "@/components/made-by";
import { Wordmark } from "@/components/wordmark";
import { Door } from "@/components/site/door";
import { cleanContent } from "@/engine/clean";
import { exampleLayout, mergeLayout } from "@/engine/layout";
import type { AssetRef, Context, DocumentData, TemplateField } from "@/engine/types";
import { assetRef } from "@/lib/context";
import { getMaker } from "@/lib/maker";
import { joining } from "@/lib/joining";
import { adminDb } from "@/lib/supabase/server";
import { today } from "@/lib/utils";

/** Made ahead of time and kept near the visitor, then made again in the background at most once a minute. Changes in Settings show at once. */
export const revalidate = 60;
const SHELF = ["event-permission", "on-duty-request", "event-report", "official-circular", "event-proposal", "sponsorship-request", "certificate-of-participation", "meeting-notice"];

async function getFront() {
  const s = adminDb();
  const [{ data: i, error }, { data: assets }, { data: deps }, { data: clubs }, { data: heads }, { data: templates }, maker, { open }] = await Promise.all([
    s.from("institution").select("*").single(), s.from("assets").select("*").eq("bucket", "brand").eq("archived", false), s.from("departments").select("name, code, logo_asset_id").order("created_at"),
    s.from("clubs").select("name, code, logo_asset_id").order("created_at"), s.from("letterheads").select("layout").eq("is_default", true), s.from("templates").select("*").is("department_id", null).is("club_id", null).eq("archived", false), getMaker(), joining(),
  ]);
  // Better the page from a minute ago than one with nothing on it.
  if (error) throw new Error(`The front page could not be read: ${error.message}`);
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
  return { college: i?.name ?? "", context, base, shelf, maker, open, date: today() };
}

/** The front door. It shows the college's own letterhead and logos, and one small line saying who built it. */
export default async function Home() {
  const { open, maker, ...f } = await getFront();
  return (
    <div className="bg-ground">
      <header className="sticky top-0 z-40 border-b-[2.5px] border-ink bg-ground">
        <div className="mx-auto flex h-16 max-w-[1180px] items-center justify-between px-5 sm:px-8"><div className="flex items-center gap-3 sm:gap-5"><Link href="/" className="rounded-md"><Wordmark /></Link><Backers of={maker} plain className="h-9 max-sm:gap-1.5 sm:h-11" /></div><div className="flex items-center gap-1 sm:gap-2"><ThemeButton /><Door size="sm" open={open} both /></div></div>
      </header>
      <Front college={f.college} context={f.context} layout={f.base} date={f.date} shelf={f.shelf} maker={maker} open={open} />
      <footer className="border-t-[3px] border-ink bg-surface"><div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-mute sm:px-8"><div className="grid gap-2"><Wordmark className="text-lg" /><MadeBy maker={maker} /></div><p>{open ? "Other people can't open your letters. Whoever runs letterly can." : <>Private to {f.college || "one college"}. Ask whoever runs letterly for an account.</>}</p></div></footer>
    </div>
  );
}
