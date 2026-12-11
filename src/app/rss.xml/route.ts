import {
  SEO_GUIDE_UPDATED_DATE,
  SEO_HUB_LINKS,
  TEN_STEM_GUIDES,
} from "@/lib/seo-guides";
import { SITE_ORIGIN } from "@/lib/site";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

interface RssItem {
  title: string;
  link: string;
  description: string;
  category: string;
}

export async function GET() {
  const pubDate = new Date(`${SEO_GUIDE_UPDATED_DATE}T00:00:00+09:00`).toUTCString();

  const items: RssItem[] = [
    {
      title: "달토사주 — 990원 정밀 사주 · 오늘 운세 무료 카드",
      link: `${SITE_ORIGIN}/`,
      description:
        "생년월일만 입력하면 오늘 일진·행운카드·내 사주 카드를 무료로 확인하고, 990원 정밀 사주와 2027 정미년 신년운세·오행 궁합·1:1 상담까지 한 번에 이용할 수 있습니다.",
      category: "홈",
    },
    {
      title: "사주·운세 가이드 백과 | 달토사주",
      link: `${SITE_ORIGIN}/guide`,
      description:
        "2027 정미년 신년운세, 10천간 자연물상 일간 백과, 조선 20계급 신분 도감, 오행 궁합, 2027년 손없는 날 달력을 한눈에 모아보는 달토사주 공식 가이드입니다.",
      category: "가이드",
    },
    ...SEO_HUB_LINKS.map((hub) => ({
      title: `${hub.title} | 달토사주`,
      link: `${SITE_ORIGIN}${hub.href}`,
      description: hub.desc,
      category: hub.badge,
    })),
    ...TEN_STEM_GUIDES.map((stem) => ({
      title: `${stem.nameKo} 성격·연애·재물·2027 정미년 운세 | 달토사주`,
      link: `${SITE_ORIGIN}/saju-types/${stem.slug}`,
      description: stem.summary,
      category: "10천간 도감",
    })),
  ];

  const itemsXml = items
    .map(
      (item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.link)}</guid>
      <description>${escapeXml(item.description)}</description>
      <category>${escapeXml(item.category)}</category>
      <pubDate>${pubDate}</pubDate>
    </item>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml("달토사주 — 990원 정밀 사주 · 오늘 운세 무료 카드")}</title>
    <link>${escapeXml(`${SITE_ORIGIN}/`)}</link>
    <description>${escapeXml("전통 만세력 진태양시 보정과 자연 물상 스토리텔링으로 풀어내는 달토사주 공식 사주·운세 가이드 및 서비스 소식")}</description>
    <language>ko</language>
    <lastBuildDate>${pubDate}</lastBuildDate>
    <atom:link href="${escapeXml(`${SITE_ORIGIN}/rss.xml`)}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control":
        "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400",
    },
  });
}
