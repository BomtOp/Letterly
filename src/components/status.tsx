import { STATUSES, type Status } from "@/lib/words";
import { cn } from "@/lib/utils";

/** Each status has its own shape, so it reads without colour. */
const MARK: Record<Status, React.ReactNode> = {
  draft: <circle cx="10" cy="10" r="7.5" fill="#fff" strokeDasharray="3.4 3" />,
  submitted: <><circle cx="10" cy="10" r="7.5" fill="#FFE9BD" /><path d="M10 6v4l2.6 1.8" fill="none" /></>,
  under_review: <><circle cx="10" cy="10" r="7.5" fill="#fff" /><path d="M10 2.500a7.500 7.500 0 0 1 0 15z" fill="#27A8FF" stroke="none" /><circle cx="10" cy="10" r="7.5" fill="none" /></>,
  approved: <><circle cx="10" cy="10" r="7.5" fill="#27A8FF" /><path d="M6.800 10.300l2.200 2.200 4.300-4.600" fill="none" /></>,
  rejected: <><path d="M10 2.300l8 14.700H2z" fill="#FF6FB1" /><path d="M10 8v3.800M10 14.200v.1" fill="none" /></>,
  issued: <><path d="M10 1.800l2.300 1.700 2.900-.1.800 2.700 2.300 1.700-1 2.700 1 2.700-2.300 1.700-.8 2.700-2.900-.1L10 19l-2.300-1.700-2.900.1-.8-2.700L1.700 13l1-2.700-1-2.700L4 5.900l.8-2.700 2.900.1z" fill="#FF9330" transform="translate(.9 .7) scale(.91)" /><path d="M6.800 10.300l2.200 2.200 4.300-4.600" fill="none" /></>,
};
export const StatusMark = ({ status, className }: { status: Status; className?: string }) => (
  <svg viewBox="0 0 20 20" stroke="#1B1830" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cn("size-4.5 shrink-0", className)}>{MARK[status]}</svg>
);
export const StatusTag = ({ status, className }: { status: Status; className?: string }) => (
  <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold", className)}><StatusMark status={status} />{STATUSES[status]}</span>
);
