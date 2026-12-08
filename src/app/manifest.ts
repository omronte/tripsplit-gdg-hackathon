import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TripSplit",
    short_name: "TripSplit",
    description: "A shared travel journal for group journeys.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3eee2",
    theme_color: "#f3eee2",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
