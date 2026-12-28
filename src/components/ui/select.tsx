"use client";
import { Select as S } from "radix-ui";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { control } from "./field";

export type Option = { value: string; label: string; note?: string };
const NONE = "__none";

/** Pass `none` to allow an empty choice; it comes back as "". */
export function Select({ value, onChange, options, none, placeholder = "Choose", id, className, disabled, ...aria }: {
  value: string; onChange: (v: string) => void; options: Option[]; none?: string; placeholder?: string; id?: string; className?: string; disabled?: boolean;
  "aria-label"?: string; "aria-describedby"?: string; "aria-invalid"?: true;
}) {
  const all = none ? [{ value: NONE, label: none }, ...options] : options;
  return (
    <S.Root value={value || (none ? NONE : undefined)} onValueChange={(v) => onChange(v === NONE ? "" : v)} disabled={disabled}>
      <S.Trigger id={id} {...aria} className={cn(control, "flex h-10 items-center justify-between gap-2 text-left data-placeholder:text-mute/80 [&>span]:truncate", className)}>
        <S.Value placeholder={placeholder} /><S.Icon><ChevronDown className="size-4 text-mute" /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={5} className="z-60 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) origin-(--radix-select-content-transform-origin) overflow-hidden rounded-[16px] border-[2.5px] border-ink bg-surface shadow-float duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-97">
          <S.Viewport className="max-h-80 p-1.5">
            {all.map((o) => (
              <S.Item key={o.value} value={o.value} className="relative flex cursor-pointer select-none items-center rounded-[9px] py-2 pl-3 pr-9 text-[15px] font-medium outline-none data-highlighted:bg-sand-soft data-[state=checked]:font-semibold">
                <div><S.ItemText>{o.label}</S.ItemText>{o.note && <p className="text-[13px] font-normal text-mute">{o.note}</p>}</div>
                <S.ItemIndicator className="absolute right-3"><Check className="size-4" /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
