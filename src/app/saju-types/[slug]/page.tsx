import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Compass,
  HeartHandshake,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { SeoPageShell } from "@/components/seo/SeoPageShell";
import { withAssetVersion } from "@/lib/asset-version";
import {
  TEN_STEM_GUIDES,
  TEN_STEM_GUIDE_BY_SLUG,
  getTenStemGuide,
  getTenStemVisualBundle,
} from "@/lib/seo-guides";

export function generateStaticParams() {
  return TEN_STEM_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getTenStemGuide(slug);
  if (!guide) {
    return { title: "10천간 사주 가이드" };
  }
  const { theme } = getTenStemVisualBundle(guide);
  const title = `${guide.nameKo} 성격 · 연애 · 재물 · 2027 정미년 운세 (${theme.themeLabel})`;
  const description = `${guide.nameKo}(${guide.natureObject}) 일간의 핵심 기질, 강점·주의 포인트, 궁합이 좋은 일간, 그리고 2027년 정미년 ${guide.year2027.tenGodStem}·${guide.year2027.tenGodBranch} 운세를 달토사주에서 알기 쉽게 확인하세요.`;

  return {
    title,
    description,
    keywords: [
      `${guide.hangul}${guide.elementKo.charAt(0)} 성격`,
      `${guide.nameKo} 2027 운세`,
      `${guide.nameKo} 연애`,
      `${guide.nameKo} 궁합`,
      `${guide.nameKo} 재물운`,
      "10천간 사주",
      "달토사주",
    ],
    alternates: { canonical: `/saju-types/${guide.slug}` },
    openGraph: {
      title: `${title} | 달토사주`,
      description,
      url: `/saju-types/${guide.slug}`,
      images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
    },
  };
}

