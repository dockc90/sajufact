import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Calendar, Flame, Sparkles, TrendingUp } from "lucide-react";
import { SeoPageShell } from "@/components/seo/SeoPageShell";
import { ELEMENT_BADGE_STYLES } from "@/lib/elementVisuals";
import { TEN_STEM_GUIDES, ZODIAC_2027_GUIDES } from "@/lib/seo-guides";

const PAGE_TITLE = "2027년 정미년 무료 신년운세 가이드 — 대박띠·날삼재·12띠별·10천간 운세 총정리";
const PAGE_DESC =
  "2027년 정미년(丁未年 · 붉은 양의 해) 신년운세 핵심 가이드. 2027년 날삼재(토끼·돼지·양띠), 오미 육합 말띠, 축미충 소띠 흐름과 10천간 일간별 2027년 십성 운세를 한눈에 확인하고 달토사주 12개월 파동 리포트로 무료 체험하세요.";

export const metadata: Metadata = {
  title: "2027년 정미년 무료 신년운세 · 대박띠 · 날삼재 총정리",
  description: PAGE_DESC,
  keywords: [
    "2027 신년운세",
    "2027년 정미년 운세",
    "2027년 삼재띠",
    "2027년 날삼재",
    "2027년 대박띠",
    "2027 띠별 운세",
    "정미년 붉은 양의 해",
    "990원 신년운세",
  ],
  alternates: { canonical: "/newyear-2027" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/newyear-2027",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
};

export default function NewYear2027Page() {
  return (
    <SeoPageShell
      currentPath="/newyear-2027"
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESC}
      pageType="Article"
      breadcrumbs={[
        { name: "홈", href: "/" },
        { name: "가이드", href: "/guide" },
        { name: "2027 정미년 신년운세", href: "/newyear-2027" },
      ]}
      ctaTitle="내 사주로 보는 2027 정미년 12개월 운세 파동 & 캘린더(.ics)"
      ctaSubtitle="앞부분 30% 무료 미리보기부터 12개월 월별 파동 곡선, 주의할 달, 애플·구글 캘린더 원터치 등록까지 당근 1개(990원)로 한 번에 확인하세요."
      ctaLabel="2027 신년운세 무료 미리보기"
      ctaHref="/?start=newyear2027"
    >
      {/* 히어로 */}
      <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-10 text-white shadow-[0_20px_54px_rgba(27,19,52,0.22)] space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-extrabold text-[#f7d78c]">
            <Flame className="h-3.5 w-3.5" />
            2027 丁未年 · 붉은 양의 해
          </span>
          <span className="rounded-full bg-rose-500/20 border border-rose-300/30 px-3 py-1 text-xs font-bold text-pink-200">
            입춘(2027.02.04) 기준 세운 전환
          </span>
        </div>

        <h1 className="font-serif text-2xl sm:text-4xl font-black leading-tight break-keep">
          2027년 정미년(丁未年) 신년운세:
          <br />
          12띠별 핵심 흐름과 10천간 운세 총정리
        </h1>

        <p className="max-w-3xl text-sm sm:text-base text-purple-100/90 leading-relaxed break-keep">
          2027년은 천간의 <strong className="text-[#f7d78c]">정화(丁火 · 은은하고 집중된 불꽃)</strong>와 지지의{" "}
          <strong className="text-[#f7d78c]">미토(未土 · 여름의 열기를 품은 건조한 대지)</strong>가 만나는{" "}
          <strong>붉은 양의 해</strong>입니다. 2026 병오년의 거센 확장 열기를 지나, 2027년은{" "}
          <strong>내 실력을 정교하게 다듬고 현실적인 결실·계약·자산으로 굳히는 해</strong>로 읽습니다.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            href="/?start=newyear2027"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border border-white/25 px-5 py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-110 transition"
          >
            <span>내 생년월일로 2027 운세 바로 보기</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/lucky-days-2027"
            className="inline-flex items-center gap-2 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-xs sm:text-sm font-bold text-white hover:bg-white/15 transition"
          >
            <Calendar className="h-4 w-4 text-[#f7d78c]" />
            <span>2027년 손없는 날 달력 보기</span>
          </Link>
        </div>
      </section>

      {/* 핵심 요약 3카드 (오미합 / 날삼재 / 축미충) */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="glass-card rounded-3xl p-5 space-y-2 border-emerald-200/70">
          <span className="inline-block rounded-full bg-[#ecfdf5] px-2.5 py-0.5 text-[11px] font-extrabold text-[#047857]">
            귀인 · 합(合) 주목 띠
          </span>
          <h2 className="font-serif text-lg font-black text-[#261e3c]">
            말띠(午) · 토끼띠(卯) · 돼지띠(亥)
          </h2>
          <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            말띠는 2027년 미토(未)와 <strong>오미 육합</strong>을 이루어 협업·귀인 운이 돋보입니다.
            토끼띠·돼지띠는 <strong>해묘미 삼합</strong>이 작동해 묵은 짐을 덜고 반등을 노리기 좋습니다.
          </p>
        </div>

        <div className="glass-card rounded-3xl p-5 space-y-2 border-orange-200/80 bg-[#fff4e8]/75">
          <span className="inline-block rounded-full bg-[#fff4e8] border border-orange-200 px-2.5 py-0.5 text-[11px] font-extrabold text-[#c2410c]">
            2027년 날삼재 (마무리)
          </span>
          <h2 className="font-serif text-lg font-black text-[#261e3c]">
            돼지띠 · 토끼띠 · 양띠
          </h2>
          <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            2025 들삼재, 2026 눌삼재를 지나 <strong>2027년은 삼재가 나가는 날삼재</strong>입니다.
            막연히 두려워하기보다 지난 2년의 부담을 정리하고 하반기 새 출발을 준비하는 전환점으로 삼으세요.
          </p>
        </div>

        <div className="glass-card rounded-3xl p-5 space-y-2 border-rose-200/70">
          <span className="inline-block rounded-full bg-[#fff1f2] px-2.5 py-0.5 text-[11px] font-extrabold text-[#be123c]">
            변동 · 점검 포인트 띠
          </span>
          <h2 className="font-serif text-lg font-black text-[#261e3c]">
            소띠(축미충) · 쥐띠 · 개띠
          </h2>
          <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            소띠는 <strong>축미충(丑未沖)</strong>으로 이사·이직·환경 변화수가 강합니다.
            쥐띠(자미 원진)와 개띠(술미 형)는 계약 문서·가까운 관계의 말실수만 꼼꼼히 챙기면 안정적으로 넘길 수 있습니다.
          </p>
        </div>
      </section>

      {/* 12띠별 2027 정미년 운세 총정리 */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-black text-[#261e3c]">
            2027년 정미년 12띠별 핵심 흐름
          </h2>
          <p className="text-xs sm:text-sm text-[#6a5f7d] break-keep">
            띠(태어난 해의 지지)는 전체 사주 8글자 중 1글자 기준의 큰 흐름입니다. 아래에서 내 띠를 먼저 확인하고,
            더 정확한 월별 흐름은 태어난 날(일간)과 사주 원국 전체로 확인해 보세요.
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {ZODIAC_2027_GUIDES.map((z) => {
            const pillClass =
              z.tone === "positive"
                ? "bg-[#ecfdf5] text-[#047857] border-emerald-200"
                : z.tone === "change"
                  ? "bg-[#fff1f2] text-[#be123c] border-rose-200"
                  : "bg-violet-50 text-[#4e3a8f] border-violet-200";
            return (
              <div
                key={z.id}
                className="glass-card rounded-2xl p-4 sm:p-5 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-base font-black text-[#261e3c]">
                      <span className="mr-1.5" aria-hidden="true">
                        {z.emoji}
                      </span>
                      {z.animalKo} ({z.branchHanja})
                    </h3>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${pillClass}`}
                    >
                      {z.relationTag}
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-[#4e3a8f] break-keep">
                    {z.headline}
                  </p>
                  <p className="text-xs text-[#4c435e] leading-relaxed break-keep">
                    {z.summary}
                  </p>
                </div>
                <p className="rounded-xl bg-[#fdf7f2] border border-[#e9dff2] px-3 py-2 text-[11px] text-[#4c435e] break-keep">
                  <strong className="text-[#c2410c]">🥕 달토 팁:</strong> {z.tip}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 10천간 일간별 2027 정미년 십성 표 (내부 링크로 10개 스포크 페이지 연결) */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-black text-[#261e3c] flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#6d42c7]" />
              띠보다 훨씬 정확한 ‘내 일간(10천간)’별 2027 정미년 운세
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#6a5f7d] break-keep">
              명리학에서 신년운세의 핵심은 띠가 아니라 <strong>태어난 날의 천간(일간)</strong>과 2027년{" "}
              <strong>정화(丁)·미토(未)</strong>의 십성 관계입니다. 내 일간을 눌러 상세 가이드를 확인하세요.
            </p>
          </div>
          <Link
            href="/saju-types"
            className="text-xs font-extrabold text-[#4e3a8f] hover:underline underline-offset-4"
          >
            내 일간 찾는 법 →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#e9dff2] text-[11px] sm:text-xs text-[#6a5f7d]">
                <th className="py-2.5 pr-3 font-bold">일간 (자연물상)</th>
                <th className="py-2.5 px-3 font-bold">2027 십성 (丁 / 未)</th>
                <th className="py-2.5 px-3 font-bold">2027 핵심 키워드</th>
                <th className="py-2.5 pl-3 text-right font-bold">상세</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e9dff2]/70">
              {TEN_STEM_GUIDES.map((stem) => {
                const badge = ELEMENT_BADGE_STYLES[stem.element];
                return (
                  <tr key={stem.slug} className="hover:bg-violet-50/40 transition">
                    <td className="py-3 pr-3 whitespace-nowrap">
                      <Link
                        href={`/saju-types/${stem.slug}`}
                        className="inline-flex items-center gap-2 font-serif font-black text-[#261e3c] hover:text-[#4e3a8f]"
                      >
                        <span
                          className={`rounded-full px-2 py-0.5 font-sans text-[10px] font-extrabold ${badge.soft}`}
                        >
                          {stem.elementKo}
                        </span>
                        <span>{stem.nameKo}</span>
                      </Link>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-bold text-[#4e3a8f]">
                      {stem.year2027.tenGodStem} · {stem.year2027.tenGodBranch}
                    </td>
                    <td className="py-3 px-3 text-[#4c435e] break-keep">
                      {stem.year2027.keyword}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <Link
                        href={`/saju-types/${stem.slug}`}
                        className="text-xs font-extrabold text-[#6d42c7] hover:underline"
                      >
                        보기 →
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 달토사주 2027 리포트 특장점 + FAQ */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 space-y-4">
        <h2 className="font-serif text-lg sm:text-xl font-black text-[#261e3c] flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-[#c2410c]" />
          2027 정미년 운세 자주 묻는 질문
        </h2>
        <div className="space-y-3">
          <div className="rounded-2xl bg-white/80 border border-[#e9dff2] p-4 space-y-1">
            <h3 className="text-sm font-black text-[#261e3c]">
              Q. 2027년 정미년 운세는 양력 1월 1일부터 시작하나요, 입춘부터인가요?
            </h3>
            <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
              전통 명리학에서는 24절기의 첫 절기인 <strong>입춘(2027년 2월 4일)</strong>을 기점으로 정미년 세운이 본격적으로 바뀐다고 봅니다. 다만 기운은 12월~1월부터 서서히 교차하므로 연말부터 미리 계획을 세우는 것이 좋습니다.
            </p>
          </div>
          <div className="rounded-2xl bg-white/80 border border-[#e9dff2] p-4 space-y-1">
            <h3 className="text-sm font-black text-[#261e3c]">
              Q. 달토사주 2027 신년운세는 무료로 먼저 볼 수 있나요?
            </h3>
            <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
              네! 로그인 없이 생년월일만 입력하면 <strong>앞부분 30% 요약과 내 10천간 무료 카드</strong>를 0원으로 바로 확인할 수 있습니다. 전체 12개월 파동 그래프, 월별 주의 포인트, 애플·구글 캘린더(.ics) 원터치 등록은 당근 1개(990원)로 열람할 수 있습니다.
            </p>
          </div>
        </div>
      </section>
    </SeoPageShell>
  );
}
