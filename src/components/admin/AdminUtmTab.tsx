"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Megaphone,
  Search,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  DALTO_PILLAR_META,
  buildStandardUtmUrl,
} from "@/lib/utm";

export interface UtmSourceRow {
  source: string;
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
  wallets: number;
  reports: number;
  intents: number;
  paidOrders: number;
  revenue: number;
  lastSeenAt: string;
  isWinningHook: boolean;
}

export interface UtmAnalyticsData {
  schemaReady: boolean;
  summary: {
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
}

interface AdminUtmTabProps {
  data?: UtmAnalyticsData;
  onToast: (msg: string) => void;
}

const SOURCE_OPTIONS = [
  { id: "threads", label: "Threads (스레드)" },
  { id: "instagram", label: "Instagram (인스타)" },
  { id: "youtube", label: "YouTube Shorts" },
  { id: "tiktok", label: "TikTok" },
  { id: "x", label: "X (트위터)" },
  { id: "naver", label: "Naver (블로그/카페)" },
  { id: "kakao", label: "Kakao (단톡방/채널)" },
];

const START_OPTIONS = [
  { id: "today", label: "/?start=today (오늘 조선 신분 · 행운카드 #1)" },
  { id: "catcher", label: "/?start=catcher (영험한 달 행운뽑기 직행)" },
  { id: "newyear2027", label: "/?start=newyear2027 (2027 정미년 신년운세)" },
  { id: "lifetime", label: "/?start=lifetime (990원 사주 · 자연물상 카드 #1)" },
  { id: "compat", label: "/?start=compat (너와 나의 오행 궁합)" },
  { id: "love", label: "/?start=love (연애·도화살 & 몽타주 카드)" },
  { id: "chat", label: "/?start=chat (달토 1:1 상담실 · 무료 수다권)" },
  { id: "taekil", label: "/?start=taekil (계약·이직·고백 길일)" },
  { id: "exam", label: "/?start=exam (시험·합격운)" },
  { id: "daeun", label: "/?start=daeun (인생 10년 대운)" },
];

function getTodayYyyyMmDdKst(): string {
  const kst = new Date(Date.now() + 9 * 3600000);
  const y = kst.getUTCFullYear();
  const m = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(kst.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

export function AdminUtmTab({ data, onToast }: AdminUtmTabProps) {
  const [contentQuery, setContentQuery] = useState("");
  const [builderSource, setBuilderSource] = useState("threads");
  const [builderCampaign, setBuilderCampaign] = useState("wed_joseon_rank");
  const [builderStart, setBuilderStart] = useState("today");
  const [builderPersona, setBuilderPersona] = useState("");
  const [builderPostId, setBuilderPostId] = useState("post01");
  const [copiedLink, setCopiedLink] = useState(false);

  const generatedUrl = useMemo(() => {
    const cleanPost =
      builderPostId.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "post01";
    const content = `${getTodayYyyyMmDdKst()}_${cleanPost}`;
    return buildStandardUtmUrl({
      baseUrl: "https://daltosaju.com",
      start: builderStart,
      persona: builderStart === "chat" && builderPersona ? builderPersona : undefined,
      source: builderSource,
      medium: "organic",
      campaign: builderCampaign,
      content,
    });
  }, [builderSource, builderCampaign, builderStart, builderPersona, builderPostId]);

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
    trackedWallets: 0,
    trackedReports: 0,
    chargeIntents: 0,
    paidOrders: 0,
    paidRevenue: 0,
    avgOrderValue: 0,
    intentToPaidRatePct: 0,
    utmShareOfRevenuePct: 0,
  };

  const handleCopyUrl = () => {
    void navigator.clipboard?.writeText(generatedUrl);
    setCopiedLink(true);
    onToast("Postflow 표준 UTM 링크가 복사되었습니다.");
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="space-y-5">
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

      {/* 상단 4 KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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

      {/* 채널별 & 7대 필라별 2단 비교 */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* 채널별 (utm_source) */}
        <div className="glass-card rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                <Megaphone className="h-4 w-4 text-[#6d42c7]" />
                채널별 성과 (`utm_source`)
              </h2>
              <p className="mt-0.5 text-[11px] text-[#6a5f7d]">
                7일 보존 Last-Touch 기준 · 광고 무료계정(`ad_free`) 자동 제외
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
              요일 필라별 성과 (`utm_campaign`)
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
              게시물별 실제 주문 · 매출 (`utm_content` = `yyyyMMdd_postId`)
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
            아직 개별 게시물(`utm_content`) 기준 추적된 전환이 없습니다. 아래 링크 생성기나 Project Postflow로 UTM 링크를 발행해 보세요.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-violet-100 text-[11px] text-[#6a5f7d]">
                  <th className="py-2 pr-2 font-bold">게시물 키 (`utm_content`)</th>
                  <th className="py-2 px-2 font-bold">채널 · 필라</th>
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

      {/* Postflow 표준 UTM 링크 생성기 */}
      <div className="glass-card rounded-3xl border-violet-200/80 bg-gradient-to-br from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] p-5 space-y-3.5">
        <div>
          <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
            <Link2 className="h-4 w-4 text-[#6d42c7]" />
            Postflow 표준 UTM · 딥링크 즉시 생성기
          </h3>
          <p className="mt-0.5 text-[11px] text-[#6a5f7d]">
            스레드 첫 댓글, 인스타 프로필, 유튜브 고정 댓글에 바로 붙여넣을 수 있는 표준 규격 링크를 생성합니다.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs">
            <span className="font-bold text-[#4c435e]">채널 (`utm_source`)</span>
            <select
              value={builderSource}
              onChange={(e) => setBuilderSource(e.target.value)}
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-[#261e3c]"
            >
              {SOURCE_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-[#4c435e]">요일 필라 (`utm_campaign`)</span>
            <select
              value={builderCampaign}
              onChange={(e) => {
                const next = e.target.value;
                setBuilderCampaign(next);
                const meta = DALTO_PILLAR_META[next];
                if (meta?.defaultStart) setBuilderStart(meta.defaultStart);
              }}
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-[#261e3c]"
            >
              {Object.entries(DALTO_PILLAR_META).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-[#4c435e]">랜딩 딥링크 (`?start=`)</span>
            <select
              value={builderStart}
              onChange={(e) => setBuilderStart(e.target.value)}
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-[#261e3c]"
            >
              {START_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-bold text-[#4c435e]">게시물 ID (`postId`)</span>
            <input
              type="text"
              value={builderPostId}
              onChange={(e) => setBuilderPostId(e.target.value)}
              placeholder="예: post01"
              className="w-full rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-mono text-[#261e3c]"
            />
          </label>
        </div>

        {builderStart === "chat" && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-bold text-[#4c435e]">상담 페르소나 선택(선택):</span>
            {[
              { id: "", label: "전체 선택창" },
              { id: "fact", label: "팩트 달토" },
              { id: "master", label: "35년 달도사" },
              { id: "warm", label: "힐러 달토" },
              { id: "strategist", label: "전략가 달토" },
            ].map((p) => (
              <button
                key={p.id || "all"}
                type="button"
                onClick={() => setBuilderPersona(p.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  builderPersona === p.id
                    ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white"
                    : "border border-violet-200 bg-white text-[#4c435e] hover:bg-violet-50"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex-1 overflow-x-auto rounded-2xl border border-violet-200/80 bg-white/95 px-3.5 py-2.5 font-mono text-[11px] text-[#261e3c]">
            {generatedUrl}
          </div>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-110 transition"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-amber-200" />
                복사 완료
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                UTM 링크 복사
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
