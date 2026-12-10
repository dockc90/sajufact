import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Crown, Sparkles } from "lucide-react";
import { SeoPageShell } from "@/components/seo/SeoPageShell";
import { withAssetVersion } from "@/lib/asset-version";
import { LUCKY_RANKS } from "@/lib/luckyRanks";

const PAGE_TITLE = "오늘의 운세 무료 · 조선 20계급 신분 도감 (1위 임금 ~ 20위 노비)";
const PAGE_DESC =
  "생년월일만 입력하면 10초 만에 확인하는 달토사주 오늘의 일진 & 조선 20계급 행운카드! 1위 임금·왕세자·영의정부터 20위 노비까지 전체 20계급 도감과 매일 자정(00:00) 무료 뽑기·밤 11시 무료 수다권 충전 방법을 확인하세요.";

export const metadata: Metadata = {
  title: "오늘의 운세 무료 · 조선 20계급 신분 도감",
  description: PAGE_DESC,
  keywords: [
    "오늘의 운세 무료",
    "오늘의 일진",
    "조선 신분 뽑기",
    "달토사주 행운카드",
    "오늘 내 조선 신분",
    "무료 운세 카드",
  ],
  alternates: { canonical: "/today-rank" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/today-rank",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
};

export default function TodayRankGuidePage() {
  return (
    <SeoPageShell
      currentPath="/today-rank"
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESC}
      pageType="CollectionPage"
      breadcrumbs={[
        { name: "홈", href: "/" },
        { name: "가이드", href: "/guide" },
        { name: "오늘 운세 · 조선 20계급 도감", href: "/today-rank" },
      ]}
      ctaTitle="오늘 출근길 내 조선 신분은 1위 임금? 아니면 20위 노비?"
      ctaSubtitle="로그인 없이 10초 만에 오늘 일진 점수와 조선 신분 행운카드 #1을 무료로 뽑아 이미지로 저장해 보세요."
      ctaLabel="오늘 내 조선 신분 무료 뽑기"
      ctaHref="/?start=today"
    >
      {/* 히어로 */}
      <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-10 text-white shadow-[0_20px_54px_rgba(27,19,52,0.22)] space-y-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-extrabold text-[#f7d78c]">
          <Crown className="h-3.5 w-3.5" />
          매일 자정(00:00) 일진 리셋 · 로그인 없이 0원
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-black leading-tight break-keep">
          오늘의 일진 무료 뽑기 &amp;
          <br />
          조선 20계급 신분 행운카드 도감 👑
        </h1>
        <p className="max-w-3xl text-sm sm:text-base text-purple-100/90 leading-relaxed break-keep">
          달토사주의 오늘의 운세는 단순히 랜덤으로 뽑는 게임이 아닙니다.{" "}
          <strong className="text-[#f7d78c]">내 사주 원국(일간·오행)</strong>과{" "}
          <strong className="text-[#f7d78c]">오늘의 실제 KST 일진(천간·지지)</strong>이 만나는 합·충·상생 흐름을
          0~100점으로 계산해, 1위 임금부터 20위 노비까지 조선 20계급 행운카드로 직관적으로 보여드립니다.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            href="/?start=today"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border border-white/25 px-5 py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-110 transition"
          >
            <span>오늘 내 조선 신분 바로 뽑기 (무료)</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/?start=catcher"
            className="inline-flex items-center gap-2 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-xs sm:text-sm font-bold text-white hover:bg-white/15 transition"
          >
            <Sparkles className="h-4 w-4 text-[#f7d78c]" />
            <span>영험한 달 뽑기 머신 체험</span>
          </Link>
        </div>
      </section>

      {/* 조선 20계급 전체 도감 */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-black text-[#261e3c]">
            조선 20계급 신분 전체 도감 (1위 ~ 20위)
          </h2>
          <p className="text-xs sm:text-sm text-[#6a5f7d] break-keep">
            각 계급마다 기본 대표 카드(#1 무료) 외에도 스페셜(#2~#8)과 초승달 그네·은하수 오로라·진주 위시코어·만월 마스터피스 히든(#9~#12)까지 총 240종의 일러스트가 준비되어 있습니다.
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {LUCKY_RANKS.map((item) => (
            <div
              key={item.id}
              className="glass-card rounded-3xl p-4 flex flex-col justify-between gap-3 hover:border-[#6d42c7]/50 transition"
            >
              <div className="space-y-2.5">
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#fdf7f2]">
                  <Image
                    src={withAssetVersion(item.image)}
                    alt={`달토사주 조선 신분 ${item.rank}위 ${item.titleKo} (${item.subtitleKo}) 행운카드`}
                    fill
                    sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 240px"
                    className="object-cover"
                  />
                  <span
                    className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-black shadow-sm ${item.pillBg}`}
                  >
                    {item.rank}위 · {item.minScore}~{item.maxScore}점
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="font-serif text-base font-black text-[#261e3c]">
                    <span className="mr-1" aria-hidden="true">
                      {item.emoji}
                    </span>
                    {item.titleKo}{" "}
                    <span className="font-sans text-xs font-semibold text-[#6a5f7d]">
                      · {item.subtitleKo}
                    </span>
                  </h3>
                  <p className="text-xs font-bold text-[#4e3a8f] break-keep">
                    {item.moodHeadline}
                  </p>
                  <p className="text-xs text-[#4c435e] leading-relaxed break-keep">
                    {item.moodDesc}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 일진 자정 리셋 & 밤 11시 무료 수다권 안내 */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <h2 className="font-serif text-lg font-black text-[#261e3c]">
            🌙 오늘 운세와 무료 수다권은 언제 리셋되나요?
          </h2>
          <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            오늘의 일진과 조선 신분 뽑기는 <strong>매일 자정(00:00 KST)</strong>에 새 날짜 기준으로 자동 갱신됩니다.
            또한 <strong>1:1 AI 사주 상담 무료 수다권 3회</strong>는 하루의 시작인 자시(子時)에 맞춰{" "}
            <strong>매일 밤 11시(23:00 KST)</strong>마다 자동 충전됩니다.
          </p>
        </div>
        <div className="space-y-1.5">
          <h2 className="font-serif text-lg font-black text-[#261e3c]">
            🥕 낮은 계급(18~20위)이 나오면 안 좋은 날인가요?
          </h2>
          <p className="text-xs sm:text-sm text-[#4c435e] leading-relaxed break-keep">
            절대 그렇지 않습니다! 노비·백정·광대 계급은 &ldquo;오늘은 억지로 밀어붙이기보다 에너지를 아끼고 큰 결정을 하루 미루는 방어 데이&rdquo;라는 귀여운 예방 주사입니다. 카드를 친구와 공유하며 오늘의 컨디션을 가볍게 챙겨 보세요.
          </p>
        </div>
      </section>
    </SeoPageShell>
  );
}
