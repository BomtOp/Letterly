import type { Metadata } from "next";
import { PasswordForm, ProfileForm } from "@/components/auth-forms";
import { Memory } from "@/components/memory";
import { SignatureForm } from "@/components/signature";
import { ThemeChoice } from "@/components/theme";
import { Head } from "@/components/shell";
import { MailSwitch } from "@/components/mail-switch";
import { InstallCard } from "@/components/install";
import { DoodleSwitch } from "@/components/play";
import { TextSize } from "@/components/text-size";
import { aiReady, helpers } from "@/lib/helpers";
import { mailReady } from "@/lib/mail";
import { ownSignature } from "@/lib/documents";
import { getCollege } from "@/lib/library";
import { getMemories } from "@/lib/remember";
import { requireMe } from "@/lib/session";
import { ROLES } from "@/lib/words";
export const metadata: Metadata = { title: "Your details" };
export default async function Page() {
  const me = await requireMe(), who = helpers();
  const [c, memories, signature] = await Promise.all([getCollege(), getMemories(), ownSignature(me.signature_asset_id)]);
  const club = c.clubs.find((x) => x.id === me.club_id)?.name;
  return (
    <>
      <Head toy="pen" title="Your details" under="Every letter you write uses these, so you only type them once." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6"><section className="panel p-6"><ProfileForm start={me} departments={c.departments} student={me.role === "student" || me.role === "club_head"} member={me.role === "member"} /></section>
          {(aiReady() || memories.length > 0) && <section id="memory" className="panel p-6"><h2 className="text-[25px]">What the AI remembers</h2><p className="mb-4 mt-1 text-mute">It uses these, your details and your earlier letters when it writes for you. Nobody else at your college can see this list. The list goes to {who.main}&rsquo;s AI{who.spare && `, or to ${who.spare}\u2019s when ${who.main}\u2019s is busy,`} with each request, with the names it can recognise taken out first. Keep phone and roll numbers out of it.</p><Memory start={memories} /></section>}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <section className="panel p-6"><h2 className="text-[25px]">Signature</h2><p className="mb-4 mt-1 text-mute">Goes above your name on letters you write.</p><SignatureForm image={signature} /></section>
          <section className="panel p-6"><h2 className="mb-4 text-[25px]">Appearance</h2><ThemeChoice /><TextSize /><DoodleSwitch /></section>
          {mailReady() && me.role !== "member" && <section className="panel p-6"><h2 className="mb-3 text-[25px]">Emails</h2><MailSwitch on={me.mail_alerts} /></section>}
          <InstallCard />
          <section className="panel p-6"><h2 className="text-[25px]">Access</h2><dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 [&_dt]:text-mute [&_dd]:min-w-0 [&_dd]:break-words"><dt>Email</dt><dd>{me.email}</dd><dt>Role</dt><dd>{ROLES[me.role]}</dd>{club && <><dt>Club</dt><dd>{club}</dd></>}</dl></section>
          <section className="panel p-6"><h2 className="mb-4 text-[25px]">Password</h2><PasswordForm /></section>
        </div>
      </div>
    </>
  );
}
