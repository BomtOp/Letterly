import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/home", name: "letterly.", short_name: "letterly.", description: "Letters, permissions, reports and circulars for your campus.", start_url: "/home", scope: "/", display: "standalone", background_color: "#fff2da", theme_color: "#fff2da", lang: "en-IN",
    icons: [{ src: "/icons/192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/512-cut.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    shortcuts: [{ name: "New document", url: "/documents/new" }, { name: "Events", url: "/events" }],
  };
}