export default async function SajuStemDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getTenStemGuide(slug);
  if (!guide) {
    notFound();
  }

  const { theme, badge } = getTenStemVisualBundle(guide);
  const pageTitle = `${guide.nameKo} 성격·연애·재물·2027 정미년 운세 완전 가이드`;

  return (
    <SeoPageShell
      currentPath={`/saju-types/${guide.slug}`}
      pageTitle={pageTitle}
      pageDescription={guide.summary}
      pageType="Article"
      ogImage={theme.bgImage}
      breadcrumbs={[
        { name: "홈", href: "/" },
        { name: "가이드", href: "/guide" },
        { name: "10천간 도감", href: "/saju-types" },
        { name: guide.nameKo, href: `/saju-types/${guide.slug}` },
      ]}
      ctaTitle={`내 사주가 진짜 ${guide.nameKo}인지, 2027년 월별 흐름까지 확인해 보세요`}
      ctaSubtitle="같은 일간이라도 월지·일지·오행 비율에 따라 풀이가 크게 달라집니다. 로그인 없이 10초 만에 내 원국과 무료 자연물상 카드를 확인해 보세요."
      ctaLabel="내 사주 무료 카드 + 2027 운세 보기"
      ctaHref="/?start=newyear2027"
    >
      {/* 히어로: 4:3 달토 아트워크 + 일간 핵심 요약 */}
      <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-8 text-white shadow-[0_20px_54px_rgba(27,19,52,0.22)]">
        <div className="grid gap-6 md:grid-cols-[240px_1fr] items-center">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/20 shadow-lg">
            <Image
              src={withAssetVersion(theme.bgImage)}
              alt={`${guide.nameKo} ${guide.natureObject} 달토사주 자연물상 카드`}
              fill
              priority
              sizes="(max-width: 768px) 92vw, 240px"
              className="object-cover"
            />
          </div>

          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${badge.solid}`}
              >
                {guide.elementKo} · {guide.yinYang}
              </span>
              <span className="rounded-full bg-white/12 border border-white/20 px-3 py-0.5 text-xs font-bold text-[#f7d78c]">
                {theme.emoji} {guide.natureObject}
              </span>
            </div>

            <h1 className="font-serif text-2xl sm:text-3xl font-black leading-tight break-keep">
              {guide.headline}
            </h1>

            <p className="text-sm text-purple-100/90 leading-relaxed break-keep">
              {guide.summary}
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/?start=lifetime"
                className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border border-white/25 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-md hover:brightness-110 transition"
              >
                <span>내 {guide.nameKo} 무료 카드 뽑기</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/?start=newyear2027"
                className="inline-flex items-center gap-1.5 rounded-2xl bg-white/10 border border-white/20 px-4 py-2.5 text-xs sm:text-sm font-bold text-white hover:bg-white/15 transition"
              >
                <span>2027 정미년 운세 확인</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2027 정미년 운세 하이라이트 */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 border-[#6d42c7]/30 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-xl font-black text-[#261e3c] flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-[#6d42c7]" />
            2027 정미년(丁未年) {guide.nameKo} 운세 핵심
          </h2>
          <span className="rounded-full bg-[#fff4e8] border border-orange-200 px-3 py-1 text-xs font-extrabold text-[#c2410c]">
            천간 {guide.year2027.tenGodStem} · 지지 {guide.year2027.tenGodBranch}
          </span>
        </div>

        <p className="font-serif text-base sm:text-lg font-black text-[#4e3a8f] break-keep">
          &ldquo;{guide.year2027.keyword}&rdquo;
        </p>

        <p className="text-sm text-[#4c435e] leading-relaxed break-keep">
          {guide.year2027.summary}
        </p>

        <div className="rounded-2xl bg-[#fdf7f2] border border-[#e9dff2] p-4 text-xs sm:text-sm text-[#261e3c] break-keep">
          <strong className="text-[#c2410c]">🥕 달토의 2027 현실 처방전:</strong>{" "}
          {guide.year2027.actionTip}
        </div>
      </section>

      {/* 핵심 기질 / 강점 / 주의 포인트 */}
      <section className="grid gap-4 md:grid-cols-3">
        <div className="glass-card rounded-3xl p-5 space-y-2.5">
          <h2 className="font-serif text-base font-black text-[#261e3c]">
            ✨ {guide.nameKo} 핵심 기질
          </h2>
          <ul className="space-y-2 text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            {guide.traits.map((t, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-[#6d42c7] font-black shrink-0">•</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass-card rounded-3xl p-5 space-y-2.5 border-emerald-200/70">
          <h2 className="font-serif text-base font-black text-[#047857]">
            🌿 빛나는 강점 3가지
          </h2>
          <ul className="space-y-2 text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            {guide.strengths.map((s, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-[#047857] font-black shrink-0">✓</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="glass-card rounded-3xl p-5 space-y-2.5 border-rose-200/70">
          <h2 className="font-serif text-base font-black text-[#be123c]">
            🕯️ 에너지 관리 포인트
          </h2>
          <ul className="space-y-2 text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            {guide.cautions.map((c, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-[#be123c] font-black shrink-0">!</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 연애 스타일 & 일·재물 스타일 */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-2">
          <h2 className="font-serif text-lg font-black text-[#261e3c] flex items-center gap-2">
            <HeartHandshake className="h-5 w-5 text-[#b54872]" />
            연애 · 인간관계 스타일
          </h2>
          <p className="text-sm text-[#4c435e] leading-relaxed break-keep">
            {guide.loveStyle}
          </p>
        </div>

        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-2">
          <h2 className="font-serif text-lg font-black text-[#261e3c] flex items-center gap-2">
            <Compass className="h-5 w-5 text-[#4e3a8f]" />
            일 · 재물운 흐름
          </h2>
          <p className="text-sm text-[#4c435e] leading-relaxed break-keep">
            {guide.workMoneyStyle}
          </p>
        </div>
      </section>

      {/* 궁합 좋은 일간 + 개운 루틴 */}
      <section className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-black text-[#261e3c]">
              💞 {guide.nameKo}과 시너지가 좋은 일간
            </h2>
            <Link
              href="/compatibility"
              className="text-xs font-extrabold text-[#4e3a8f] hover:underline"
            >
              오행 궁합 보기 →
            </Link>
          </div>
          <div className="space-y-2.5">
            {guide.bestMatches.map((m) => {
              const target = TEN_STEM_GUIDE_BY_SLUG[m.slug];
              const targetBundle = getTenStemVisualBundle(target);
              return (
                <Link
                  key={m.slug}
                  href={`/saju-types/${target.slug}`}
                  className="block rounded-2xl border border-[#e9dff2] bg-white/85 p-3.5 hover:border-[#6d42c7]/60 transition space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-sm font-black text-[#261e3c]">
                      {targetBundle.theme.emoji} {target.nameKo} ({targetBundle.theme.themeLabel})
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${targetBundle.badge.soft}`}
                    >
                      {target.elementKo}
                    </span>
                  </div>
                  <p className="text-xs text-[#4c435e] leading-relaxed break-keep">
                    {m.reason}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="glass-card rounded-3xl p-5 sm:p-6 space-y-3 bg-[#fffcf9]/90">
          <h2 className="font-serif text-lg font-black text-[#261e3c] flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#c2410c]" />
            {guide.nameKo} 개운 루틴 &amp; 행운 포인트
          </h2>
          <dl className="space-y-2.5 text-xs sm:text-sm">
            <div className="rounded-xl bg-[#fdf7f2] border border-[#e9dff2] p-3">
              <dt className="text-[11px] font-extrabold text-[#6a5f7d]">균형 보완 오행</dt>
              <dd className="mt-0.5 font-bold text-[#261e3c]">{guide.luckyGuide.balanceElementKo}</dd>
            </div>
            <div className="rounded-xl bg-[#fdf7f2] border border-[#e9dff2] p-3">
              <dt className="text-[11px] font-extrabold text-[#6a5f7d]">추천 행운 컬러</dt>
              <dd className="mt-0.5 font-bold text-[#261e3c]">{guide.luckyGuide.colors}</dd>
            </div>
            <div className="rounded-xl bg-[#fdf7f2] border border-[#e9dff2] p-3">
              <dt className="text-[11px] font-extrabold text-[#6a5f7d]">추천 개운 소품</dt>
              <dd className="mt-0.5 font-bold text-[#261e3c]">{guide.luckyGuide.items}</dd>
            </div>
            <div className="rounded-xl bg-[#fff4e8] border border-orange-200/70 p-3">
              <dt className="text-[11px] font-extrabold text-[#c2410c]">일상 개운 습관</dt>
              <dd className="mt-0.5 font-bold text-[#261e3c] break-keep">{guide.luckyGuide.habit}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* FAQ */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 space-y-3.5">
        <h2 className="font-serif text-lg font-black text-[#261e3c]">
          {guide.nameKo} 자주 묻는 질문
        </h2>
        <div className="space-y-3">
          {guide.faqs.map((faq, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-white/85 border border-[#e9dff2] p-4 space-y-1"
            >
              <h3 className="text-sm font-black text-[#261e3c]">Q. {faq.q}</h3>
              <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
                {faq.a}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 다른 10천간 빠른 이동 */}
      <section className="space-y-3">
        <h2 className="font-serif text-base font-black text-[#261e3c]">
          다른 10천간 자연물상 유형 둘러보기
        </h2>
        <div className="flex flex-wrap gap-2">
          {TEN_STEM_GUIDES.map((other) => {
            const isCurrent = other.slug === guide.slug;
            const otherBadge = getTenStemVisualBundle(other).badge;
            return (
              <Link
                key={other.slug}
                href={`/saju-types/${other.slug}`}
                className={`rounded-full px-3 py-1.5 text-xs font-extrabold transition ${
                  isCurrent
                    ? otherBadge.solid
                    : "bg-white/85 border border-[#e9dff2] text-[#4c435e] hover:border-[#6d42c7] hover:text-[#4e3a8f]"
                }`}
              >
                {other.nameKo}
              </Link>
            );
          })}
        </div>
      </section>
    </SeoPageShell>
  );
}
