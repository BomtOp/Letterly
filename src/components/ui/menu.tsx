"use client";
import { DropdownMenu as M } from "radix-ui";
import { cn } from "@/lib/utils";

export const Menu = ({ trigger, children, align = "end" }: { trigger: React.ReactNode; children: React.ReactNode; align?: "start" | "end" }) => (
  <M.Root modal={false}>
    <M.Trigger asChild>{trigger}</M.Trigger>
    <M.Portal>
      <M.Content align={align} sideOffset={6} className="z-60 min-w-52 origin-(--radix-dropdown-menu-content-transform-origin) rounded-[16px] border-[2.5px] border-ink bg-surface p-1.5 shadow-float duration-150 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-97">{children}</M.Content>
    </M.Portal>
  </M.Root>
);
export const MenuItem = ({ className, danger, ...p }: React.ComponentProps<typeof M.Item> & { danger?: boolean }) => (
  <M.Item className={cn("flex cursor-pointer select-none items-center gap-2.5 rounded-[9px] px-3 py-2 text-[15px] font-medium outline-none data-disabled:pointer-events-none data-disabled:opacity-45 data-highlighted:bg-sand-soft [&_svg]:size-4.5 [&_svg]:text-mute", danger && "text-danger [&_svg]:text-danger", className)} {...p} />
);
export const MenuLine = () => <M.Separator className="mx-1 my-1.5 h-px bg-line" />;
