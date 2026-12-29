import type { NextConfig } from "next";

const files = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321");

const config: NextConfig = {
  // Logos and letterheads are print size. Screens get smaller copies, which never change because every upload has its own name.
  images: { remotePatterns: [new URL("/storage/v1/object/public/brand/**", files)], qualities: [75, 90], minimumCacheTTL: 31536000, dangerouslyAllowLocalIP: /^(localhost|127\.)/.test(files.hostname) },
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  // In development Next prints what each form sends, passwords included.
  logging: { serverFunctions: false },
  serverExternalPackages: ["puppeteer-core", "@sparticuz/chromium", "sharp"],
  // The PDF embeds these fonts, reading them from disk, and needs a browser on hosts that have none.
  // The star stands for [id], which would be read as a pattern here.
  outputFileTracingIncludes: Object.fromEntries(["/api/documents/*/pdf", "/api/events/*/certificates", "/api/record"].map((at) => [at, ["./node_modules/@fontsource/{tinos,arimo,source-serif-4,figtree}/files/*-latin*-{400,700}-*.woff2", "./node_modules/@sparticuz/chromium/bin/**"]])),
  experimental: { agentUpgrade: false, serverActions: { bodySizeLimit: "9mb" } },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
      ],
    }];
  },
};
export default config;
