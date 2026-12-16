import type { MetadataRoute } from "next";
import { POLICY_VERSION } from "@/lib/legal";
import { SEO_GUIDE_UPDATED_DATE } from "@/lib/seo-guides";
import { SITE_ORIGIN } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_ORIGIN,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${SITE_ORIGIN}/terms`,
      lastModified: POLICY_VERSION,
      changeFrequency: "monthly",
      priority: 0.3,
    },
    {
      url: `${SITE_ORIGIN}/privacy`,
      lastModified: POLICY_VERSION,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];
}
