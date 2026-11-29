import type { Metadata } from "next";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const notoSerifKr = Noto_Serif_KR({
  variable: "--font-noto-serif",
  subsets: ["latin"],
  weight: ["400", "600", "700", "900"],
  display: "swap",
});

const siteOrigin =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://daltosaju.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: "달토사주 | 990원 정밀 사주 · 달토 사주 카드",
  description:
    "오늘 일진 무료, 990원 사주, 2027 정미년 신년운세, 연애·궁합, 시험·합격운, 16종 티어별 달토 사주 카드까지 한 번에 확인하세요.",
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "달토사주",
    title: "달토사주 · 990원 사주 & 달토 사주 카드",
    description: "오늘 일진 무료 · 2027 신년운세 · 16종 달토 사주 카드 소장",
    images: [
      {
        url: "/og/dalto-og-v2.jpg",
        width: 1200,
        height: 630,
        alt: "달토사주 — 990원 사주 & 달토 사주 카드",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "달토사주 · 990원 사주 & 달토 사주 카드",
    description: "오늘 일진 무료 · 2027 신년운세 · 16종 달토 사주 카드 소장",
    images: ["/og/dalto-og-v2.jpg"],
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
      <body className="min-h-full bg-[#fdf6f0] text-slate-900 font-sans selection:bg-violet-200/70 selection:text-slate-900">
        <main className="min-h-screen w-full flex flex-col relative overflow-x-clip">
          {children}
        </main>
      </body>
    </html>
  );
}
