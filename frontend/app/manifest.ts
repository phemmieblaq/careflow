import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CareFlow",
    short_name: "CareFlow",
    description: "CareFlow staff workspace",
    start_url: "/workspace",
    display: "standalone",
    background_color: "#f3f7fa",
    theme_color: "#082b45",
    icons: [192, 512].map((n) => ({
      src: "/careflow-" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  };
}
