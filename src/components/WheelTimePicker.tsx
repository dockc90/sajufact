"use client";

interface WheelTimePickerProps {
  value: string; // 24h "HH:MM", e.g. "13:00" or "14:56"
  onChange: (next24h: string) => void;
}

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const MINUTES_5 = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parse24hToParts(hhmm: string): {
  period: "오전" | "오후";
  hour12: number;
  hour24: number;
  minute: number;
} {
  const [hRaw, mRaw] = (hhmm || "13:00").split(":");
  const hParsed = Number.parseInt(hRaw ?? "13", 10);
  const mParsed = Number.parseInt(mRaw ?? "0", 10);
  const h24 = Number.isFinite(hParsed) ? Math.min(23, Math.max(0, hParsed)) : 13;
  const minute = Number.isFinite(mParsed) ? Math.min(59, Math.max(0, mParsed)) : 0;

  if (h24 < 12) {
    return {
      period: "오전",
      hour12: h24 === 0 ? 12 : h24,
      hour24: h24,
      minute,
    };
  }
  return {
    period: "오후",
    hour12: h24 === 12 ? 12 : h24 - 12,
    hour24: h24,
    minute,
  };
}

function partsTo24h(
  period: "오전" | "오후",
  hour12: number,
  minute: number
): string {
  let h24 = hour12;
  if (period === "오전") {
    h24 = hour12 === 12 ? 0 : hour12;
  } else {
    h24 = hour12 === 12 ? 12 : hour12 + 12;
  }
  return `${pad2(h24)}:${pad2(minute)}`;
}

export function formatKoreanTimeLabel(hhmm: string): string {
  const { period, hour12, minute } = parse24hToParts(hhmm);
  return `${period} ${pad2(hour12)}:${pad2(minute)}`;
}

export function WheelTimePicker({ value, onChange }: WheelTimePickerProps) {
  const { period, hour12, hour24, minute } = parse24hToParts(value);

  const shiftMinutes = (delta: number) => {
    const total = (((hour24 * 60 + minute + delta) % 1440) + 1440) % 1440;
    onChange(`${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`);
  };

  return (
    <div className="rounded-2xl bg-[#faf7fd] border border-[#e9dff2] p-3 space-y-3 select-none">
      {/* 현재 선택 시간 표시 */}
      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#291c4d] text-white">
        <div className="flex items-baseline gap-1.5">
          <span className="text-xs font-bold text-[#ffd97d]">{period}</span>
          <span className="text-lg font-black tabular-nums">
            {pad2(hour12)}:{pad2(minute)}
          </span>
        </div>
        <span className="text-[11px] font-bold text-white/75 tabular-nums">
          24시간 {pad2(hour24)}:{pad2(minute)}
        </span>
      </div>

      {/* 오전 / 오후 1탭 토글 */}
      <div className="grid grid-cols-2 gap-1.5">
        {(["오전", "오후"] as const).map((p) => {
          const active = period === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => onChange(partsTo24h(p, hour12, minute))}
              className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                active
                  ? "bg-[#6d42c7] text-white border-[#6d42c7] shadow-2xs"
                  : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50"
              }`}
            >
              {p === "오전" ? "☀️ 오전 (AM)" : "🌙 오후 (PM)"}
            </button>
          );
        })}
      </div>

      {/* 시 선택 (1~12) */}
      <div className="space-y-1">
        <span className="text-[11px] font-bold text-[#4c435e] block px-0.5">
          태어난 시
        </span>
        <div className="grid grid-cols-6 gap-1">
          {HOURS_12.map((h) => {
            const active = hour12 === h;
            return (
              <button
                key={h}
                type="button"
                onClick={() => onChange(partsTo24h(period, h, minute))}
                className={`h-9 rounded-xl text-xs font-extrabold transition tabular-nums ${
                  active
                    ? "bg-[#291c4d] text-[#ffd97d] shadow-2xs"
                    : "bg-white border border-[#e9dff2] text-[#261e3c] hover:bg-violet-50"
                }`}
              >
                {h}시
              </button>
            );
          })}
        </div>
      </div>

      {/* 분 선택 (5분 단위 + 1분 미세조절) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-0.5">
          <span className="text-[11px] font-bold text-[#4c435e]">태어난 분</span>
          <div className="flex items-center gap-1">
            {[-5, -1, 1, 5].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => shiftMinutes(delta)}
                className="px-1.5 py-0.5 rounded-lg bg-white border border-[#e9dff2] hover:bg-violet-50 text-[10.5px] font-bold text-[#4c435e] tabular-nums"
              >
                {delta > 0 ? `+${delta}분` : `${delta}분`}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-6 gap-1">
          {MINUTES_5.map((m) => {
            const active = minute === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onChange(partsTo24h(period, hour12, m))}
                className={`h-9 rounded-xl text-xs font-extrabold transition tabular-nums ${
                  active
                    ? "bg-[#291c4d] text-[#ffd97d] shadow-2xs"
                    : "bg-white border border-[#e9dff2] text-[#261e3c] hover:bg-violet-50"
                }`}
              >
                {pad2(m)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
