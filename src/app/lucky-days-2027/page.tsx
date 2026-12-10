import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { SeoPageShell } from "@/components/seo/SeoPageShell";
import { getLuckyDays2027ByMonth } from "@/lib/seo-guides";

const PAGE_TITLE = "2027년 손없는 날 달력 · 이사·계약·결혼 길일 총정리 (1월~12월)";
const PAGE_DESC =
  "전통 음력 만세력으로 정확히 계산한 2027년 1월~12월 전체 손없는 날 달력(음력 9·10·19·20·29·30일). 주말 손없는 날, 일진(천간지지), 그리고 내 사주에 딱 맞는 이사·이직·계약 길일 택일 방법을 확인하세요.";

export const metadata: Metadata = {
  title: "2027년 손없는 날 달력 · 이사·계약·결혼 길일 총정리",
  description: PAGE_DESC,
  keywords: [
    "2027년 손없는 날",
    "2027 이사 길일",
    "2027년 결혼 길일",
    "2027 손없는날 달력",
    "계약 길일 택일",
    "달토사주 택일",
  ],
  alternates: { canonical: "/lucky-days-2027" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/lucky-days-2027",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
};

export default function LuckyDays2027Page() {
  const months = getLuckyDays2027ByMonth();
  const totalLuckyDays = months.reduce((sum, m) => sum + m.days.length, 0);
  const totalWeekendDays = months.reduce((sum, m) => sum + m.weekendCount, 0);

  return (
    <SeoPageShell
      currentPath="/lucky-days-2027"
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESC}
      pageType="Article"
      breadcrumbs={[
        { name: "홈", href: "/" },
        { name: "가이드", href: "/guide" },
        { name: "2027년 손없는 날 달력", href: "/lucky-days-2027" },
      ]}
      ctaTitle="내 사주와 충(沖)하지 않는 진짜 맞춤 길일이 궁금하다면?"
      ctaSubtitle="손없는 날이라도 내 일지와 부딪히는 날은 피하는 게 좋아요. 달토사주 계약·이직·고백·이사 길일(택일) 메뉴에서 당근 1개(990원)로 내 사주 맞춤 황금 날짜를 골라보세요."
      ctaLabel="내 사주 맞춤 길일(택일) 보기"
      ctaHref="/?start=taekil"
    >
      {/* 히어로 */}
      <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-10 text-white shadow-[0_20px_54px_rgba(27,19,52,0.22)] space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-extrabold text-[#f7d78c]">
            <CalendarDays className="h-3.5 w-3.5" />
            2027 정미년 만세력 음력 기준 정확 계산
          </span>
          <span className="rounded-full bg-emerald-500/20 border border-emerald-300/30 px-3 py-1 text-xs font-bold text-emerald-200">
            연간 총 {totalLuckyDays}일 · 주말 {totalWeekendDays}일
          </span>
        </div>

        <h1 className="font-serif text-2xl sm:text-4xl font-black leading-tight break-keep">
          2027년 손없는 날 전체 달력
          <br />
          (1월~12월 이사·결혼·계약 길일 총정리)
        </h1>

        <p className="max-w-3xl text-sm sm:text-base text-purple-100/90 leading-relaxed break-keep">
          <strong className="text-[#f7d78c]">손없는 날</strong>은 전통 민속에서 방해하는 기운(손)이
          하늘로 올라가 어느 방위로 움직여도 탈이 없다고 여기는{" "}
          <strong>음력 끝자리 9일·0일(9, 10, 19, 20, 29, 30일)</strong>을 뜻합니다.
          아래 달력은 2027년 1월부터 12월까지 양력 날짜·요일·음력 날짜·일진(천간지지)을 만세력 기준으로 정확히 정리했습니다.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            href="/?start=taekil"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border border-white/25 px-5 py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-110 transition"
          >
            <span>내 사주 맞춤 계약·이직·이사 길일 보기</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/newyear-2027"
            className="inline-flex items-center gap-2 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-xs sm:text-sm font-bold text-white hover:bg-white/15 transition"
          >
            <Sparkles className="h-4 w-4 text-[#f7d78c]" />
            <span>2027 정미년 신년운세 보기</span>
          </Link>
        </div>
      </section>

      {/* 월별 앵커 빠른 이동 */}
      <nav
        aria-label="2027년 월별 손없는 날 바로가기"
        className="flex flex-wrap gap-1.5"
      >
        {months.map((m) => (
          <a
            key={m.month}
            href={`#month-${m.month}`}
            className="rounded-full bg-white/85 border border-[#e9dff2] px-3 py-1.5 text-xs font-extrabold text-[#4c435e] hover:border-[#6d42c7] hover:text-[#4e3a8f] transition"
          >
            {m.month}월 ({m.days.length}일)
          </a>
        ))}
      </nav>

      {/* 1~12월 전체 손없는 날 그리드 */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {months.map((group) => (
          <div
            id={`month-${group.month}`}
            key={group.month}
            className="glass-card rounded-3xl p-5 space-y-3 scroll-mt-24"
          >
            <div className="flex items-center justify-between gap-2 border-b border-[#e9dff2] pb-2.5">
              <h2 className="font-serif text-lg font-black text-[#261e3c]">
                {group.monthLabel}
              </h2>
              <span className="rounded-full bg-[#fff4e8] border border-orange-200/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[#c2410c]">
                총 {group.days.length}일{group.weekendCount > 0 ? ` · 주말 ${group.weekendCount}` : ""}
              </span>
            </div>

            <ul className="space-y-2">
              {group.days.map((item) => (
                <li
                  key={item.isoDate}
                  className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs ${
                    item.isWeekend
                      ? "bg-[#fff4e8]/90 border border-orange-200/80"
                      : "bg-white/80 border border-[#e9dff2]/80"
                  }`}
                >
                  <div>
                    <span className="font-black text-[#261e3c]">
                      {item.month}월 {item.day}일 ({item.weekdayKo})
                    </span>
                    {item.isWeekend && (
                      <span className="ml-1.5 rounded-full bg-[#c2410c] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        주말
                      </span>
                    )}
                    <p className="text-[11px] text-[#6a5f7d]">
                      {item.lunarMonthLabel}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] font-bold text-[#4e3a8f] shrink-0">
                    {item.dayGanZhiKo}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* 실용 택일 팁 */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 space-y-3">
        <h2 className="font-serif text-lg sm:text-xl font-black text-[#261e3c]">
          🥕 이사 · 계약 · 결혼 날짜 잡을 때 꼭 확인할 3가지
        </h2>
        <div className="grid gap-3 sm:grid-cols-3 text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
          <div className="rounded-2xl bg-white/85 border border-[#e9dff2] p-4 space-y-1">
            <h3 className="font-black text-[#261e3c]">1. 주말 손없는 날은 2~3개월 전 예약</h3>
            <p>
              이사 업체와 예식장은 주말 손없는 날에 가장 먼저 마감되고 비용도 올라갑니다. 일정이 여유 있다면 평일 손없는 날이 가성비가 훨씬 좋습니다.
            </p>
          </div>
          <div className="rounded-2xl bg-white/85 border border-[#e9dff2] p-4 space-y-1">
            <h3 className="font-black text-[#261e3c]">2. 내 일지·띠와 충(沖) 여부 확인</h3>
            <p>
              손없는 날은 모두에게 공통인 민속 기준입니다. 중요한 부동산 계약·이직·창업이라면 내 사주 일지와 부딪히지 않는 날짜를 함께 고르는 것이 좋습니다.
            </p>
          </div>
          <div className="rounded-2xl bg-white/85 border border-[#e9dff2] p-4 space-y-1">
            <h3 className="font-black text-[#261e3c]">3. 소띠·양띠는 2027년 변동 타이밍 점검</h3>
            <p>
              2027 정미년은 축미충(소띠)·본명년(양띠) 변동 기운이 있으므로, 이사나 계약 전 2027 월별 파동과 택일을 함께 체크하면 마음이 훨씬 편해집니다.
            </p>
          </div>
        </div>
      </section>
    </SeoPageShell>
  );
}
