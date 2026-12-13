import type { MetadataRoute } from "next"

// PWA manifest for founderswing.com.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Founders Wing",
    short_name: "Founders Wing",
    description: "Build with AI. Get paid for it. A community for solo builders in India.",
    start_url: "/",
    display: "standalone",
    background_color: "#06090f",
    theme_color: "#06090f",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  }
}
