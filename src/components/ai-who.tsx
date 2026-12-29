"use client";
import { createContext, useContext } from "react";
import type { Helpers } from "@/lib/helpers";

const Who = createContext<Helpers>({ main: "Google", spare: null });
/** Tells every page which companies the AI help comes from, so what people read about it is always what happens. */
export const AiWho = ({ value, children }: { value: Helpers; children: React.ReactNode }) => <Who.Provider value={value}>{children}</Who.Provider>;
export const useWho = () => useContext(Who);
