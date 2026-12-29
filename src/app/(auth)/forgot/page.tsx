import type { Metadata } from "next";
import { ForgotForm } from "@/components/auth-forms";
import { joining } from "@/lib/joining";
export const metadata: Metadata = { title: "Forgot password" };
export default async function Page() { return <ForgotForm mail={(await joining()).mail} />; }
