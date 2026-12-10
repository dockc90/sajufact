import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HeartHandshake, Sparkles } from "lucide-react";
import { SeoPageShell } from "@/components/seo/SeoPageShell";
import { ELEMENT_BADGE_STYLES } from "@/lib/elementVisuals";
import { FIVE_ELEMENTS_COMPAT_ROWS, TEN_STEM_GUIDES } from "@/lib/seo-guides";

const PAGE_TITLE = "무료 오행 궁합 · 연인·썸·친구 사주 궁합 보는 법 | 달토사주";
const PAGE_DESC =
  "띠궁합만 보면 놓치는 진짜 사주 궁합! 목·화·토·금·수 오행 상생·상극표, 천간합(갑기·을경·병신·정임·무계합), 배우자궁(일지) 보는 법을 확인하고 달토사주에서 상대방과의 오행 궁합을 바로 확인하세요.";

export const metadata: Metadata = {
  title: "무료 오행 궁합 · 사주 궁합 보는 법",
  description: PAGE_DESC,
  keywords: [
    "오행 궁합",
    "무료 사주 궁합",
    "연애 궁합",
    "천간합 궁합",
    "배우자궁 보는 법",
    "990원 궁합",
    "달토사주 궁합",
  ],
  alternates: { canonical: "/compatibility" },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESC,
    url: "/compatibility",
    images: [{ url: "/og/dalto-og-v4.jpg", width: 1200, height: 630 }],
  },
};

const HEAVENLY_COMBINATIONS = [
  {
    pair: "갑목(甲) + 기토(己)",
    slugs: ["gapmok", "gito"] as const,
    title: "갑기합(甲己合) · 현실 안정 시너지",
    desc: "추진력 있는 큰 소나무가 비옥한 대지에 뿌리내리듯, 이상과 현실의 균형이 가장 안정적으로 맞물리는 조합입니다.",
  },
  {
    pair: "을목(乙) + 경금(庚)",
    slugs: ["eulmok", "gyeonggeum"] as const,
    title: "을경합(乙庚合) · 외유내강 결단 조합",
    desc: "유연한 감성의 을목과 단호한 결단의 경금이 만나 서로 부족한 면을 채워주는 든든한 의리 궁합입니다.",
  },
  {
    pair: "병화(丙) + 신금(辛)",
    slugs: ["byeonghwa", "singeum"] as const,
    title: "병신합(丙辛合) · 태양과 보석의 강한 끌림",
    desc: "따뜻한 태양빛을 받아 보석이 더 반짝이듯 첫눈에 시선이 끌리고 서로의 매력을 끌어올려 주는 조합입니다.",
  },
  {
    pair: "정화(丁) + 임수(壬)",
    slugs: ["jeonghwa", "imsu"] as const,
    title: "정임합(丁壬合) · 깊은 감성과 스케일",
    desc: "섬세한 몰입의 촛불과 넓은 바다의 지혜가 만나 깊은 대화와 영감을 주고받는 매력적인 조합입니다.",
  },
  {
    pair: "무토(戊) + 계수(癸)",
    slugs: ["muto", "gyesu"] as const,
    title: "무계합(戊癸合) · 큰 산과 봄비의 포용",
    desc: "묵직한 산이 예민한 봄비를 품어주고, 봄비가 산을 촉촉하게 적셔주는 따뜻한 상호보완 조합입니다.",
  },
];

