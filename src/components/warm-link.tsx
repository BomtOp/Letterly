"use client";
import Link from "next/link";
import { useState } from "react";

/** A link that fetches its page as soon as somebody reaches for it, so the page is usually there by the time they press. */
export function WarmLink(props: React.ComponentProps<typeof Link>) {
  const [near, setNear] = useState(false);
  const warm = () => setNear(true);
  return <Link {...props} prefetch={near ? true : undefined} onPointerEnter={warm} onPointerDown={warm} onFocus={warm} />;
}
