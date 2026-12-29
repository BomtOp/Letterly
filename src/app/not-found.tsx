import Link from "next/link";
import { Flight } from "@/components/flight";
import { Toy } from "@/components/toy";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-3xl content-center gap-10 px-5 py-12">
      <div className="grid justify-items-center text-center">
        <Toy of="ghost" className="mb-5 size-24 sm:size-24" />
        <h1 className="text-[44px]">There&rsquo;s nothing here</h1>
        <p className="mb-6 mt-2 max-w-[44ch] text-mute">The page may have moved, or it belongs to someone else and hasn&rsquo;t been shared with you.</p>
        <Button asChild variant="lead"><Link href="/home">Go to your documents</Link></Button>
      </div>
      <Flight className="toy" />
    </main>
  );
}
