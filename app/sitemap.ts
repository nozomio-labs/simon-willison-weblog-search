import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://simon-willison.trynia.ai",
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
  ];
}
