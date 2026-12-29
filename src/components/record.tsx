"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Field } from "./ui/field";
import { Select, type Option } from "./ui/select";
/** Which club, and which year. */
export function RecordPick({ club, year, clubs, years }: { club: string; year: string; clubs: Option[]; years: Option[] }) {
  const router = useRouter(), [busy, start] = useTransition(), go = (c: string, y: string) => start(() => router.replace(`/events/record?${new URLSearchParams({ club: c || "none", year: y })}`, { scroll: false }));
  return <div aria-busy={busy} className="mb-6 grid max-w-xl gap-4 sm:grid-cols-2"><Field label="Club">{(p) => <Select {...p} value={club} none="Events without a club" options={clubs} onChange={(c) => go(c, year)} />}</Field><Field label="Year">{(p) => <Select {...p} value={year} options={years} onChange={(y) => go(club, y)} />}</Field></div>;
}
