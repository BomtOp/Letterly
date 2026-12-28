"use client";
import { useId } from "react";
import { cn } from "@/lib/utils";

export const control =
  "w-full rounded-control border-2 border-ink bg-surface px-3 text-[15px] font-[475] text-ink outline-none transition-shadow duration-100 placeholder:text-mute focus:shadow-[3px_3px_0_var(--shade)] focus-visible:outline-none disabled:bg-sunk disabled:text-mute aria-invalid:border-danger";

export const Input = ({ className, ...p }: React.ComponentProps<"input">) => <input className={cn(control, "h-10", className)} {...p} />;
export const Textarea = ({ className, ...p }: React.ComponentProps<"textarea">) => <textarea className={cn(control, "min-h-22 resize-y py-2 leading-normal", className)} {...p} />;

/** A label, its control, and at most one line under it. */
export function Field({ label, hint, error, optional, children, className, action }: {
  label: string; hint?: React.ReactNode; error?: string; optional?: boolean; className?: string; action?: React.ReactNode;
  children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode;
}) {
  const id = useId();
  const under = error ?? hint;
  return (
    <div className={cn("grid grid-cols-[minmax(0,1fr)] content-start gap-1.5", className)}>
      <div className="flex min-h-5 items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-bold">{label}{optional && <span className="font-normal text-mute"> (optional)</span>}</label>
        {action}
      </div>
      {children({ id, ...(under ? { "aria-describedby": `${id}-more` } : {}), ...(error ? { "aria-invalid": true } : {}) })}
      {under && <p id={`${id}-more`} className={cn("text-[13px] leading-snug text-mute", error && "font-medium text-danger")}>{under}</p>}
    </div>
  );
}
