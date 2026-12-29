/** The small people from Cleo, redrawn for letterly. They show up where a letter changes hands, and when a page is empty. */
export type Look = { skin: string; hair: "bun" | "short" | "scarf" | "bob" | "curls"; hc: string; top: string; legs?: string; glasses?: boolean };
const INK = "#1B1830";
const CAP = "M17 45C12 14 34 7 50 7S88 14 83 45C77 31 64 27 50 31 36 27 23 31 17 45z";
export const LOOKS = {
  student: { skin: "#C98D62", hair: "curls", hc: "#231A16", top: "#27A8FF" },
  hod: { skin: "#A9683F", hair: "bun", hc: "#2B1B1B", top: "#FF6FB1", glasses: true },
  principal: { skin: "#E8B48C", hair: "short", hc: "#4A2E1E", top: "#3B3355" },
  club: { skin: "#8A5434", hair: "scarf", hc: "#FF9330", top: "#fff" },
} satisfies Record<string, Look>;

function Hair({ look: { hair, hc } }: { look: Look }) {
  if (hair === "bun") return <><circle cx="50" cy="2" r="12" fill={hc} /><path d={CAP} fill={hc} /></>;
  if (hair === "short") return <path d="M16 46C8 14 30 4 54 5c24 0 37 16 30 41-3-10-8-15-16-18-14 7-32 6-42 0-5 4-8 10-10 18z" fill={hc} />;
  if (hair === "scarf") return <path fillRule="evenodd" d="M50 3C16 3 8 32 12 57c2 20 16 31 38 31s36-11 38-31C92 32 84 3 50 3zM50 23c18 0 28 11 28 26S68 74 50 74 22 64 22 49s10-26 28-26z" fill={hc} />;
  if (hair === "bob") return <path d="M18 41c0-24 16-32 32-32s32 8 32 32q-16-10-32-8-16-2-32 8z" fill={hc} />;
  return <path d="M18 40c-9-3-9-15-1-18-3-11 9-18 17-13 5-10 21-11 27-2 10-5 22 2 20 13 10 4 9 17 1 20-6-9-13-9-18-7-6-6-14-5-18-1-10-5-20-3-28 8z" fill={hc} />;
}

export function Figure({ who, holding, wave, className, at }: { who: keyof typeof LOOKS; holding?: boolean; wave?: boolean; className?: string; at?: { x: number; y: number; width: number; height: number } }) {
  const p: Look = LOOKS[who];
  const legs = p.legs ?? "#3B3355";
  return (
    <svg {...at} viewBox="0 -14 100 146" className={`fig ${className ?? ""}`} aria-hidden stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" overflow="visible">
      {[42, 58].map((x) => <g key={x}><rect x={x - 6} y="101" width="12" height="20" rx="3" fill={legs} /><path d={`M${x - 8} 126c0-8 16-8 16 0z`} fill={INK} /></g>)}
      {[33, 67].map((x) => <g key={x} className={wave && x > 50 ? "fig-wave" : undefined} transform={holding ? `rotate(${x < 50 ? -42 : 42} ${x} 82)` : undefined}><rect x={x - 5} y="78" width="10" height="25" rx="5" fill={p.top} /><circle cx={x} cy="104" r="5.5" fill={p.skin} /></g>)}
      <path d="M37 74h26l6 32H31z" fill={p.top} /><path d="M43 74l7 12 7-12" fill="none" strokeWidth="2.4" />
      <circle cx="18" cy="50" r="6" fill={p.skin} /><circle cx="82" cy="50" r="6" fill={p.skin} /><rect x="18" y="12" width="64" height="63" rx="29" fill={p.skin} />
      <g stroke="none"><circle cx="31" cy="60" r="5.5" fill="#FF6FB1" opacity=".75" /><circle cx="69" cy="60" r="5.5" fill="#FF6FB1" opacity=".75" />
        <g className="fig-look"><g className="fig-eyes" fill={INK}><ellipse cx="38" cy="50" rx="4.2" ry="6" /><ellipse cx="62" cy="50" rx="4.2" ry="6" /><circle cx="39.5" cy="47.5" r="1.7" fill="#fff" /><circle cx="63.5" cy="47.5" r="1.7" fill="#fff" /></g></g></g>
      <path d="M43 60q7 9 14 0z" fill="#fff" /><Hair look={p} />
      {p.glasses && <g fill="none" strokeWidth="2.6"><circle cx="38" cy="50" r="10" /><circle cx="62" cy="50" r="10" /><path d="M48 50h4" /></g>}
      {holding && <g transform="translate(35 84)"><rect width="30" height="36" rx="2" fill="#fff" /><path d="M6 9h18M6 16h18M6 23h11" strokeWidth="2.2" /></g>}
    </svg>
  );
}
