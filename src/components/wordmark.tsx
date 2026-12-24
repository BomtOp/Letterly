import { cn } from "@/lib/utils";

/** The name in lowercase. The full stop is the brand's one spot of colour. */
export const Wordmark = ({ className }: { className?: string }) => (
  <span className={cn("select-none text-[22px] font-extrabold leading-none tracking-[-0.045em] text-ink", className)}>
    letterly<span className="ml-[0.05em] inline-block size-[0.2em] rounded-full bg-lead align-baseline" aria-hidden /><span className="sr-only">.</span>
  </span>
);
