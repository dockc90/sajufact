import type { Metadata } from "next";
import {
  Gaegu,
  Gowun_Batang,
  Gowun_Dodum,
  Jua,
  Noto_Sans_KR,
  Noto_Serif_KR,
  Yeon_Sung,
} from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { ContentProtection } from "@/components/ContentProtection";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { KakaoInAppRedirect } from "@/components/KakaoInAppRedirect";
import { UtmTracker } from "@/components/UtmTracker";
import { BUSINESS_INFO } from "@/lib/legal";
import { SITE_ORIGIN, buildHomeJsonLd } from "@/lib/site";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans",
  subsets: ["latin"],
  display: "swap",
});

const notoSerifKr = Noto_Serif_KR({
  variable: "--font-noto-serif",
  subsets: ["latin"],
  display: "swap",
});

const juaFont = Jua({
  variable: "--font-dalto-jua",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const gaeguFont = Gaegu({
  variable: "--font-dalto-gaegu",
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const gowunBatangFont = Gowun_Batang({
  variable: "--font-dalto-gowun-batang",
  weight: ["400", "700"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const gowunDodumFont = Gowun_Dodum({
  variable: "--font-dalto-gowun-dodum",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const yeonSungFont = Yeon_Sung({
  variable: "--font-dalto-yeon-sung",
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const SEO_DEFAULT_TITLE = "990원 정밀 사주 · 오늘 운세 무료 카드 | 달토사주";
const SEO_DEFAULT_DESC =
  "생년월일로 오늘 일진·행운카드·내 사주 카드를 무료 확인하세요. 990원 정밀 사주, 2027 신년운세, 오행 궁합까지 달토사주에서.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  alternates: {
    canonical: "/",
    types: {
      "application/rss+xml": "/rss.xml",
    },
  },
  verification: {
    google:
      process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() ||
      "Eo4gBPXnfVOkk2Yp5fm3wTxD0JPqHWcnKc2kGqyMTxA",
    other: {
      "naver-site-verification":
        process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION?.trim() ||
        "713e1ef18e76ab0418cdb5ec8d9bddf99cd0f5e0",
    },
  },
  title: {
    default: SEO_DEFAULT_TITLE,
    template: "%s | 달토사주",
  },
  description: SEO_DEFAULT_DESC,
  keywords: [
    "달토사주",
    "990원 사주",
    "오늘 운세 무료",
    "오늘의 일진",
    "조선 20계급 운세",
    "2027 신년운세",
    "2027 정미년 운세",
    "2027 손없는 날",
    "길일 택일",
    "무료 사주 카드",
    "오행 궁합",
    "연애 도화살",
    "인생 10년 대운",
    "시험 합격운",
    "AI 사주 상담",
  ],
  authors: [{ name: BUSINESS_INFO.companyName, url: SITE_ORIGIN }],
  creator: BUSINESS_INFO.serviceName,
  publisher: BUSINESS_INFO.companyName,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/logo/dalto-logo.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [{ url: "/logo/dalto-logo.png", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    url: SITE_ORIGIN,
    locale: "ko_KR",
    siteName: "달토사주",
    title: SEO_DEFAULT_TITLE,
    description: SEO_DEFAULT_DESC,
    images: [
      {
        url: "/og/dalto-og-v4.jpg",
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "달토사주 — 990원 정밀 사주 · 오늘 운세 무료 카드",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_DEFAULT_TITLE,
    description: SEO_DEFAULT_DESC,
    images: ["/og/dalto-og-v4.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const structuredData = JSON.stringify(buildHomeJsonLd()).replace(/</g, "\\u003c");

  return (
    <html
      lang="ko"
      className={`${notoSansKr.variable} ${notoSerifKr.variable} ${juaFont.variable} ${gaeguFont.variable} ${gowunBatangFont.variable} ${gowunDodumFont.variable} ${yeonSungFont.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#fdf7f2] text-[#261e3c] font-sans selection:bg-violet-200/70 selection:text-[#261e3c]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: structuredData }}
        />
        <KakaoInAppRedirect />
        <main className="dalto-app-shell min-h-screen w-full flex flex-col relative overflow-x-clip">
          {children}
        </main>
        <ContentProtection />
        <UtmTracker />
        <GoogleAnalytics />
        <Analytics />
      </body>
    </html>
  );
}
