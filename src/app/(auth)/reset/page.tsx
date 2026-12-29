import type { Metadata } from "next";
import { PasswordForm } from "@/components/auth-forms";
import { requireMe } from "@/lib/session";
export const metadata: Metadata = { title: "New password" };
/** The link in the email signs its owner in, and brings them here. */
export default async function Page() {
  const me = await requireMe();
  return <><h1 className="text-[44px]">Choose a new password</h1><p className="mb-7 mt-2 text-mute">For {me.email}.</p><PasswordForm first /></>;
}
