"use client";

import { useState } from "react";
import { CalendarPlus, Check, Lock, TrendingUp } from "lucide-react";
import type { SajuReport } from "@/lib/saju-types";
import { download2027FortuneIcs } from "@/lib/ics-generator";
import { HorizontalScrollStrip } from "@/components/HorizontalScrollStrip";

interface MonthlyWaveChartProps {
  report: SajuReport;
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
  badgeText?: string;
  isPaid?: boolean;
  onRequireUnlock?: () => void;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function MonthlyWaveChart({
  report,
  selectedMonth,
  onSelectMonth,
  badgeText = "월을 눌러 상세 보기",
  isPaid = true,
  onRequireUnlock,
}: MonthlyWaveChartProps) {
  const [icsDownloaded, setIcsDownloaded] = useState(false);

  const flow = report.monthlyFlow;
  if (!flow || flow.length === 0) return null;

  const width = 600;
  const height = 165;
  const padX = 24;
  const padTop = 26;
  const padBottom = 30;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const scores = flow.map((m) => m.score);
  const minScore = Math.max(30, Math.min(...scores) - 8);
  const maxScore = Math.min(100, Math.max(...scores) + 6);
  const span = Math.max(15, maxScore - minScore);

  const bestScore = Math.max(...scores);
  const worstScore = Math.min(...scores);

  const points = flow.map((m, idx) => {
    const x =
      flow.length === 1
        ? width / 2
        : padX + (idx / (flow.length - 1)) * plotW;
    const norm = (m.score - minScore) / span;
    const y = padTop + (1 - norm) * plotH;
    return { x, y, item: m };
  });

  const linePath = buildSmoothPath(points);
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padBottom).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`
      : "";

  const handleDownloadIcs = () => {
    if (!isPaid) {
      onRequireUnlock?.();
      return;
    }
    const count = download2027FortuneIcs(report);
    if (count > 0) {
      setIcsDownloaded(true);
      setTimeout(() => setIcsDownloaded(false), 2600);
    }
  };

  return (
    <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3 text-left">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="font-serif text-base font-black text-[#261e3c] flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4 text-[#7c5cb8] shrink-0" />
          <span>2027년 12개월 운세 파동 곡선</span>
        </h3>
        <span className="rounded-full bg-violet-100 text-[#4c3787] px-2.5 py-0.5 text-[10px] font-black">
          {badgeText}
        </span>
      </div>

      {/* SVG 부드러운 파동 곡선 */}
      <div className="rounded-2xl bg-gradient-to-b from-[#fffaf5] via-white to-[#f6f1ff]/80 border border-violet-100/90 p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="2027년 12개월 운세 파동 그래프"
        >
          <defs>
            <linearGradient
              id={`waveArea-${report.id}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor="#6d42c7" stopOpacity="0.26" />
              <stop offset="55%" stopColor="#b54872" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#fdf7f2" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient
              id={`waveStroke-${report.id}`}
              x1="0"
              y1="0"
              x2="1"
              y2="0"
            >
              <stop offset="0%" stopColor="#4e3a8f" />
              <stop offset="50%" stopColor="#6d42c7" />
              <stop offset="100%" stopColor="#b54872" />
            </linearGradient>
          </defs>

          {/* 보조선 */}
          {[0.25, 0.5, 0.75].map((ratio) => {
            const gy = padTop + ratio * plotH;
            return (
              <line
                key={ratio}
                x1={padX}
                y1={gy}
                x2={width - padX}
                y2={gy}
                stroke="#e9d5ff"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
            );
          })}

          {areaPath && (
            <path d={areaPath} fill={`url(#waveArea-${report.id})`} />
          )}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={`url(#waveStroke-${report.id})`}
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}

          {points.map(({ x, y, item }) => {
            const isSelected = item.month === selectedMonth;
            const isBest = item.score === bestScore;
            const isWorst = item.score === worstScore;
            const dotColor = isBest
              ? "#047857"
              : isWorst
              ? "#be123c"
              : "#4e3a8f";

            return (
              <g
                key={item.month}
                onClick={() => onSelectMonth(item.month)}
                className="cursor-pointer"
              >
                {/* 터치 영역 확대용 투명 원 */}
                <circle cx={x} cy={y} r={18} fill="transparent" />

                {isSelected && (
                  <circle
                    cx={x}
                    cy={y}
                    r={10}
                    fill={dotColor}
                    fillOpacity={0.2}
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 5.5 : isBest || isWorst ? 4.5 : 3.5}
                  fill={isSelected ? dotColor : "#ffffff"}
                  stroke={dotColor}
                  strokeWidth={isSelected ? 2.5 : 2}
                />

                {/* 점수 라벨 (선택·최고·최저 또는 짝수 월 표시로 겹침 방지) */}
                {(isSelected || isBest || isWorst || item.month % 2 === 1) && (
                  <text
                    x={x}
                    y={y - 10}
                    textAnchor="middle"
                    fontSize={isSelected ? "11" : "9.5"}
                    fontWeight={isSelected || isBest || isWorst ? "800" : "700"}
                    fill={
                      isBest
                        ? "#047857"
                        : isWorst
                        ? "#be123c"
                        : isSelected
                        ? "#4c3787"
                        : "#64748b"
                    }
                  >
                    {item.score}
                  </text>
                )}

                {/* 하단 월 텍스트 */}
                <text
                  x={x}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize={isSelected ? "11" : "10"}
                  fontWeight={isSelected ? "900" : "700"}
                  fill={isSelected ? "#4c3787" : "#64748b"}
                >
                  {item.month}월
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* 가로 스크롤 월별 퀵 칩 */}
      <HorizontalScrollStrip
        ariaLabel="2027년 월 선택"
        autoCenterActive
        contentClassName="flex items-center gap-1.5 py-0.5 px-0.5"
      >
        {flow.map((m) => {
          const active = m.month === selectedMonth;
          const isBest = m.score === bestScore;
          const isWorst = m.score === worstScore;
          return (
            <button
              key={m.month}
              type="button"
              data-active={active ? "true" : undefined}
              onClick={() => onSelectMonth(m.month)}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold border transition whitespace-nowrap ${
                active
                  ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-white border-transparent shadow-xs"
                  : isBest
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                  : isWorst
                  ? "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100"
                  : "bg-white/90 text-slate-700 border-violet-100 hover:border-violet-300"
              }`}
            >
              {m.month}월 · {m.score}점
            </button>
          );
        })}
      </HorizontalScrollStrip>

      {/* 원터치 .ics 캘린더 등록 CTA */}
      <button
        type="button"
        onClick={handleDownloadIcs}
        className="w-full py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] hover:brightness-98 border border-violet-200/90 text-[#4c3787] text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs transition"
      >
        {!isPaid ? (
          <>
            <Lock className="w-3.5 h-3.5 text-[#7c5cb8] shrink-0" />
            <span>🔒 전체 열기 후 2027 황금달·주의달 캘린더(.ics) 원터치 등록</span>
          </>
        ) : icsDownloaded ? (
          <>
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>캘린더 파일(.ics) 저장 완료! 열어 일정에 바로 추가하세요</span>
          </>
        ) : (
          <>
            <CalendarPlus className="w-4 h-4 text-[#7c5cb8] shrink-0" />
            <span>📅 2027 황금달 TOP 2 · 주의달 폰 캘린더(.ics) 원터치 등록</span>
          </>
        )}
      </button>
    </section>
  );
}
