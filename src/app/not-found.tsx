import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Figure } from "@/components/figure";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="max-w-sm text-center">
        <Figure who="student" className="mx-auto mb-6 w-24" />
        <h1 className="text-[44px]">There&rsquo;s nothing here</h1>
        <p className="mb-6 mt-2 text-mute">The page may have moved, or it belongs to someone else and hasn&rsquo;t been shared with you.</p>
        <Button asChild><Link href="/home">Go to your documents</Link></Button>
      </div>
    </main>
  );
}
