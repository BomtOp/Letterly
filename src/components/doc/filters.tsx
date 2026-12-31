"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { LoaderCircle, Search } from "lucide-react";
import { Pills } from "./new-document";
import { Input } from "../ui/field";
import { Select } from "../ui/select";
import { CATEGORIES } from "@/lib/words";

type V = { q: string; status: string; category: string; club: string; department: string; whose: string; signed: string };
export function DocumentFilters({ value, clubs, departments, people }: { /** For a Super Admin, who can pick anyone. */ people: { id: string; name: string }[]; value: V; clubs: { id: string; name: string }[]; departments: { id: string; name: string }[] }) {
  const router = useRouter();
  const [busy, go] = useTransition();
  const [q, setQ] = useState(value.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (p: Partial<V>) => { const next = new URLSearchParams(Object.entries({ ...value, q, ...p }).filter(([, v]) => v)); go(() => router.replace(`/documents${next.size ? `?${next}` : ""}`, { scroll: false })); };
  return (
    <div className="mb-5 grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="relative">{busy ? <LoaderCircle className="absolute left-3.5 top-3.5 size-4.5 animate-spin text-mute" /> : <Search className="pointer-events-none absolute left-3.5 top-3.5 size-4.5 text-mute" />}
        <Input type="search" aria-label="Search documents" value={q} placeholder="Search names, text and reference numbers" className="h-11.5 pl-10.5" onChange={(e) => { const v = e.target.value; setQ(v); clearTimeout(timer.current); timer.current = setTimeout(() => set({ q: v.trim() }), 280); }} /></div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-center justify-between gap-3 sm:flex sm:flex-wrap">
        <Pills value={value.signed ? "signed" : value.status} onChange={(v) => set(v === "signed" ? { status: "", signed: "yes" } : { status: v, signed: "" })} options={[{ value: "draft", label: "Drafts" }, { value: "under_review", label: "In review" }, { value: "rejected", label: "Needs changes" }, { value: "approved", label: "Approved" }, { value: "issued", label: "Issued" }, { value: "signed", label: "Signed" }]} />
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Select aria-label="Kind" className="sm:w-42" value={value.category} none="Every kind" onChange={(category) => set({ category })} options={Object.entries(CATEGORIES).map(([value, label]) => ({ value, label }))} />
          {clubs.length > 0 && <Select aria-label="Club" className="sm:w-38" value={value.club} none="Every club" onChange={(club) => set({ club })} options={clubs.map((c) => ({ value: c.id, label: c.name }))} />}
          {departments.length > 1 && <Select aria-label="Department" className="sm:w-42" value={value.department} none="Every department" onChange={(department) => set({ department })} options={departments.map((c) => ({ value: c.id, label: c.name }))} />}
          <Select aria-label="Written by" className="sm:w-32" value={value.whose} none="Everyone's" onChange={(whose) => set({ whose })} options={[{ value: "mine", label: "Mine" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
        </div>
      </div>
    </div>
  );
}
