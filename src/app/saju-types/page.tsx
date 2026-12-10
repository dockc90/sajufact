import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { SeoPageShell } from "@/components/seo/SeoPageShell";
import { withAssetVersion } from "@/lib/asset-version";
import {
  ELEMENT_BADGE_STYLES,
  TEN_STEM_BG_THEMES,
} from "@/lib/elementVisuals";
import { TEN_STEM_GUIDES } from "@/lib/seo-guides";

const PAGE_TITLE = "사주 10천간 자연물상 유형 백과 — 갑목·을목·병화·정화·무토·기토·경금·신금·임수·계수";
const PAGE_DESC =
  "사주에서 나를 상징하는 10천간(일간) 성격·연애·재물·2027년 정미년 운세를 자연 물상으로 알기 쉽게 정리했습니다. 갑목 큰 소나무부터 계수 봄비까지 내 사주 유형을 확인하고 무료 카드를 받아보세요.";

export const metadata: Metadata = {
  title: "사주 10천간 자연물상 유형 백과 (갑목~계수)",
  description: PAGE_DESC,
  keywords: [
    "10천간 성격",
    "사주 일간 유형",
    "갑목 을목 병화 정화 무토 기토 경금 신금 임수 계수",
    "내 사주 자연물상",
    "무료 사주 카드",
  ],
  alternates: { canonical: "/saju-types" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/saju-types",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
};

export default function SajuTypesHubPage() {
  return (
    <SeoPageShell
      currentPath="/saju-types"
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESC}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "홈", href: "/" },
        { name: "가이드", href: "/guide" },
        { name: "10천간 자연물상 도감", href: "/saju-types" },
      ]}
      ctaTitle="내 일간이 10천간 중 무엇인지 모르시나요?"
      ctaSubtitle="생년월일만 입력하면 전통 만세력 진태양시 보정으로 내 일간과 9:16 자연물상 사주카드 #1을 10초 만에 무료로 만들어 드려요."
      ctaLabel="내 10천간 무료 카드 뽑기"
      ctaHref="/?start=lifetime"
    >
      {/* 히어로 */}
      <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-10 text-white shadow-[0_20px_54px_rgba(27,19,52,0.22)] space-y-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-extrabold text-[#f7d78c]">
          <Sparkles className="h-3.5 w-3.5" />
          목·화·토·금·수 × 음양 = 10가지 자연 물상
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-black leading-tight break-keep">
          사주 10천간(일간) 자연물상 백과
        </h1>
        <p className="max-w-3xl text-sm sm:text-base text-purple-100/90 leading-relaxed break-keep">
          사주팔자 여덟 글자 중 태어난 날의 천간인 <strong className="text-[#f7d78c]">일간(日干)</strong>은
          &lsquo;나 자신&rsquo;의 본질과 기질을 상징합니다. 소나무(갑목), 들꽃(을목), 태양(병화), 촛불(정화),
          태산(무토), 대지(기토), 강철(경금), 보석(신금), 바다(임수), 봄비(계수) 중 나의 자연 물상을 클릭해
          성격·연애·재물·2027 정미년 운세를 자세히 살펴보세요.
        </p>
      </section>

      {/* 10천간 카드 그리드 */}
      <section className="grid gap-4 sm:grid-cols-2">
        {TEN_STEM_GUIDES.map((stem) => {
          const theme = TEN_STEM_BG_THEMES[stem.hanja];
          const badge = ELEMENT_BADGE_STYLES[stem.element];
          return (
            <Link
              key={stem.slug}
              href={`/saju-types/${stem.slug}`}
              className="glass-card group rounded-3xl p-4 sm:p-5 flex gap-4 items-start hover:border-[#6d42c7]/60 hover:-translate-y-0.5 transition"
            >
              <div className="relative h-28 w-28 sm:h-32 sm:w-32 shrink-0 overflow-hidden rounded-2xl bg-[#fdf7f2]">
                <Image
                  src={withAssetVersion(theme.bgImage)}
                  alt={`${stem.nameKo} ${theme.themeLabel} 달토사주 카드`}
                  fill
                  sizes="128px"
                  className="object-cover group-hover:scale-105 transition duration-300"
                />
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${badge.soft}`}
                  >
                    {stem.elementKo} · {stem.yinYang}
                  </span>
                  <span className="rounded-full bg-[#fff4e8] border border-orange-200/70 px-2 py-0.5 text-[10px] font-bold text-[#c2410c]">
                    2027 {stem.year2027.tenGodStem}
                  </span>
                </div>
                <h2 className="font-serif text-lg font-black text-[#261e3c] group-hover:text-[#4e3a8f] transition">
                  {stem.nameKo}{" "}
                  <span className="font-sans text-xs font-bold text-[#6a5f7d]">
                    — {theme.emoji} {theme.themeLabel}
                  </span>
                </h2>
                <p className="text-xs text-[#4c435e] leading-relaxed line-clamp-2 break-keep">
                  {stem.summary}
                </p>
                <p className="pt-1 text-xs font-extrabold text-[#4e3a8f] inline-flex items-center gap-1">
                  성격 · 연애 · 2027 운세 자세히 보기 <ArrowRight className="h-3.5 w-3.5" />
                </p>
              </div>
            </Link>
          );
        })}
      </section>
    </SeoPageShell>
  );
}
