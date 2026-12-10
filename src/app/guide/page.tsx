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
import { SEO_HUB_LINKS, TEN_STEM_GUIDES } from "@/lib/seo-guides";

const PAGE_TITLE = "달토사주 사주·운세 가이드 백과 — 2027 정미년·10천간·조선 신분·궁합·손없는 날";
const PAGE_DESC =
  "어려운 한자 대신 자연 물상과 현실 처방전으로 풀어내는 달토사주 공식 명리 가이드. 2027 정미년 신년운세, 10천간 일간 백과, 조선 20계급 신분 도감, 오행 궁합, 2027년 손없는 날 달력을 한눈에 확인하세요.";

export const metadata: Metadata = {
  title: "사주·운세 가이드 백과",
  description: PAGE_DESC,
  alternates: { canonical: "/guide" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/guide",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
};

export default function GuideHubPage() {
  return (
    <SeoPageShell
      currentPath="/guide"
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESC}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "홈", href: "/" },
        { name: "사주·운세 가이드", href: "/guide" },
      ]}
      ctaTitle="가이드를 읽었다면 내 생년월일로 직접 확인해 보세요 🐇"
      ctaSubtitle="로그인 없이 10초 만에 오늘 조선 신분 카드와 내 10천간 자연물상 카드를 무료로 저장할 수 있어요."
      ctaLabel="무료 사주 카드 뽑기"
      ctaHref="/?start=lifetime"
    >
      {/* 히어로 */}
      <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-10 text-white shadow-[0_20px_54px_rgba(27,19,52,0.2)] space-y-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-extrabold text-[#f7d78c]">
          <Sparkles className="h-3.5 w-3.5" />
          달토사주 공식 명리 라이브러리
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-black leading-tight break-keep">
          어려운 한자 없이 한눈에 읽는
          <br className="hidden sm:inline" /> 달토사주 사주·운세 가이드 🌕
        </h1>
        <p className="max-w-2xl text-sm sm:text-base text-purple-100/90 leading-relaxed break-keep">
          전통 만세력 진태양시 보정과 자연 물상 스토리텔링을 바탕으로, 지금 가장 많이 찾는{" "}
          <strong className="text-[#f7d78c]">2027 정미년 신년운세</strong>,{" "}
          <strong className="text-[#f7d78c]">10천간 자연물상 유형</strong>,{" "}
          <strong className="text-[#f7d78c]">조선 20계급 신분 도감</strong>,{" "}
          <strong className="text-[#f7d78c]">오행 궁합</strong>,{" "}
          <strong className="text-[#f7d78c]">2027 손없는 날 달력</strong>을 알기 쉽게 정리했습니다.
        </p>
      </section>

      {/* 5대 핵심 테마 가이드 */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-black text-[#261e3c]">
            지금 바로 확인하는 5대 핵심 가이드
          </h2>
          <p className="text-xs sm:text-sm text-[#6a5f7d]">
            궁금한 주제를 선택해 핵심 원리를 읽고, 내 생년월일 맞춤 무료 카드로 바로 이어가 보세요.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SEO_HUB_LINKS.map((hub) => (
            <div
              key={hub.href}
              className="glass-card rounded-3xl p-5 flex flex-col justify-between gap-4 hover:border-[#6d42c7]/50 transition"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-[#fff4e8] border border-orange-200/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[#c2410c]">
                    {hub.badge}
                  </span>
                  <span className="text-2xl" aria-hidden="true">
                    {hub.emoji}
                  </span>
                </div>
                <h3 className="font-serif text-lg font-black text-[#261e3c] break-keep">
                  <Link href={hub.href} className="hover:text-[#4e3a8f] transition">
                    {hub.title}
                  </Link>
                </h3>
                <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
                  {hub.desc}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e9dff2]/80">
                <Link
                  href={hub.href}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#4e3a8f] hover:underline underline-offset-4"
                >
                  가이드 읽기 <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={hub.ctaHref}
                  className="rounded-full bg-violet-100/80 px-3 py-1 text-[11px] font-bold text-[#4e3a8f] hover:bg-violet-200/80 transition"
                >
                  무료 체험 →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 10천간 자연물상 퀵 링크 */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl font-black text-[#261e3c]">
              10천간 자연물상 일간별 2027 운세 바로가기
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#6a5f7d]">
              사주에서 나를 뜻하는 일간(日干) 10가지 유형별 성격·연애·재물·2027 정미년 흐름을 확인하세요.
            </p>
          </div>
          <Link
            href="/saju-types"
            className="text-xs font-extrabold text-[#4e3a8f] hover:underline underline-offset-4"
          >
            10천간 도감 전체 보기 →
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {TEN_STEM_GUIDES.map((stem) => {
            const theme = TEN_STEM_BG_THEMES[stem.hanja];
            const badge = ELEMENT_BADGE_STYLES[stem.element];
            return (
              <Link
                key={stem.slug}
                href={`/saju-types/${stem.slug}`}
                className="group rounded-2xl border border-[#e9dff2] bg-white/85 p-3 hover:border-[#6d42c7]/60 hover:-translate-y-0.5 transition space-y-2"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl">
                  <Image
                    src={withAssetVersion(theme.bgImage)}
                    alt={`${stem.nameKo} ${theme.themeLabel} 달토사주 자연물상 카드`}
                    fill
                    sizes="(max-width: 640px) 45vw, 180px"
                    className="object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>
                <div className="space-y-1">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badge.soft}`}
                  >
                    {stem.elementKo}
                  </span>
                  <p className="font-serif text-sm font-black text-[#261e3c] group-hover:text-[#4e3a8f]">
                    {stem.nameKo}
                  </p>
                  <p className="text-[11px] text-[#6a5f7d] truncate">
                    {theme.emoji} {theme.themeLabel}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </SeoPageShell>
  );
}
