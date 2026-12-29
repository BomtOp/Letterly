import { canMakeTemplates, isMember, isOffice, type Role } from "./words";

export const STICKERS = {
  folder: { name: "The folder", clue: "Where every letter you wrote is kept.", page: "/documents" },
  bulb: { name: "The bright idea", clue: "Where a new letter begins.", page: "/documents/new" },
  popper: { name: "The party popper", clue: "Where fests and workshops live.", page: "/events" },
  paint: { name: "The paint pot", clue: "Where the logos hang.", page: "/brand" },
  pen: { name: "The good pen", clue: "Where your own signature is kept.", page: "/account" },
  stamp: { name: "The stamp", clue: "Where letters wait for a yes.", page: "/approvals" },
  bell: { name: "The desk bell", clue: "Where you look up who's who.", page: "/directory" },
  scissors: { name: "The scissors", clue: "Where the wording is cut to shape.", page: "/templates" },
  gear: { name: "The gear", clue: "Where the college is set up.", page: "/settings" },
  plane: { name: "First landing", clue: "Land a plane in the Principal's tray.", page: "" },
  trick: { name: "Hat trick", clue: "Land three in a row.", page: "" },
  owl: { name: "Night owl", clue: "Throw a plane after ten at night.", page: "" },
  ghost: { name: "The lost page", clue: "Take a wrong turn.", page: "" },
} as const;
export type Sticker = keyof typeof STICKERS;
const ONLY: Record<string, (r: Role) => boolean> = { "/approvals": (r) => !isMember(r), "/directory": (r) => !isMember(r), "/templates": canMakeTemplates, "/settings": isOffice };
/** Nobody is asked to find what is behind a door that doesn't open for them. */
export const stickersFor = (r: Role) => (Object.keys(STICKERS) as Sticker[]).filter((s) => ONLY[STICKERS[s].page]?.(r) ?? true);
