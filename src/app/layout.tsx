import type { Metadata, Viewport } from "next";
import "@fontsource-variable/figtree";
import "@fontsource/bangers/400.css";
import "@fontsource/tinos/400.css";
import "@fontsource/tinos/700.css";
import "@fontsource/tinos/400-italic.css";
import "@fontsource/tinos/700-italic.css";
import "./globals.css";
import { DOCUMENT_CSS } from "@/engine/css";
import { THEME_SCRIPT } from "@/lib/theme";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || "http://localhost:3000"),
  title: { default: "letterly. Every document. Effortlessly.", template: "%s | letterly." },
  description: "Letters, permissions, reports and circulars for your campus. Written on your letterhead, approved in order, ready to print.",
  applicationName: "letterly.",
  appleWebApp: { capable: true, title: "letterly.", statusBarStyle: "default" },
  robots: { index: false, follow: false }, // A private tool for one group.
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fff2da" };

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body>
        <style dangerouslySetInnerHTML={{ __html: DOCUMENT_CSS }} />
        {children}
        <Toaster position="bottom-center" offset={24} mobileOffset={{ bottom: 88 }} toastOptions={{ unstyled: true, classNames: {
          toast: "flex w-full items-center gap-3 rounded-[16px] border-[2.5px] border-ink bg-surface px-4 py-3 text-[15px] font-semibold text-ink shadow-[4px_4px_0_var(--shade)]", actionButton: "ml-auto shrink-0 rounded-[10px] border-2 border-ink bg-sand px-3 py-1 text-sm font-bold", icon: "shrink-0" } }} />
      </body>
    </html>
  );
}
