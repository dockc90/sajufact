import { SEO_GUIDE_UPDATED_DATE } from "@/lib/seo-guides";
import { SITE_ORIGIN } from "@/lib/site";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const pubDate = new Date(`${SEO_GUIDE_UPDATED_DATE}T00:00:00+09:00`).toUTCString();
  const homeUrl = `${SITE_ORIGIN}/`;

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml("달토사주 — 990원 정밀 사주 · 오늘 운세 무료 카드")}</title>
    <link>${escapeXml(homeUrl)}</link>
    <description>${escapeXml("생년월일만 입력하면 오늘 일진·조선 20계급 행운카드·내 사주 카드를 무료로 확인하고, 990원 정밀 사주와 2027 정미년 신년운세·오행 궁합·길일·시험운까지 한 번에 이용할 수 있습니다.")}</description>
    <language>ko</language>
    <lastBuildDate>${pubDate}</lastBuildDate>
    <atom:link href="${escapeXml(`${SITE_ORIGIN}/rss.xml`)}" rel="self" type="application/rss+xml" />
    <item>
      <title>${escapeXml("달토사주 — 990원 정밀 사주 · 오늘 운세 무료 카드")}</title>
      <link>${escapeXml(homeUrl)}</link>
      <guid isPermaLink="true">${escapeXml(homeUrl)}</guid>
      <description>${escapeXml("생년월일만 입력하면 오늘 일진·행운카드·내 사주 카드를 무료로 확인하고, 990원 정밀 사주와 2027 정미년 신년운세·오행 궁합·1:1 상담까지 한 번에 이용할 수 있습니다.")}</description>
      <category>${escapeXml("홈")}</category>
      <pubDate>${pubDate}</pubDate>
    </item>
  </channel>
</rss>`;

  return new Response(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
