import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "@fontsource/tinos/400.css";
import "@fontsource/tinos/700.css";
import "@fontsource/tinos/400-italic.css";
import "@fontsource/tinos/700-italic.css";
import "./globals.css";
import { DOCUMENT_CSS } from "@/engine/css";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || "http://localhost:3000"),
  title: { default: "letterly. Every document. Effortlessly.", template: "%s | letterly." },
  description: "Letters, permissions, reports and circulars for your campus. Written on your letterhead, approved in order, ready to print.",
  robots: { index: false, follow: false }, // A private tool for one group.
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f7f9" };

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <style dangerouslySetInnerHTML={{ __html: DOCUMENT_CSS }} />
        {children}
        <Toaster position="bottom-center" offset={24} mobileOffset={{ bottom: 88 }} toastOptions={{ unstyled: true, classNames: {
          toast: "flex w-full items-center gap-3 rounded-[14px] bg-ink px-4 py-3 text-[15px] font-medium text-white shadow-float", actionButton: "ml-auto shrink-0 rounded-lg bg-white/15 px-3 py-1.5 text-sm font-semibold hover:bg-white/25", icon: "shrink-0" } }} />
      </body>
    </html>
  );
}
