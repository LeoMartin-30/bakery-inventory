import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fournil · Inventaire",
    short_name: "Fournil",
    start_url: "/",
    display: "standalone",
    background_color: "#100e0c",
    theme_color: "#b45309",
    lang: "fr",
  };
}
