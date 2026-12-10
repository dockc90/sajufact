import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Sparkles } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import {
  SEO_HUB_LINKS,
  buildSeoPageJsonLd,
  type BreadcrumbItem,
} from "@/lib/seo-guides";

interface SeoPageShellProps {
  currentPath: string;
  pageTitle: string;
  pageDescription: string;
  pageType?: "Article" | "CollectionPage" | "WebPage";
  ogImage?: string;
  breadcrumbs: BreadcrumbItem[];
  ctaTitle?: string;
  ctaSubtitle?: string;
  ctaLabel?: string;
  ctaHref?: string;
  children: ReactNode;
}

const TOP_NAV_ITEMS = [
  { href: "/guide", label: "가이드" },
  { href: "/newyear-2027", label: "2027 운세" },
  { href: "/today-rank", label: "조선 신분" },
  { href: "/saju-types", label: "10천간" },
  { href: "/compatibility", label: "오행 궁합" },
  { href: "/lucky-days-2027", label: "손없는 날" },
];

export function SeoPageShell({
  currentPath,
  pageTitle,
  pageDescription,
  pageType = "WebPage",
  ogImage,
  breadcrumbs,
  ctaTitle = "내 생년월일로 10초 무료 사주 카드 뽑아보기",
  ctaSubtitle = "로그인 없이 오늘 조선 신분 카드·10천간 자연물상 카드 무료 확인, 정밀 사주는 당근 1개(990원)부터 시작해요.",
  ctaLabel = "무료로 내 사주 확인하기",
  ctaHref = "/?start=lifetime",
  children,
}: SeoPageShellProps) {
  const jsonLd = JSON.stringify(
    buildSeoPageJsonLd({
      path: currentPath,
      title: pageTitle,
      description: pageDescription,
      pageType,
      image: ogImage,
      breadcrumbs,
    })
  ).replace(/</g, "\\u003c");

  const relatedHubs = SEO_HUB_LINKS.filter((item) => item.href !== currentPath);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] text-[#261e3c]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />

      {/* 상단 고정 GNB (Pastel Moonlight Atelier) */}
      <header className="sticky top-0 z-40 border-b border-[#e9dff2]/90 bg-[#fdf7f2]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-serif text-base font-black tracking-tight text-[#261e3c] hover:text-[#4e3a8f] transition shrink-0"
          >
            <span aria-hidden="true">🐇</span>
            <span>달토사주</span>
          </Link>

          <nav
            aria-label="사주 가이드 메뉴"
            className="hidden md:flex items-center gap-1"
          >
            {TOP_NAV_ITEMS.map((item) => {
              const active =
                currentPath === item.href ||
                (item.href === "/saju-types" &&
                  currentPath.startsWith("/saju-types/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-[#4e3a8f] text-white"
                      : "text-[#4c435e] hover:bg-violet-100/70 hover:text-[#261e3c]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <Link
            href={ctaHref}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm hover:opacity-95 transition shrink-0"
          >
            <span>무료 사주 보기</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* 모바일 가로 스크롤 내비 */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto px-4 pb-2.5 no-scrollbar">
          {TOP_NAV_ITEMS.map((item) => {
            const active =
              currentPath === item.href ||
              (item.href === "/saju-types" &&
                currentPath.startsWith("/saju-types/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  active
                    ? "bg-[#4e3a8f] text-white"
                    : "bg-white/80 border border-[#e9dff2] text-[#4c435e]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6 sm:py-10 space-y-8">
        {/* Breadcrumb (JSON-LD BreadcrumbList와 1:1 일치) */}
        <nav aria-label="현재 위치" className="flex flex-wrap items-center gap-1 text-xs text-[#6a5f7d]">
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={crumb.href} className="inline-flex items-center gap-1">
                {idx > 0 && <ChevronRight className="h-3 w-3 text-[#6a5f7d]/70" aria-hidden="true" />}
                {isLast ? (
                  <span className="font-bold text-[#261e3c]" aria-current="page">
                    {crumb.name}
                  </span>
                ) : (
                  <Link href={crumb.href} className="hover:text-[#4e3a8f] underline-offset-4 hover:underline">
                    {crumb.name}
                  </Link>
                )}
              </span>
            );
          })}
        </nav>

        {/* 본문 콘텐츠 */}
        <article className="space-y-8">{children}</article>

        {/* 전환 CTA 카드 */}
        <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-8 text-white shadow-[0_20px_50px_rgba(27,19,52,0.22)]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-[11px] font-extrabold text-[#f7d78c]">
                <Sparkles className="h-3.5 w-3.5" />
                달토사주 0원 무료 체험 · 정밀 사주 990원부터
              </span>
              <h2 className="font-serif text-xl sm:text-2xl font-black leading-snug break-keep text-white">
                {ctaTitle}
              </h2>
              <p className="text-xs sm:text-sm text-purple-100/90 leading-relaxed break-keep">
                {ctaSubtitle}
              </p>
            </div>
            <Link
              href={ctaHref}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border border-white/25 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg hover:brightness-110 transition shrink-0"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <p className="mt-4 text-[11px] text-purple-200/80 break-keep">
            ※ 정밀 사주 7종 1당근(990원), 인생 10년 대운 2당근(1,980원) · 매일 밤 11시(자시) 1:1 상담 무료 수다권 3회 자동 충전
          </p>
        </section>

        {/* 함께 보면 좋은 가이드 (내부 링크 허브) */}
        <section className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-black text-[#261e3c]">
              함께 보면 좋은 달토사주 가이드 🌕
            </h2>
            <Link
              href="/guide"
              className="text-xs font-bold text-[#4e3a8f] hover:underline underline-offset-4"
            >
              전체 가이드 보기 →
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {relatedHubs.slice(0, 4).map((hub) => (
              <Link
                key={hub.href}
                href={hub.href}
                className="glass-card group rounded-2xl p-4 hover:border-[#6d42c7]/50 hover:-translate-y-0.5 transition flex flex-col justify-between gap-2"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[#fff4e8] border border-orange-200/80 px-2.5 py-0.5 text-[10px] font-extrabold text-[#c2410c]">
                      {hub.badge}
                    </span>
                    <span className="text-lg" aria-hidden="true">
                      {hub.emoji}
                    </span>
                  </div>
                  <h3 className="font-serif text-sm font-black text-[#261e3c] group-hover:text-[#4e3a8f] transition break-keep">
                    {hub.title}
                  </h3>
                  <p className="text-xs text-[#6a5f7d] leading-relaxed break-keep">
                    {hub.desc}
                  </p>
                </div>
                <span className="text-[11px] font-extrabold text-[#4e3a8f] inline-flex items-center gap-1 pt-1">
                  자세히 보기 <ArrowRight className="h-3 w-3" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <SiteFooter />
      </div>
    </div>
  );
}
