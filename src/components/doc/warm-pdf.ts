"use client";
import { useEffect } from "react";

let last = 0;
/** Gets the PDF maker ready while somebody writes or reads, so their first download doesn't wait for it to start. */
export function useWarmPdf(id: string) {
  useEffect(() => {
    const t = setTimeout(() => {
      if (Date.now() - last < 240_000) return;
      last = Date.now();
      void fetch(`/api/documents/${id}/pdf?warm`, { priority: "low" }).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
  }, [id]);
}
