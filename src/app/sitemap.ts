import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://daltosaju.vercel.app");
  return [
    {
      url: baseUrl,
      lastModified: "2026-11-27",
      changeFrequency: "daily",
      priority: 1,
    },
  ];
}
