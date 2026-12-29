import type { Metadata } from "next";
import { Flight } from "@/components/flight";
import { StickerBook } from "@/components/play";
import { Head } from "@/components/shell";
import { requireMe } from "@/lib/session";
import { stickersFor } from "@/lib/stickers";
export const metadata: Metadata = { title: "Play" };
export default async function Page() {
  const me = await requireMe();
  return (
    <>
      <Head title="Play" under="Get the letter into the Principal's tray. Everyone gets the same five throws today, and new winds tomorrow." />
      <Flight className="mx-auto mb-14 max-w-4xl" />
      <StickerBook of={stickersFor(me.role)} />
      <p className="mt-6 text-sm text-mute">Your stickers and throws are kept on this device, and nobody else sees them.</p>
    </>
  );
}
