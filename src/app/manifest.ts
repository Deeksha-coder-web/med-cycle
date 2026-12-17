import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MedCycle – Student Health",
    short_name: "MedCycle",
    description: "Medicines, prescriptions, hospitals, certificates and safe disposal.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f4ef",
    theme_color: "#f6f4ef",
    categories: ["health", "medical", "education"],
    lang: "en",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    // Long-press the home-screen icon to jump straight in.
    shortcuts: [
      {
        name: "Upload a prescription",
        short_name: "Prescription",
        url: "/prescriptions",
        icons: [{ src: "/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "My medicines",
        short_name: "Medicines",
        url: "/medicines",
        icons: [{ src: "/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Nearest hospital",
        short_name: "Hospital",
        url: "/hospitals",
        icons: [{ src: "/icon-192.png", sizes: "192x192" }],
      },
    ],
  };
}
