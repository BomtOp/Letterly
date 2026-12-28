import type { Maker } from "@/lib/maker";

/** Who made this, and who for. One quiet line at the foot of the front page, and nowhere else. */
export const MadeBy = ({ maker }: { maker: Maker | null }) => maker && <p className="text-[13px] text-mute">Built by {maker.name} for Byte Club and the Department of CSE</p>;
