"use client";
import { useSyncExternalStore } from "react";
import { Segmented } from "./ui/bits";
import { TEXT_KEY } from "@/lib/theme";

type Size = "normal" | "large" | "larger";
const now = (): Size => { const v = document.documentElement.dataset.text; return v === "large" || v === "larger" ? v : "normal"; };
const changes = (again: () => void) => { const o = new MutationObserver(again); o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-text"] }); return () => o.disconnect(); };
/** Bigger words everywhere, for an installed app has no zoom of its own. Letters print as they always did. */
export function TextSize() {
  const value = useSyncExternalStore(changes, now, () => "normal" as const);
  const set = (v: Size) => { try { localStorage.setItem(TEXT_KEY, v); } catch { /* For this visit only. */ } document.documentElement.dataset.text = v; };
  return <div className="mt-5"><p className="mb-2 text-sm font-bold">Text size</p><Segmented label="Text size" value={value} onChange={set} options={[{ value: "normal", label: "Normal" }, { value: "large", label: "Large" }, { value: "larger", label: "Larger" }]} /></div>;
}