export default function CompatibilityGuidePage() {
  return (
    <SeoPageShell
      currentPath="/compatibility"
      pageTitle={PAGE_TITLE}
      pageDescription={PAGE_DESC}
      pageType="Article"
      breadcrumbs={[
        { name: "홈", href: "/" },
        { name: "가이드", href: "/guide" },
        { name: "무료 오행 궁합 가이드", href: "/compatibility" },
      ]}
      ctaTitle="그 사람과 나, 오행이 서로 채워주는 관계일까?"
      ctaSubtitle="나와 상대방 생년월일을 입력하면 오행 시너지, 갈등 포인트, 연애·소통 처방전을 앞부분 무료 미리보기 후 당근 1개(990원)로 확인할 수 있어요."
      ctaLabel="너와 나의 오행 궁합 바로 보기"
      ctaHref="/?start=compat"
    >
      {/* 히어로 */}
      <section className="moonlight-atelier-bg rounded-[32px] p-6 sm:p-10 text-white shadow-[0_20px_54px_rgba(27,19,52,0.22)] space-y-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 border border-white/20 px-3 py-1 text-xs font-extrabold text-pink-200">
          <HeartHandshake className="h-3.5 w-3.5" />
          연인 · 썸 · 친구 · 동료 오행 궁합 가이드
        </span>
        <h1 className="font-serif text-2xl sm:text-4xl font-black leading-tight break-keep">
          띠궁합보다 10배 정확한
          <br />
          오행 궁합 &amp; 배우자궁 보는 법 💞
        </h1>
        <p className="max-w-3xl text-sm sm:text-base text-purple-100/90 leading-relaxed break-keep">
          &ldquo;소띠랑 양띠는 안 맞는다더라&rdquo; 같은 단편적인 띠궁합만 보고 고민하지 마세요.
          정통 명리학에서 진짜 궁합은{" "}
          <strong className="text-[#f7d78c]">① 서로 부족한 오행을 채워주는 보완력</strong>,{" "}
          <strong className="text-[#f7d78c]">② 두 사람 일간(10천간)의 합과 호흡</strong>,{" "}
          <strong className="text-[#f7d78c]">③ 태어난 날의 지지(배우자궁) 조화</strong> 세 가지를 함께 봅니다.
        </p>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <Link
            href="/?start=compat"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] border border-white/25 px-5 py-3 text-sm font-extrabold text-white shadow-lg hover:brightness-110 transition"
          >
            <span>상대방과 오행 궁합 바로 확인하기</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/?start=love"
            className="inline-flex items-center gap-2 rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-xs sm:text-sm font-bold text-white hover:bg-white/15 transition"
          >
            <Sparkles className="h-4 w-4 text-[#f7d78c]" />
            <span>내 운명의 상대 8유형 몽타주 보기</span>
          </Link>
        </div>
      </section>

      {/* 오행 상생·상극 궁합표 */}
      <section className="space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl sm:text-2xl font-black text-[#261e3c]">
            목·화·토·금·수 오행별 연애 스타일 &amp; 상생 궁합표
          </h2>
          <p className="text-xs sm:text-sm text-[#6a5f7d] break-keep">
            상생(相生)은 자연스럽게 힘이 되는 관계, 상극(相克)은 서로 다른 기질이 긴장과 자극을 주는 관계입니다.
            상극이라도 서로에게 부족한 오행이라면 오히려 오래 가는 &lsquo;찰떡 보완 궁합&rsquo;이 됩니다.
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {FIVE_ELEMENTS_COMPAT_ROWS.map((row) => {
            const badge = ELEMENT_BADGE_STYLES[row.element];
            return (
              <div
                key={row.element}
                className="glass-card rounded-3xl p-5 space-y-2.5 flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <span
                    className={`inline-block rounded-full px-3 py-0.5 text-xs font-extrabold ${badge.soft}`}
                  >
                    {row.emoji} {row.nameKo}
                  </span>
                  <p className="font-serif text-sm font-black text-[#261e3c] break-keep">
                    {row.loveKeyword}
                  </p>
                  <ul className="space-y-1 text-xs text-[#4c435e] leading-relaxed break-keep">
                    <li>• <strong>돕는 관계:</strong> {row.generates}</li>
                    <li>• <strong>힘 받는 관계:</strong> {row.generatedBy}</li>
                    <li>• <strong>조율 관계:</strong> {row.controls}</li>
                  </ul>
                </div>
                <p className="rounded-xl bg-[#fdf7f2] border border-[#e9dff2] px-3 py-2 text-[11px] text-[#4c435e] break-keep">
                  <strong className="text-[#9f2d5e]">💌 소통 팁:</strong> {row.compatTip}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 대표적인 천간합 5쌍 */}
      <section className="glass-card rounded-[32px] p-5 sm:p-7 space-y-4">
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-black text-[#261e3c]">
            사주에서 가장 유명한 5대 천간합(天干合) 궁합
          </h2>
          <p className="text-xs sm:text-sm text-[#6a5f7d] break-keep">
            두 사람의 일간이 아래 다섯 쌍 중 하나를 이룰 때, 처음 만나도 묘하게 끌리고 호흡이 잘 맞는 경우가 많습니다.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {HEAVENLY_COMBINATIONS.map((comb) => (
            <div
              key={comb.title}
              className="rounded-2xl bg-white/85 border border-[#e9dff2] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-serif text-sm font-black text-[#4e3a8f]">
                  {comb.title}
                </span>
                <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-[11px] font-bold text-[#4e3a8f]">
                  {comb.pair}
                </span>
              </div>
              <p className="text-xs text-[#4c435e] leading-relaxed break-keep">
                {comb.desc}
              </p>
              <div className="flex items-center gap-2 pt-1 text-[11px] font-bold text-[#6d42c7]">
                {comb.slugs.map((s) => {
                  const g = TEN_STEM_GUIDES.find((t) => t.slug === s);
                  if (!g) return null;
                  return (
                    <Link
                      key={s}
                      href={`/saju-types/${s}`}
                      className="hover:underline underline-offset-4"
                    >
                      {g.nameKo} 가이드 →
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </SeoPageShell>
  );
}
