import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SVAR — घर बनाने का पूरा हिसाब",
    short_name: "SVAR",
    description: "परिवार के घर निर्माण का आसान हिसाब",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f8f5",
    theme_color: "#245c48",
    lang: "hi",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
