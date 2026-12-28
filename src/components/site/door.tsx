"use client";
import { useLayoutEffect } from "react";
import Link from "next/link";
import { Button } from "../ui/button";
import { knownHere } from "@/lib/theme";

type Kind = Pick<React.ComponentProps<typeof Button>, "variant" | "size" | "className">;
/**
 * The way in. The front page is the same file for everyone, made ahead of time, so it holds both doors and the browser
 * shows the right one before the first paint. It only decides a label: every page behind it checks who you are.
 */
export function Door({ open, both, ...kind }: Kind & { open: boolean; both?: boolean }) {
  useLayoutEffect(knownHere, []);
  return (
    <>
      <Button asChild {...kind}><Link href="/home" prefetch={false} className="when-in">Open letterly</Link></Button>
      {open && <Button asChild {...kind} variant="lead"><Link href="/signup" className="when-out">{both ? "Sign up" : "Create an account"}</Link></Button>}
      {(!open || both) && <Button asChild {...kind}><Link href="/signin" className="when-out">Sign in</Link></Button>}
    </>
  );
}
