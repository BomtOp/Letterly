import type { Metadata } from "next";
import { PasswordForm, ProfileForm } from "@/components/auth-forms";
import { SignatureForm } from "@/components/signature";
import { ThemeChoice } from "@/components/theme";
import { Head } from "@/components/shell";
import { ownSignature } from "@/lib/documents";
import { getCollege } from "@/lib/library";
import { requireMe } from "@/lib/session";
import { ROLES } from "@/lib/words";
export const metadata: Metadata = { title: "Your details" };
export default async function Page() {
  const me = await requireMe();
  const [c, signature] = await Promise.all([getCollege(), ownSignature(me.signature_asset_id)]);
  const club = c.clubs.find((x) => x.id === me.club_id)?.name;
  return (
    <>
      <Head title="Your details" under="These fill in the end of every letter you write." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section className="panel p-6"><ProfileForm start={me} departments={c.departments} student={me.role === "student" || me.role === "club_head"} member={me.role === "member"} /></section>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <section className="panel p-6"><h2 className="text-[25px]">Signature</h2><p className="mb-4 mt-1 text-mute">Goes above your name on letters you write.</p><SignatureForm image={signature} /></section>
          <section className="panel p-6"><h2 className="mb-4 text-[25px]">Appearance</h2><ThemeChoice /></section>
          <section className="panel p-6"><h2 className="text-[25px]">Access</h2><dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 [&_dt]:text-mute [&_dd]:min-w-0 [&_dd]:break-words"><dt>Email</dt><dd>{me.email}</dd><dt>Role</dt><dd>{ROLES[me.role]}</dd>{club && <><dt>Club</dt><dd>{club}</dd></>}</dl></section>
          <section className="panel p-6"><h2 className="mb-4 text-[25px]">Password</h2><PasswordForm /></section>
        </div>
      </div>
    </>
  );
}
