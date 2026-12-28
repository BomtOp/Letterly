"use client";
import { Dialog as D } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;
export function Dialog({ open, onOpenChange, title, description, children, footer, className, wide }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: React.ReactNode; children?: React.ReactNode; footer?: React.ReactNode; className?: string; wide?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-[#0b0a18]/55 duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <D.Content {...(description ? {} : { "aria-describedby": undefined })} className={cn(
          "fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-sheet border-ink bg-surface max-sm:border-t-[3px] sm:border-[3px] sm:shadow-page outline-none duration-200 ease-out-quick data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 max-sm:data-[state=open]:slide-in-from-bottom-8",
          "sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-sheet sm:data-[state=open]:zoom-in-97", wide && "sm:max-w-3xl", className)}>
          <div className="flex items-start justify-between gap-4 px-6 pb-1 pt-5">
            <div><D.Title className="text-[27px]">{title}</D.Title>{description && <D.Description className="mt-1 text-mute">{description}</D.Description>}</div>
            <D.Close className="-mr-2 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-mute hover:bg-sand-soft hover:text-ink" aria-label="Close"><X className="size-5" /></D.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2.5 border-t-2 border-line px-6 pb-5 pt-4">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
