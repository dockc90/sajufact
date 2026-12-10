import type { MetadataRoute } from "next";
import { POLICY_VERSION } from "@/lib/legal";
import { SEO_GUIDE_UPDATED_DATE, TEN_STEM_GUIDES } from "@/lib/seo-guides";
import { SITE_ORIGIN } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const stemEntries: MetadataRoute.Sitemap = TEN_STEM_GUIDES.map((stem) => ({
    url: `${SITE_ORIGIN}/saju-types/${stem.slug}`,
    lastModified: SEO_GUIDE_UPDATED_DATE,
    changeFrequency: "monthly",
    priority: 0.85,
  }));

  return [
    {
      url: SITE_ORIGIN,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${SITE_ORIGIN}/newyear-2027`,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "weekly",
      priority: 0.95,
    },
    {
      url: `${SITE_ORIGIN}/today-rank`,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_ORIGIN}/saju-types`,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${SITE_ORIGIN}/compatibility`,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${SITE_ORIGIN}/lucky-days-2027`,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${SITE_ORIGIN}/guide`,
      lastModified: SEO_GUIDE_UPDATED_DATE,
      changeFrequency: "weekly",
      priority: 0.88,
    },
    ...stemEntries,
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
