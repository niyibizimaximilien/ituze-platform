import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ituze Real Estate",
    short_name: "Ituze",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f5f6ff",
    theme_color: "#1c2141",
    icons: [{ src: "/brand/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
