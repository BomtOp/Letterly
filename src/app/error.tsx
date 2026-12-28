"use client";
import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("app error:", error); }, [error]);
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ground px-5">
      <div className="panel max-w-md p-7 text-center">
        <TriangleAlert className="mx-auto mb-3 size-8 text-danger" />
        <h1 className="text-2xl">Something went wrong</h1>
        <p className="mt-2 text-sm text-mute">An unexpected error occurred while loading this page. Your saved work is safe.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="lead" onClick={reset}>Try again</Button>
          <Button asChild><Link href="/home">Go home</Link></Button>
        </div>
      </div>
    </div>
  );
}
