import { type LOOKS } from "./figure";
import { Lively } from "./lively";
import { Person } from "./person";

const HELLO = { student: "Just us, then.", hod: "All quiet.", principal: "Peace at last.", club: "Let's fill this up!" };
export const Empty = ({ who = "student", title, children, action }: { who?: keyof typeof LOOKS; title: string; children?: React.ReactNode; action?: React.ReactNode }) => (
  <Lively className="grid justify-items-center px-6 pb-14 pt-16 text-center">
    <Person who={who} wave says={HELLO[who]} className="mb-5 w-24" /><h2 className="text-[27px]">{title}</h2>
    {children && <p className="mt-2 max-w-[44ch] text-mute">{children}</p>}{action && <div className="mt-5">{action}</div>}
  </Lively>
);
