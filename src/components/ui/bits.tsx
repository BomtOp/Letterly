"use client";
import { Switch as SW, Tooltip as T } from "radix-ui";
import { cn, initials } from "@/lib/utils";

export const Tip = ({ label, children, side = "bottom" }: { label: string; children: React.ReactNode; side?: "top" | "bottom" | "left" | "right" }) => (
  <T.Provider delayDuration={350}><T.Root><T.Trigger asChild>{children}</T.Trigger><T.Portal><T.Content side={side} sideOffset={6} className="z-70 rounded-lg bg-ink px-2.5 py-1.5 text-[13px] font-medium text-white">{label}</T.Content></T.Portal></T.Root></T.Provider>
);

export const Toggle = ({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <label className="flex min-h-9 cursor-pointer items-center justify-between gap-4 text-sm font-semibold">
    {label}
    <SW.Root checked={checked} onCheckedChange={onChange} disabled={disabled} className="h-6 w-10 shrink-0 rounded-full bg-line-strong p-0.5 transition-colors duration-150 data-[state=checked]:bg-ink">
      <SW.Thumb className="block size-5 rounded-full bg-white transition-transform duration-150 ease-out-quick data-[state=checked]:translate-x-4" />
    </SW.Root>
  </label>
);

export const Segmented = <V extends string>({ value, onChange, options, label, className }: { value: V; onChange: (v: V) => void; options: { value: V; label: React.ReactNode; name?: string }[]; label: string; className?: string }) => (
  <div role="radiogroup" aria-label={label} className={cn("flex rounded-control bg-sunk p-1", className)}>
    {options.map((o) => (
      <button key={o.value} type="button" role="radio" aria-checked={value === o.value} aria-label={o.name} onClick={() => onChange(o.value)}
        className={cn("flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] px-3 text-sm font-semibold text-mute transition-colors duration-100 hover:text-ink [&_svg]:size-4", value === o.value && "bg-surface text-ink shadow-[0_1px_2px_rgb(27_24_48/0.12)]")}>{o.label}</button>
    ))}
  </div>
);

export const Avatar = ({ name, src, className }: { name: string; src?: string | null; className?: string }) =>
  src ? <img src={src} alt="" className={cn("size-10 shrink-0 rounded-full border border-line object-cover", className)} />
    : <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-sunk text-[13px] font-bold text-ink-soft", className)}>{initials(name)}</span>;
