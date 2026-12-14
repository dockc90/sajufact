"use client";

import { useMemo, useState } from "react";
import {
  Globe,
  Megaphone,
  Search,
  Sparkles,
  Trophy,
} from "lucide-react";

export interface UtmSourceRow {
  source: string;
  visits?: number;
  uniqueVisitors?: number;
  wallets: number;
  reports: number;
  intents: number;
  paidOrders: number;
  revenue: number;
  conversionPct: number;
}

export interface UtmCampaignRow {
  campaign: string;
  label: string;
  visits?: number;
  uniqueVisitors?: number;
  wallets: number;
  reports: number;
  intents: number;
  paidOrders: number;
  revenue: number;
  conversionPct: number;
}

export interface UtmContentRow {
  content: string;
  source: string;
  campaign: string;
  campaignLabel: string;
  visits?: number;
  uniqueVisitors?: number;
  wallets: number;
  reports: number;
  intents: number;
  paidOrders: number;
  revenue: number;
  lastSeenAt: string;
  isWinningHook: boolean;
}

import type { ConversionFunnelSummary } from "@/lib/funnel-analytics";

export interface LandingPathRow {
  pathname: string;
  pageviews: number;
  uniqueVisitors: number;
}

export interface UtmAnalyticsData {
  schemaReady: boolean;
  visitsSchemaReady?: boolean;
  funnel?: ConversionFunnelSummary;
  summary: {
    totalPageviews?: number;
    uniqueVisitors?: number;
    todayPageviews?: number;
    todayUniqueVisitors?: number;
    trackedWallets: number;
    trackedReports: number;
    chargeIntents: number;
    paidOrders: number;
    paidRevenue: number;
    avgOrderValue: number;
    intentToPaidRatePct: number;
    utmShareOfRevenuePct: number;
  };
  bySource: UtmSourceRow[];
  byCampaign: UtmCampaignRow[];
  byContent: UtmContentRow[];
  topLandingPaths?: LandingPathRow[];
  deviceBreakdown?: Record<string, number>;
}

interface AdminUtmTabProps {
  data?: UtmAnalyticsData;
}

