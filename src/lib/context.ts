import type { AssetRef, Context, Layout } from "@/engine/types";
import type { Database } from "./database.types";

type T = Database["public"]["Tables"];
export type Asset = T["assets"]["Row"];
export type Person = T["people"]["Row"];
export type Profile = T["profiles"]["Row"];
export type College = {
  institution: T["institution"]["Row"]; departments: T["departments"]["Row"][]; clubs: T["clubs"]["Row"][]; letterheads: T["letterheads"]["Row"][]; assets: Asset[];
};
export const assetRef = (a: Asset | undefined): AssetRef | null => (a ? { id: a.id, name: a.name, path: a.path, w: a.width, h: a.height } : null);

const shelves = new WeakMap<Asset[], NonNullable<Context["assets"]>>();
/** Every logo by its id. The same object each time, so a page of many templates sends it once. */
function byId(assets: Asset[]) {
  const had = shelves.get(assets);
  if (had) return had;
  const made = Object.fromEntries(assets.map((a) => [a.id, assetRef(a)]));
  shelves.set(assets, made);
  return made;
}

/** The same answer the database gives when a document is saved (build_context), worked out early so the page never waits. */
export function contextFor(c: College, me: Profile, layout: Layout, pick: { department_id?: string | null; club_id?: string | null; club2_id?: string | null; recipient?: Person | null; recipient_to?: string; people?: Person[] }): Context {
  const asset = (id: string | null | undefined) => assetRef(c.assets.find((a) => a.id === id));
  const dep = c.departments.find((d) => d.id === pick.department_id), club = c.clubs.find((d) => d.id === pick.club_id);
  const club2 = club && pick.club2_id !== club.id ? c.clubs.find((d) => d.id === pick.club2_id) : undefined;
  const deptName = (id: string | null) => c.departments.find((d) => d.id === id)?.name ?? null;
  const own = layout.letterhead_asset_id ? c.assets.find((a) => a.id === layout.letterhead_asset_id && a.kind === "letterhead") : undefined;
  const i = c.institution, r = pick.recipient;
  return {
    institution: { name: i.name, short_name: i.short_name, address: i.address, city: i.city, phone: i.phone, email: i.email, website: i.website },
    letterhead: assetRef(own) ?? asset(i.letterhead_asset_id), college_logo: asset(i.logo_asset_id),
    department: dep ? { name: dep.name, code: dep.code, logo: asset(dep.logo_asset_id) } : null,
    club: club ? { name: club.name, code: club.code, logo: asset(club.logo_asset_id) } : null,
    club2: club2 ? { name: club2.name, code: club2.code, logo: asset(club2.logo_asset_id) } : null,
    recipient: r ? { name: r.name, designation: r.designation, department: deptName(r.department_id) } : pick.recipient_to?.trim() ? { name: "", designation: pick.recipient_to.trim(), department: null } : null,
    sender: { name: me.full_name, roll_no: me.roll_no, designation: me.designation, year_section: me.year_section, email: me.email, phone: me.phone, department: deptName(me.department_id) },
    signatories: layout.signatures.flatMap((s) => {
      if (s.person_id === "sender") return [{ person_id: "sender", name: me.full_name, line: me.designation || me.roll_no }];
      if (s.role) return [{ person_id: `role:${s.role}`, name: "", line: s.label ?? "" }];
      const p = pick.people?.find((x) => x.id === s.person_id);
      return p ? [{ person_id: p.id, name: p.name, line: p.designation }] : [];
    }),
    assets: byId(c.assets),
  };
}
