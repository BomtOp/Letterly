"use client";
import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Segmented, Tip } from "./ui/bits";
import { THEME_KEY } from "@/lib/theme";
import { cn } from "@/lib/utils";

type Choice = "light" | "dark" | "device";
const KEY = THEME_KEY, CHANGED = THEME_KEY;
const choose = (c: Choice) => { try { if (c === "device") localStorage.removeItem(KEY); else localStorage.setItem(KEY, c); } catch { /* Private windows may not keep it. */ } dispatchEvent(new Event(CHANGED)); };
const watch = (again: () => void) => {
  const o = new MutationObserver(again);
  o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  addEventListener(CHANGED, again);
  return () => { o.disconnect(); removeEventListener(CHANGED, again); };
};
const chosen = (): Choice => { try { const t = localStorage.getItem(KEY); return t === "light" || t === "dark" ? t : "device"; } catch { return "device"; } };

/** One press between light and dark. It sits at the top of every page. */
export function ThemeButton({ className }: { className?: string }) {
  const dark = useSyncExternalStore(watch, () => document.documentElement.dataset.theme === "dark", () => false);
  return (
    <Tip label={dark ? "Light mode" : "Dark mode"}>
      <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode" onClick={() => choose(dark ? "light" : "dark")}
        className={cn("grid size-10 shrink-0 place-items-center rounded-control text-ink transition-colors duration-100 hover:bg-sand-soft", className)}>
        <Moon className="size-5 dark:hidden" strokeWidth={2.3} /><Sun className="hidden size-5 dark:block" strokeWidth={2.3} />
      </button>
    </Tip>
  );
}

/** The full choice, under Your details. */
export function ThemeChoice() {
  const value = useSyncExternalStore(watch, chosen, () => "device" as const);
  return <Segmented label="Appearance" value={value} onChange={choose} options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "device", label: "Same as device" }]} />;
}
