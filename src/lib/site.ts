import { CARROT_PACKAGES } from "@/lib/carrot-packages";
import { BUSINESS_INFO } from "@/lib/legal";

const rawOrigin =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
    : `https://${BUSINESS_INFO.domain}`);

export const SITE_ORIGIN = rawOrigin.replace(/\/+$/, "");

export function buildHomeJsonLd() {
  const prices = CARROT_PACKAGES.map((p) => p.price);
  const lowPrice = Math.min(...prices);
  const highPrice = Math.max(...prices);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_ORIGIN}/#organization`,
        name: BUSINESS_INFO.serviceName,
        alternateName: BUSINESS_INFO.serviceNameEn,
        legalName: BUSINESS_INFO.companyName,
        url: SITE_ORIGIN,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_ORIGIN}/logo/dalto-logo.png`,
          width: 512,
          height: 512,
        },
        email: BUSINESS_INFO.email,
        telephone: BUSINESS_INFO.phone,
        address: {
          "@type": "PostalAddress",
          streetAddress: BUSINESS_INFO.address,
          addressCountry: "KR",
        },
        contactPoint: {
          "@type": "ContactPoint",
          contactType: "customer support",
          email: BUSINESS_INFO.email,
          telephone: BUSINESS_INFO.phone,
          availableLanguage: ["Korean"],
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_ORIGIN}/#website`,
        name: BUSINESS_INFO.serviceName,
        alternateName: BUSINESS_INFO.serviceNameEn,
        url: SITE_ORIGIN,
        inLanguage: "ko-KR",
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_ORIGIN}/#app`,
        name: "달토사주 — 990원 정밀 사주 · 오늘 운세 무료 카드",
        url: SITE_ORIGIN,
        applicationCategory: "LifestyleApplication",
        operatingSystem: "All",
        inLanguage: "ko-KR",
        description:
          "전통 만세력 진태양시 보정과 자연 물상 스토리텔링으로 오늘 일진·행운카드·내 사주 카드를 무료로 확인하고, 990원 정밀 사주·2027 정미년 신년운세·오행 궁합·1:1 상담을 제공하는 웹 서비스입니다.",
        image: `${SITE_ORIGIN}/og/dalto-og-v4.webp`,
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
        offers: {
          "@type": "AggregateOffer",
          priceCurrency: "KRW",
          lowPrice,
          highPrice,
          offerCount: CARROT_PACKAGES.length,
          offers: CARROT_PACKAGES.map((pkg) => ({
            "@type": "Offer",
            name: `${pkg.name} (${pkg.baseCoins}당근${pkg.bonusCoins > 0 ? ` + 보너스 ${pkg.bonusCoins}당근, 총 ${pkg.totalCoins}당근` : ""})`,
            description: pkg.desc,
            price: pkg.price,
            priceCurrency: "KRW",
            availability: "https://schema.org/InStock",
            url: `${SITE_ORIGIN}/`,
          })),
        },
      },
    ],
  };
}
