import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

/** `lead` is the one thing to do next on a screen. It has a real edge, and it goes down when you press it. */
export const buttonVariants = cva(
  "inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap font-semibold outline-offset-2 transition-[transform,box-shadow,background-color,border-color] duration-100 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-[1.15em] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        lead: "border-2 border-ink bg-lead text-ink shadow-press hover:bg-[#ffa14a] active:translate-y-[3px] active:shadow-none disabled:shadow-none",
        solid: "bg-ink text-white hover:bg-ink-soft active:scale-[0.98]",
        plain: "border border-line-strong bg-surface text-ink hover:bg-ground hover:border-mute/50 active:scale-[0.98]",
        ghost: "text-ink hover:bg-ink/6 active:bg-ink/10",
        danger: "border border-danger/30 bg-surface text-danger hover:bg-danger/6 active:scale-[0.98]",
      },
      size: { md: "h-10 rounded-control px-4 text-[15px]", sm: "h-8.5 rounded-[9px] px-3 text-sm", lg: "h-13 rounded-[15px] px-6 text-[17px]", icon: "size-10 rounded-control", "icon-sm": "size-8.5 rounded-[9px]" },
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
