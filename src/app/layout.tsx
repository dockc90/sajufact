import type { Metadata } from "next";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { ContentProtection } from "@/components/ContentProtection";
import { UtmTracker } from "@/components/UtmTracker";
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

const siteOrigin =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://daltosaju.com");

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  verification: {
    google: "Eo4gBPXnfVOkk2Yp5fm3wTxD0JPqHWcnKc2kGqyMTxA",
    other: {
      "naver-site-verification": "4d20efa0aa5a9350523b6497c899a84cd07a548b",
    },
  },
  title: "달토사주 | 990원 정밀 사주 · 달토 사주 카드",
  description:
    "오늘 일진·행운카드 #1·사주카드 #1 무료! 990원 사주, 2027 정미년 신년운세, 연애·궁합, 시험·합격운, 행운카드 240종·사주카드 120종 달토 카드까지 한 번에 확인하세요.",
  icons: {
    icon: [
      { url: "/logo/dalto-logo.png", type: "image/png" },
    ],
    shortcut: ["/logo/dalto-logo.png"],
    apple: [
      { url: "/logo/dalto-logo.png", type: "image/png" },
    ],
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "달토사주",
    title: "990원 신년운세 · 달토사주",
    description: "오늘 일진 무료로 확인해요",
    images: [
      {
        url: "/og/dalto-og-v4.webp",
        width: 1200,
        height: 630,
        alt: "달토사주 — 990원 신년운세",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "990원 신년운세 · 달토사주",
    description: "오늘 일진 무료로 확인해요",
    images: ["/og/dalto-og-v4.webp"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${notoSansKr.variable} ${notoSerifKr.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#fdf7f2] text-[#261e3c] font-sans selection:bg-violet-200/70 selection:text-[#261e3c]">
        <main className="min-h-screen w-full flex flex-col relative overflow-x-clip">
          {children}
        </main>
        <ContentProtection />
        <UtmTracker />
        <Analytics />
      </body>
    </html>
  );
}
