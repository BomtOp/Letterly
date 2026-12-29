import { AsyncLocalStorage } from "node:async_hooks";

export type Live = { /** Everything written so far. */ show: (text: string) => void; /** Puts back what was held back from the AI, before anyone reads it. */ read?: (text: string) => string };
/** Somebody watching this request being written. Nobody is, unless the request came in through /api/ai. */
export const live = new AsyncLocalStorage<Live>();
export const watching = () => live.getStore();
export const reader = (read: (text: string) => string) => { const w = live.getStore(); if (w) w.read = read; };
