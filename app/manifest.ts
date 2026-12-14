import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Hostless",
    short_name: "Hostless",
    description: "Communities run by an AI host, safe to meet in person.",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#090d12",
    theme_color: "#090d12",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
