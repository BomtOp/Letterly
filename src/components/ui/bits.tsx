"use client";
import { Switch as SW, Tooltip as T } from "radix-ui";
import { cn, initials } from "@/lib/utils";

export const Tip = ({ label, children, side = "bottom" }: { label: string; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) => (
  <T.Provider delayDuration={350}><T.Root><T.Trigger asChild>{children}</T.Trigger><T.Portal><T.Content side={side} sideOffset={6} className="z-70 rounded-lg bg-ink px-2.5 py-1.5 text-[13px] font-medium text-surface">{label}</T.Content></T.Portal></T.Root></T.Provider>
);

export const Toggle = ({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <label className="flex min-h-9 cursor-pointer items-center justify-between gap-4 text-sm font-semibold">
    {label}
    <SW.Root checked={checked} onCheckedChange={onChange} disabled={disabled} className="h-7 w-12 shrink-0 rounded-full border-2 border-ink bg-surface p-0.5 transition-colors duration-150 data-[state=checked]:bg-ready">
      <SW.Thumb className="block size-5 rounded-full bg-ink transition-transform duration-150 ease-out-quick data-[state=checked]:translate-x-5" />
    </SW.Root>
  </label>
);

export const Segmented = <V extends string>({ value, onChange, options, label, className }: { value: V; onChange: (v: V) => void; options: { value: V; label: React.ReactNode; name?: string }[]; label: string; className?: string }) => (
  <div role="radiogroup" aria-label={label} className={cn("flex rounded-control border-2 border-ink bg-surface p-0.5", className)}>
    {options.map((o) => (
      <button key={o.value} type="button" role="radio" aria-checked={value === o.value} aria-label={o.name} onClick={() => onChange(o.value)}
        className={cn("flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-sm font-bold text-mute transition-colors duration-100 hover:text-ink [&_svg]:size-4", value === o.value && "bg-sand text-ink")}>{o.label}</button>
    ))}
  </div>
);

const TINTS = ["#ffd23f", "#a8dbff", "#ffb8d9", "#ffb877"];
/** Somebody without a picture gets their initials on a colour that stays theirs. */
export const Avatar = ({ name, src, className }: { name: string; src?: string | null; className?: string }) =>
  src ? <img src={src} alt="" className={cn("size-10 shrink-0 rounded-full border-2 border-ink object-cover", className)} />
    : <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center day rounded-full border-2 border-ink text-[13px] font-extrabold text-ink", className)} style={{ background: TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length] }}>{initials(name)}</span>;
