"use client";

import { useMemo, useState } from "react";
import { Check, Download, Heart } from "lucide-react";
import type { SajuReport } from "@/lib/saju-types";
import { resolveDestinyMatch } from "@/lib/destiny-matches";

interface DestinyMatchCardProps {
  report: SajuReport;
}

export function DestinyMatchCard({ report }: DestinyMatchCardProps) {
  const match = useMemo(() => resolveDestinyMatch(report), [report]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const handleSaveCard = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { renderDestinyMatchCardPng } = await import(
        "@/lib/card-canvas-renderer"
      );
      const rendered = await renderDestinyMatchCardPng({ report, match });
      const canShareFile =
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [rendered.file] });

      if (canShareFile) {
        try {
          await navigator.share({
            files: [rendered.file],
            title: `${report.input.name}님의 운명의 상대 몽타주 카드`,
          });
          setSavedMsg("9:16 운명의 상대 카드를 공유·저장했어요!");
          setTimeout(() => setSavedMsg(null), 2600);
          return;
        } catch {
          // fallback to download
        }
      }

      const a = document.createElement("a");
      a.href = rendered.dataUrl;
      a.download = rendered.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setSavedMsg("9:16 운명의 상대 PNG 카드를 저장했어요!");
      setTimeout(() => setSavedMsg(null), 2600);
    } finally {
      setSaving(false);
    }
  };

  const { profile, chemistryScore, peakLoveMonths } = match;

  return (
    <section className="glass-card rounded-3xl p-4 sm:p-5 border border-pink-200/90 bg-gradient-to-br from-[#fff8f5] via-[#fdf3fa] to-[#f5efff] space-y-3.5 text-left">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 rounded-full bg-pink-100 text-pink-800 px-2.5 py-0.5 text-[10px] font-black">
              <Heart className="w-3 h-3" />
              솔로도 OK · 배우자궁 몽타주 카드
            </span>
            <span className="rounded-full bg-violet-100 text-[#4c3787] px-2.5 py-0.5 text-[10px] font-black">
              {profile.emoji} {profile.archetypeBadge}
            </span>
          </div>
          <h4 className="font-serif text-base font-black text-[#261e3c] break-keep">
            “{profile.title}”
          </h4>
        </div>
        <div className="rounded-2xl bg-white/95 border border-pink-200 px-3 py-1.5 text-center shrink-0">
          <span className="block text-[9.5px] font-bold text-slate-400">
            운명 케미
          </span>
          <strong className="text-base font-black text-rose-600">
            {chemistryScore}%
          </strong>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {profile.keywords.map((kw) => (
          <span
            key={kw}
            className="rounded-full bg-white/95 border border-violet-200/80 px-2.5 py-0.5 text-[11px] font-extrabold text-[#4c3787]"
          >
            #{kw}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-2xl bg-white/90 border border-pink-100 p-3 space-y-1">
          <span className="text-[11px] font-extrabold text-rose-700 block">
            ✨ 첫인상 &amp; 분위기
          </span>
          <p className="text-slate-700 leading-relaxed break-keep">
            {profile.firstImpression}
          </p>
        </div>
        <div className="rounded-2xl bg-white/90 border border-violet-100 p-3 space-y-1">
          <span className="text-[11px] font-extrabold text-[#4c3787] block">
            📍 인연이 닿기 쉬운 장소
          </span>
          <p className="text-slate-700 leading-relaxed break-keep">
            {profile.meetingPlaces}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-white/95 border border-pink-200/80 p-3 space-y-1 text-xs">
        <p className="font-extrabold text-pink-800">
          📅 인연 피크({peakLoveMonths}) · 달토의 인연 시그널
        </p>
        <p className="text-slate-700 leading-relaxed break-keep">
          {profile.chemiPoint} {profile.daltoNote}
        </p>
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSaveCard()}
        className="w-full py-2.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs font-black shadow-sm flex items-center justify-center gap-1.5 transition disabled:opacity-60"
      >
        {savedMsg ? (
          <>
            <Check className="w-3.5 h-3.5 text-amber-200" />
            <span>{savedMsg}</span>
          </>
        ) : (
          <>
            <Download className="w-3.5 h-3.5" />
            <span>
              {saving
                ? "9:16 몽타주 카드 생성 중..."
                : "📸 9:16 운명의 상대 몽타주 카드 저장하기"}
            </span>
          </>
        )}
      </button>
    </section>
  );
}
