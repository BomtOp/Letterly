import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const edge = "border-[2.5px] border-ink text-ink active:shadow-none disabled:shadow-none";
/** `lead` is the one thing to do next on a screen. Every button with an edge goes down onto its shadow when you press it. */
export const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-bold outline-offset-2 transition-[transform,background-color] duration-90 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-[1.15em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        lead: `${edge} bg-lead shadow-press hover:bg-[#ffa552] active:translate-1`,
        solid: `${edge} bg-ready shadow-[3px_3px_0_var(--shade)] hover:bg-[#52baff] active:translate-[3px]`,
        plain: `${edge} bg-surface shadow-[2px_2px_0_var(--shade)] hover:bg-sand-soft active:translate-0.5`,
        ghost: "text-ink hover:bg-ink/6 active:bg-ink/10",
        danger: `${edge} bg-trouble shadow-[3px_3px_0_var(--shade)] hover:bg-[#ff8cc2] active:translate-[3px]`,
      },
      size: { md: "h-10 rounded-control px-4 text-[15px]", sm: "h-8.5 rounded-[11px] px-3 text-sm", lg: "h-13 rounded-[18px] px-7 text-[18px] font-extrabold", icon: "size-10 rounded-control", "icon-sm": "size-8.5 rounded-[11px]" },
    },
    defaultVariants: { variant: "plain", size: "md" },
  },
);

type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean; busy?: boolean };
export function Button({ className, variant, size, asChild, busy, children, disabled, type, ...props }: Props) {
  const C = asChild ? Slot.Root : "button";
  return (
    <C className={cn(buttonVariants({ variant, size }), className)} disabled={asChild ? undefined : disabled || busy} aria-busy={busy || undefined} type={asChild ? undefined : (type ?? "button")} {...props}>
      {asChild ? children : <>{busy && <LoaderCircle className="animate-spin" aria-hidden />}{children}</>}
    </C>
  );
}
