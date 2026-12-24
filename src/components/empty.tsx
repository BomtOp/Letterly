import { Figure, type LOOKS } from "./figure";
export const Empty = ({ who = "student", title, children, action }: { who?: keyof typeof LOOKS; title: string; children?: React.ReactNode; action?: React.ReactNode }) => (
  <div className="grid justify-items-center px-6 py-14 text-center">
    <Figure who={who} className="mb-5 w-19" /><h3 className="text-lg">{title}</h3>
    {children && <p className="mt-1 max-w-[44ch] text-mute">{children}</p>}{action && <div className="mt-5">{action}</div>}
  </div>
);