export function AdminUtmTab({ data }: AdminUtmTabProps) {
  const [contentQuery, setContentQuery] = useState("");

  const filteredContents = useMemo(() => {
    const rows = data?.byContent ?? [];
    const q = contentQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.content.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q) ||
        r.campaign.toLowerCase().includes(q) ||
        r.campaignLabel.toLowerCase().includes(q)
    );
  }, [data, contentQuery]);

  const summary = data?.summary ?? {
    totalPageviews: 0,
    uniqueVisitors: 0,
    todayPageviews: 0,
    todayUniqueVisitors: 0,
    trackedWallets: 0,
    trackedReports: 0,
    chargeIntents: 0,
    paidOrders: 0,
    paidRevenue: 0,
    avgOrderValue: 0,
    intentToPaidRatePct: 0,
    utmShareOfRevenuePct: 0,
  };
  const topLandingPaths = data?.topLandingPaths ?? [];

  return (
    <div className="space-y-5">
      {/* 비로그인 방문 추적 마이그레이션 안내 */}
      {data && data.visitsSchemaReady === false && (
        <div className="rounded-2xl border border-violet-300/80 bg-[#f8f1fb] px-4 py-3 text-xs text-[#261e3c]">
          <strong className="font-black text-[#4e3a8f]">
            👀 실시간 방문자(UV/PV) 추적 활성화 안내:
          </strong>{" "}
          Supabase SQL Editor에서{" "}
          <code className="rounded bg-violet-100 px-1.5 py-0.5 font-mono text-[11px] text-[#4e3a8f]">
            supabase/migrations/20261210120000_site_visits_analytics.sql
          </code>{" "}
          을 1회 실행하면 스레드·인스타·네이버·구글에서 들어온{" "}
          <strong>비로그인 단순 방문자 수와 인기 SEO 랜딩 페이지</strong>가 이
          대시보드에 실시간으로 집계됩니다.
        </div>
      )}

      {/* 마이그레이션 안내 배너 (전용 컬럼 미적용 시에도 raw_payload.utm으로 자동 동작함을 안내) */}
      {data && !data.schemaReady && (
        <div className="rounded-2xl border border-amber-300/80 bg-[#fff8ec] px-4 py-3 text-xs text-amber-900">
          <strong className="font-black">ℹ️ UTM DB 마이그레이션 안내:</strong> 현재는{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
            carrot_charge_intents.raw_payload.utm
          </code>{" "}
          기반으로 당근 결제 매출 UTM을 자동 추적 중입니다. Supabase SQL Editor에서{" "}
          <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
            supabase/migrations/20261207160000_utm_attribution.sql
          </code>{" "}
          을 실행하면 신규 지갑(가입)·리포트 해금·인덱스 집계까지 100% 활성화됩니다.
        </div>
      )}

      {/* 상단 5 KPI (방문 UV/PV 포함 풀 퍼널) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="glass-card rounded-3xl border-violet-200/80 p-4">
          <p className="text-[11px] font-bold text-[#4e3a8f]">
            기간 순방문자 (UV)
          </p>
          <p className="mt-1 font-serif text-xl font-black text-[#261e3c] sm:text-2xl">
            {(summary.uniqueVisitors ?? 0).toLocaleString()}명
          </p>
          <p className="mt-1 text-[11px] text-[#6a5f7d]">
            조회 {(summary.totalPageviews ?? 0).toLocaleString()} PV · 오늘{" "}
            {(summary.todayUniqueVisitors ?? 0).toLocaleString()}명
          </p>
        </div>

        <div className="moonlight-atelier-bg rounded-3xl p-4 text-white shadow-md">
          <p className="text-[11px] font-bold text-amber-200">
            SNS 오가닉 추적 매출
          </p>
          <p className="mt-1 font-serif text-xl font-black sm:text-2xl">
            {summary.paidRevenue.toLocaleString()}원
          </p>
          <p className="mt-1 text-[11px] text-purple-100/85">
            전체 매출 비중 {summary.utmShareOfRevenuePct}%
          </p>
        </div>

        <div className="glass-card rounded-3xl p-4">
          <p className="text-[11px] font-bold text-[#6a5f7d]">
            UTM 유료 결제 완료
          </p>
          <p className="mt-1 font-serif text-xl font-black text-[#261e3c] sm:text-2xl">
            {summary.paidOrders.toLocaleString()}건
          </p>
          <p className="mt-1 text-[11px] text-emerald-700 font-semibold">
            충전시도 {summary.chargeIntents}건 · 전환 {summary.intentToPaidRatePct}%
          </p>
        </div>

        <div className="glass-card rounded-3xl p-4">
          <p className="text-[11px] font-bold text-[#6a5f7d]">
            UTM 유입 신규 지갑
          </p>
          <p className="mt-1 font-serif text-xl font-black text-[#261e3c] sm:text-2xl">
            {summary.trackedWallets.toLocaleString()}명
          </p>
          <p className="mt-1 text-[11px] text-[#6a5f7d]">
            7일 쿠키 · 휴대폰 인증 기준
          </p>
        </div>

        <div className="glass-card rounded-3xl p-4">
          <p className="text-[11px] font-bold text-[#6a5f7d]">
            UTM 리포트 해금 · 객단가
          </p>
          <p className="mt-1 font-serif text-xl font-black text-[#261e3c] sm:text-2xl">
            {summary.trackedReports.toLocaleString()}건
          </p>
          <p className="mt-1 text-[11px] text-[#c2410c] font-semibold">
            평균 결제 {summary.avgOrderValue.toLocaleString()}원
          </p>
        </div>
      </div>

      {/* 6단계 전환 퍼널 진단 카드 (유입 → 30% 미리보기 → 충전소 오픈 → 약관 동의 → 결제창 이동 → 결제 완료) */}
      {data?.funnel && (
        <div className="glass-card rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#6d42c7]" />
                첫 결제 전환 퍼널 진단 (전체 유입 기준)
              </h2>
              <p className="mt-0.5 text-[11px] text-[#6a5f7d]">
                어느 단계에서 방문자가 멈추는지 실시간 추적합니다 · 단축 프로필 링크: /th · /ig · /yt · /990
              </p>
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                step: "1. 순방문자",
                main: `${data.funnel.visitors.toLocaleString()}명`,
                sub: `조회 ${(summary.totalPageviews ?? 0).toLocaleString()} PV`,
              },
              {
                step: "2. 30% 미리보기",
                main: `${data.funnel.previewVisitors.toLocaleString()}명`,
                sub: `방문 대비 ${data.funnel.previewRatePct}% (${data.funnel.previewEvents}회)`,
              },
              {
                step: "3. 충전소 오픈",
                main: `${data.funnel.chargeModalVisitors.toLocaleString()}명`,
                sub: `도달 ${data.funnel.modalOpenRatePct}% (${data.funnel.chargeModalEvents}회)`,
              },
              {
                step: "4. 약관 전체동의",
                main: `${data.funnel.consentVisitors.toLocaleString()}명`,
                sub: `모달 대비 ${data.funnel.consentRatePct}%`,
              },
              {
                step: "5. 결제창 진입",
                main: `${data.funnel.chargeIntents.toLocaleString()}건`,
                sub: `동의 대비 ${data.funnel.intentRatePct}%`,
              },
              {
                step: "6. 결제 완료",
                main: `${data.funnel.paidOrders.toLocaleString()}건`,
                sub: `결제창 대비 ${data.funnel.paidRatePct}%`,
                highlight: true,
              },
            ].map((item) => (
              <div
                key={item.step}
                className={`rounded-2xl p-3 border ${
                  item.highlight
                    ? "border-[#6d42c7]/40 bg-gradient-to-b from-[#fff4e8] to-[#f8f1fb]"
                    : "border-[#e9dff2] bg-[#fffcf9]"
                }`}
              >
                <p className="text-[11px] font-extrabold text-[#4c435e]">
                  {item.step}
                </p>
                <p className="mt-1 font-serif text-base font-black text-[#261e3c] tabular-nums">
                  {item.main}
                </p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-[#6a5f7d] tabular-nums">
                  {item.sub}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 채널별 & 7대 필라별 2단 비교 */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* 채널별 (utm_source) */}
        <div className="glass-card rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                <Megaphone className="h-4 w-4 text-[#6d42c7]" />
                채널별 성과 (utm_source)
              </h2>
              <p className="mt-0.5 text-[11px] text-[#6a5f7d]">
                7일 보존 Last-Touch 기준 · 프로필 링크 자동 감지 포함 · 광고 무료계정 제외
              </p>
            </div>
          </div>

          {!data || data.bySource.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              아직 조회 기간 내 UTM 유입 데이터가 없습니다.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-violet-100 text-[11px] text-[#6a5f7d]">
                    <th className="py-2 pr-2 font-bold">채널</th>
                    <th className="py-2 px-2 text-right font-bold">방문(UV)</th>
                    <th className="py-2 px-2 text-right font-bold">지갑</th>
                    <th className="py-2 px-2 text-right font-bold">시도</th>
                    <th className="py-2 px-2 text-right font-bold">결제</th>
                    <th className="py-2 pl-2 text-right font-bold">매출</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-50">
                  {data.bySource.map((row) => (
                    <tr key={row.source} className="hover:bg-violet-50/40">
                      <td className="py-2.5 pr-2 font-extrabold text-[#261e3c]">
                        <span className="rounded-full bg-violet-100/80 px-2.5 py-0.5 text-[11px] text-[#4e3a8f]">
                          {row.source}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#4e3a8f]">
                        {(row.visits ?? 0).toLocaleString()}
                        {typeof row.uniqueVisitors === "number" && row.uniqueVisitors > 0 && (
                          <span className="text-[10px] text-[#6a5f7d]"> ({row.uniqueVisitors})</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#4c435e]">
                        {row.wallets}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#4c435e]">
                        {row.intents}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-emerald-700">
                        {row.paidOrders} ({row.conversionPct}%)
                      </td>
                      <td className="py-2.5 pl-2 text-right font-black text-[#261e3c]">
                        {row.revenue.toLocaleString()}원
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 7대 필라별 (utm_campaign) */}
        <div className="glass-card rounded-3xl p-5">
          <div>
            <h2 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#b54872]" />
              요일 필라별 성과 (utm_campaign)
            </h2>
            <p className="mt-0.5 text-[11px] text-[#6a5f7d]">
              어떤 콘텐츠 필라가 실제 당근 결제를 가장 잘 끌어오는지 비교합니다.
            </p>
          </div>

          {!data || data.byCampaign.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              아직 조회 기간 내 필라별 UTM 데이터가 없습니다.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-violet-100 text-[11px] text-[#6a5f7d]">
                    <th className="py-2 pr-2 font-bold">필라</th>
                    <th className="py-2 px-2 text-right font-bold">방문</th>
                    <th className="py-2 px-2 text-right font-bold">시도</th>
                    <th className="py-2 px-2 text-right font-bold">결제</th>
                    <th className="py-2 pl-2 text-right font-bold">매출</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-50">
                  {data.byCampaign.map((row) => (
                    <tr key={row.campaign} className="hover:bg-violet-50/40">
                      <td className="py-2.5 pr-2">
                        <p className="font-bold text-[#261e3c]">{row.label}</p>
                        <p className="font-mono text-[10px] text-[#6a5f7d]">
                          {row.campaign}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-[#4e3a8f]">
                        {(row.visits ?? 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#4c435e]">
                        {row.intents}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-emerald-700">
                        {row.paidOrders} ({row.conversionPct}%)
                      </td>
                      <td className="py-2.5 pl-2 text-right font-black text-[#261e3c]">
                        {row.revenue.toLocaleString()}원
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* 개별 게시물 성과 (utm_content = yyyyMMdd_postId) + Winning Hook */}
      <div className="glass-card rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
              <Trophy className="h-4 w-4 text-amber-600" />
              게시물별 실제 주문 · 매출 (utm_content)
            </h2>
            <p className="mt-0.5 text-[11px] text-[#6a5f7d]">
              상위 전환 게시물에 자동으로 <strong className="text-[#c2410c]">Winning Hook</strong> 배지가 부여됩니다.
            </p>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={contentQuery}
              onChange={(e) => setContentQuery(e.target.value)}
              placeholder="게시물 ID·채널·필라 검색"
              className="rounded-full border border-violet-200/80 bg-white/90 py-1.5 pl-8 pr-3 text-xs text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
            />
          </div>
        </div>

        {filteredContents.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">
            아직 개별 게시물(utm_content) 기준 추적된 전환이 없습니다. Project Postflow에서 UTM 링크를 발행하면 게시물별 실제 매출이 자동 집계됩니다.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-violet-100 text-[11px] text-[#6a5f7d]">
                  <th className="py-2 pr-2 font-bold">게시물 키 (utm_content)</th>
                  <th className="py-2 px-2 font-bold">채널 · 필라</th>
                  <th className="py-2 px-2 text-right font-bold">방문</th>
                  <th className="py-2 px-2 text-right font-bold">지갑</th>
                  <th className="py-2 px-2 text-right font-bold">리포트</th>
                  <th className="py-2 px-2 text-right font-bold">시도→결제</th>
                  <th className="py-2 pl-2 text-right font-bold">실제 매출</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-50">
                {filteredContents.map((row) => (
                  <tr key={row.content} className="hover:bg-violet-50/40">
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-xs font-bold text-[#261e3c]">
                          {row.content}
                        </span>
                        {row.isWinningHook && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#fff4e8] border border-orange-200 px-2 py-0.5 text-[10px] font-black text-[#c2410c]">
                            🏆 Winning Hook
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-2">
                      <span className="rounded-full bg-violet-100/80 px-2 py-0.5 text-[10px] font-bold text-[#4e3a8f]">
                        {row.source}
                      </span>{" "}
                      <span className="text-[11px] text-[#4c435e]">
                        {row.campaign}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-[#4e3a8f]">
                      {(row.visits ?? 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#4c435e]">
                      {row.wallets}
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#4c435e]">
                      {row.reports}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-emerald-700">
                      {row.intents} → {row.paidOrders}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-black text-[#261e3c]">
                      {row.revenue.toLocaleString()}원
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 인기 SEO · 랜딩 페이지별 유입 */}
      <div className="glass-card rounded-3xl p-5">
        <div>
          <h2 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
            <Globe className="h-4 w-4 text-[#4e3a8f]" />
            인기 랜딩 · SEO 페이지별 유입
          </h2>
          <p className="mt-0.5 text-[11px] text-[#6a5f7d]">
            홈(/) 및 2027 정미년·10천간·조선 신분·손없는 날 등 검색 전용 페이지의 조회수(PV)와 순방문자(UV)를 집계합니다.
          </p>
        </div>

        {topLandingPaths.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            아직 집계된 페이지별 방문 기록이 없습니다.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-violet-100 text-[11px] text-[#6a5f7d]">
                  <th className="py-2 pr-2 font-bold">경로 (pathname)</th>
                  <th className="py-2 px-2 text-right font-bold">조회수 (PV)</th>
                  <th className="py-2 pl-2 text-right font-bold">순방문자 (UV)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-violet-50">
                {topLandingPaths.map((row) => (
                  <tr key={row.pathname} className="hover:bg-violet-50/40">
                    <td className="py-2 pr-2 font-mono text-xs font-bold text-[#261e3c]">
                      {row.pathname}
                    </td>
                    <td className="py-2 px-2 text-right font-semibold text-[#4e3a8f]">
                      {row.pageviews.toLocaleString()}
                    </td>
                    <td className="py-2 pl-2 text-right text-[#4c435e]">
                      {row.uniqueVisitors.toLocaleString()}명
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
