"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronLeft,
  Edit3,
  FolderOpen,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  BIRTH_HOUR_OPTIONS,
  BIRTH_REGION_OPTIONS,
  previewFourPillars,
} from "@/lib/saju-engine";
import { ELEMENT_BADGE_STYLES } from "@/lib/elementVisuals";
import { WheelTimePicker, formatKoreanTimeLabel } from "./WheelTimePicker";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import type {
  CalendarType,
  ElementKey,
  GenderType,
  ProfileRelation,
  SavedSajuProfile,
} from "@/lib/saju-types";

const RELATION_OPTIONS: ProfileRelation[] = [
  "본인",
  "배우자",
  "연인",
  "부모",
  "자녀",
  "친구",
  "직장동료",
  "직접 입력",
];

const RELATION_BADGE_STYLE: Record<ProfileRelation, string> = {
  본인: "bg-amber-100 text-amber-800 border-amber-200",
  배우자: "bg-orange-100 text-orange-700 border-orange-200",
  연인: "bg-pink-100 text-pink-700 border-pink-200",
  부모: "bg-amber-50 text-amber-700 border-amber-200",
  자녀: "bg-lime-100 text-lime-700 border-lime-200",
  친구: "bg-emerald-100 text-emerald-700 border-emerald-200",
  직장동료: "bg-violet-100 text-violet-700 border-violet-200",
  "직접 입력": "bg-slate-100 text-slate-700 border-slate-200",
  "연인/썸": "bg-pink-100 text-pink-700 border-pink-200",
  가족: "bg-amber-100 text-amber-800 border-amber-200",
  지인: "bg-sky-100 text-sky-700 border-sky-200",
};

const PILLAR_BG_BY_ELEMENT: Record<ElementKey, string> = {
  wood: ELEMENT_BADGE_STYLES.wood.pillar,
  fire: ELEMENT_BADGE_STYLES.fire.pillar,
  earth: ELEMENT_BADGE_STYLES.earth.pillar,
  metal: ELEMENT_BADGE_STYLES.metal.pillar,
  water: ELEMENT_BADGE_STYLES.water.pillar,
};

import { createProfileId } from "@/lib/client-storage";
export { createProfileId };

function mapExactTimeToBirthHour(timeStr: string): string {
  const [hRaw, mRaw] = timeStr.split(":");
  const h = Number(hRaw);
  const m = Number(mRaw ?? 0);
  if (Number.isNaN(h)) return "12";
  const safeMin = Number.isNaN(m) ? 0 : Math.min(59, Math.max(0, m));
  const totalMin = ((h % 24) + 24) % 24 * 60 + safeMin;
  // 한국 12시진 경계 (진태양시 ~30분 반영): 23:30~01:29 자시("0"), 01:30~03:29 축시("2") ...
  if (totalMin >= 23 * 60 + 30 || totalMin < 1 * 60 + 30) return "0";
  const slot = Math.floor((totalMin - 90) / 120);
  return String(Math.min(22, Math.max(2, (slot + 1) * 2)));
}

function formatBirthDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

function isValidBirthDate(
  dateStr: string,
  calendarType: CalendarType = "solar"
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  if (y < 1900 || y > 2030 || m < 1 || m > 12 || d < 1) return false;
  if (calendarType === "lunar") return d <= 30;
  if (d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

/**
 * 만 14세 미만 여부 판별 (개인정보보호법 제22조의2 준수, KST 기준 만 나이)
 */
function isUnder14YearsOld(
  dateStr: string,
  calendarType: CalendarType = "solar"
): boolean {
  if (!isValidBirthDate(dateStr, calendarType)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const curY = nowKst.getUTCFullYear();
  const curM = nowKst.getUTCMonth() + 1;
  const curD = nowKst.getUTCDate();
  let age = curY - y;
  if (curM < m || (curM === m && curD < d)) {
    age -= 1;
  }
  return age < 14;
}

interface ProfileManagerModalProps {
  open: boolean;
  profiles: SavedSajuProfile[];
  activeProfileId: string | null;
  initialOpenForm?: boolean;
  pendingActionLabel?: string;
  onClose: () => void;
  onSelectProfile: (profile: SavedSajuProfile) => void;
  onSaveProfile: (
    profile: Omit<SavedSajuProfile, "id"> & { id?: string }
  ) => void;
  onDeleteProfile: (id: string) => void;
  onOpenArchive: () => void;
}

export function ProfileManagerModal({
  open,
  profiles,
  activeProfileId,
  initialOpenForm = false,
  pendingActionLabel,
  onClose,
  onSelectProfile,
  onSaveProfile,
  onDeleteProfile,
  onOpenArchive,
}: ProfileManagerModalProps) {
  const [filterRel, setFilterRel] = useState<"전체" | ProfileRelation>("전체");
  const [formOpen, setFormOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [relation, setRelation] = useState<ProfileRelation>("본인");
  const [customRelation, setCustomRelation] = useState("");
  const [gender, setGender] = useState<GenderType>("female");
  const [birthDate, setBirthDate] = useState("");
  const [calendarType, setCalendarType] = useState<CalendarType>("solar");
  const [knowsTime, setKnowsTime] = useState(false);
  const [knowsExactTime, setKnowsExactTime] = useState(true);
  const [exactTime, setExactTime] = useState("13:00");
  const [birthHour, setBirthHour] = useState("12");
  const [birthCity, setBirthCity] = useState("서울");
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      setConfirmOpen(false);
      setFormError(null);
      if (initialOpenForm || profiles.length === 0) {
        setFormOpen(true);
        setEditingId(null);
        setName("");
        setRelation(profiles.length === 0 ? "본인" : "연인");
        setCustomRelation("");
        setGender("female");
        setBirthDate("");
        setCalendarType("solar");
        setKnowsTime(false);
        setKnowsExactTime(true);
        setExactTime("13:00");
        setBirthHour("12");
        setBirthCity("서울");
        setGuardianConsent(false);
      } else {
        setFormOpen(false);
        setEditingId(null);
      }
    });
  }, [open, initialOpenForm, profiles.length]);

  const resolvedBirthHour = !knowsTime
    ? "unknown"
    : knowsExactTime
    ? mapExactTimeToBirthHour(exactTime)
    : birthHour === "unknown"
    ? "12"
    : birthHour;

  const livePillars = useMemo(
    () =>
      previewFourPillars(
        isValidBirthDate(birthDate, calendarType) ? birthDate : "1996-05-14",
        calendarType,
        knowsTime && knowsExactTime ? exactTime : resolvedBirthHour,
        birthCity
      ),
    [birthDate, calendarType, knowsTime, knowsExactTime, exactTime, resolvedBirthHour, birthCity]
  );

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmOpen) setConfirmOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, confirmOpen, onClose]);

  if (!open) return null;

  const filteredProfiles =
    filterRel === "전체"
      ? profiles
      : profiles.filter((p) => p.relation === filterRel);

  const startNewForm = () => {
    setEditingId(null);
    setName("");
    setRelation(profiles.length === 0 ? "본인" : "연인");
    setCustomRelation("");
    setGender("female");
    setBirthDate("");
    setCalendarType("solar");
    setKnowsTime(false);
    setKnowsExactTime(true);
    setExactTime("13:00");
    setBirthHour("12");
    setBirthCity("서울");
    setGuardianConsent(false);
    setFormError(null);
    setConfirmOpen(false);
    setFormOpen(true);
  };

  const startEditForm = (prof: SavedSajuProfile) => {
    setEditingId(prof.id);
    setName(prof.name);
    setRelation(prof.relation);
    setCustomRelation(prof.customRelation ?? "");
    setGender(prof.gender);
    setBirthDate(prof.birthDate);
    setCalendarType(prof.calendarType);
    const hasTime = prof.birthHour !== "unknown";
    setKnowsTime(hasTime);
    setKnowsExactTime(Boolean(prof.exactTime));
    setExactTime(prof.exactTime || "13:00");
    setBirthHour(hasTime ? prof.birthHour : "12");
    setBirthCity(prof.birthCity || "서울");
    setGuardianConsent(false);
    setFormError(null);
    setConfirmOpen(false);
    setFormOpen(true);
  };

  const isChildBirth = isUnder14YearsOld(birthDate, calendarType);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError("이름(닉네임)을 입력해 주세요.");
      return;
    }
    if (!isValidBirthDate(birthDate, calendarType)) {
      setFormError("생년월일 8자리를 정확히 입력해 주세요. (예: 1996-05-14)");
      return;
    }
    if (isChildBirth && relation === "본인") {
      setFormError(
        "개인정보보호법 제22조의2에 따라 만 14세 이상 이용자만 본인 사주 프로필을 등록할 수 있습니다."
      );
      return;
    }
    if (isChildBirth && relation !== "본인" && !guardianConsent) {
      setFormError(
        "만 14세 미만 아동의 사주 정보를 입력하려면 아래 법정대리인 동의에 체크해 주세요."
      );
      return;
    }
    setFormError(null);
    setConfirmOpen(true);
  };

  const handleFinalConfirmSave = () => {
    const clean = name.trim();
    onSaveProfile({
      ...(editingId ? { id: editingId } : {}),
      name: clean,
      relation,
      customRelation: relation === "직접 입력" ? customRelation.trim() : undefined,
      gender,
      birthDate,
      calendarType,
      birthHour: resolvedBirthHour,
      exactTime: knowsTime && knowsExactTime ? exactTime : undefined,
      birthCity: birthCity || "서울",
    });
    setConfirmOpen(false);
    setFormOpen(false);
    setEditingId(null);
  };

  const timeDisplayText = !knowsTime
    ? "시간 모름"
    : knowsExactTime
    ? `${formatKoreanTimeLabel(exactTime)} (${exactTime})`
    : BIRTH_HOUR_OPTIONS.find((o) => o.value === birthHour)?.label.split(" ")[0] ??
      "시간 선택";

  const relationDisplayText =
    relation === "직접 입력" && customRelation.trim()
      ? customRelation.trim()
      : relation;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-manager-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1b1334]/45 backdrop-blur-xs p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] rounded-t-[30px] sm:rounded-[30px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] shadow-[0_24px_60px_rgba(42,29,79,0.22)] border border-[#e9dff2] max-h-[92dvh] flex flex-col overflow-hidden relative"
      >
        {/* 상단 바 */}
        <div className="shrink-0 z-10 bg-[#fffcf9]/90 backdrop-blur-md border-b border-[#e9dff2] px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {formOpen && profiles.length > 0 && (
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="뒤로"
                className="w-10 h-10 rounded-full hover:bg-violet-50 text-[#4c435e] flex items-center justify-center"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <h3 id="profile-manager-title" className="font-serif text-base font-black text-[#261e3c] break-keep">
              {formOpen
                ? editingId
                  ? "사주 정보 수정"
                  : "새로운 사주 추가"
                : "🐇 내 사주 프로필 수첩"}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenArchive();
              }}
              className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-violet-50 text-xs font-bold text-[#4e3a8f] hover:bg-violet-100 transition"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              보관함
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="w-10 h-10 rounded-full hover:bg-violet-50 text-[#4c435e] flex items-center justify-center transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-4">
          {pendingActionLabel && (
            <div className="rounded-2xl bg-gradient-to-r from-[#fff3e8] to-[#fdf0f6] border border-orange-200 px-3.5 py-2.5 text-xs font-extrabold text-[#5b3578] flex items-center gap-2 text-left">
              <Sparkles className="w-4 h-4 text-orange-500 shrink-0" />
              <span>
                {pendingActionLabel} — 아래에서 사주를 선택하거나 등록해 주세요!
              </span>
            </div>
          )}

          {/* 비로그인 안내 배너 */}
          {!formOpen && (
            <>
              <div className="rounded-2xl bg-gradient-to-r from-[#fff4e8] via-[#fdf4fc] to-[#f5efff] border border-violet-200/70 px-3.5 py-2.5 text-left">
                <p className="text-[11.5px] font-bold text-[#3b2870] leading-relaxed break-keep">
                  ✨ 회원가입·사전 로그인 없이 무료 미리보기부터 당근 충전까지 바로 이용할 수 있어요. 결제 시 인증한 휴대폰 번호로{" "}
                  <strong className="font-black text-[#5c489b]">최대 180일간 자동 로그인</strong>되며, 다른 기기에서는 휴대폰 문자 인증 한 번으로 100% 복구됩니다.
                </p>
              </div>

              {/* 저장된 사람 목록 */}
              {profiles.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-slate-800">
                      저장된 사주 ({profiles.length}명)
                    </span>
                    <button
                      type="button"
                      onClick={startNewForm}
                      className="inline-flex items-center gap-1 rounded-full bg-[#9f2d5e] text-white px-3 py-1 text-[11px] font-extrabold shadow-2xs"
                    >
                      <UserPlus className="w-3 h-3" />
                      새로운 사주 추가
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {(["전체", "본인", "배우자", "연인", "부모", "자녀", "친구", "직장동료"] as const).map(
                      (rel) => (
                        <button
                          key={rel}
                          type="button"
                          onClick={() => setFilterRel(rel)}
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-extrabold border transition ${
                            filterRel === rel
                              ? "bg-[#ffd447] text-slate-900 border-[#f4c025]"
                              : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {rel}
                        </button>
                      )
                    )}
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                    {filteredProfiles.map((prof) => {
                      const isActive = prof.id === activeProfileId;
                      return (
                        <div
                          key={prof.id}
                          className={`rounded-2xl p-3 border transition flex items-center justify-between gap-2 ${
                            isActive
                              ? "border-amber-400 bg-[#fffbec] shadow-xs"
                              : "border-slate-200/80 bg-white hover:border-amber-200"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectProfile(prof)}
                            className="flex-1 min-w-0 text-left space-y-0.5"
                          >
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[9.5px] font-extrabold border ${
                                  RELATION_BADGE_STYLE[prof.relation] ??
                                  RELATION_BADGE_STYLE["직접 입력"]
                                }`}
                              >
                                {prof.customRelation || prof.relation}
                              </span>
                              <span className="text-xs sm:text-sm font-black text-slate-900 truncate">
                                {prof.name}
                              </span>
                              {isActive && (
                                <span className="text-[10px] font-extrabold text-amber-700">
                                  ✓ 선택됨
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 leading-snug break-keep">
                              {prof.gender === "female" ? "여자" : "남자"} ·{" "}
                              {prof.birthDate} (
                              {prof.calendarType === "solar" ? "양력" : "음력"} ·{" "}
                              {prof.birthHour === "unknown"
                                ? "시간 모름"
                                : prof.exactTime ||
                                  BIRTH_HOUR_OPTIONS.find(
                                    (o) => o.value === prof.birthHour
                                  )?.label.split(" ")[0]}
                              )
                            </p>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditForm(prof)}
                              aria-label={`${prof.name} 수정`}
                              className="w-9 h-9 rounded-xl hover:bg-violet-50 text-[#4c435e] flex items-center justify-center"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {confirmDeleteId === prof.id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteId(null);
                                  onDeleteProfile(prof.id);
                                }}
                                className="min-h-[36px] px-2.5 rounded-xl bg-[#be123c] text-white text-xs font-extrabold whitespace-nowrap"
                              >
                                삭제 확인
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(prof.id)}
                                aria-label={`${prof.name} 삭제`}
                                className="w-9 h-9 rounded-xl hover:bg-rose-50 text-slate-500 hover:text-[#be123c] flex items-center justify-center"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={startNewForm}
                className="w-full py-3 rounded-2xl border-2 border-dashed border-amber-300 bg-[#fffdf5] hover:bg-amber-50 text-xs font-extrabold text-amber-800 flex items-center justify-center gap-1.5 transition"
              >
                <Plus className="w-4 h-4" />
                본인 · 배우자 · 연인 · 부모 · 친구 새 사주 추가
              </button>
            </>
          )}

          {/* 새로운 사주 추가 폼 (벤치마킹 2번 화면 정밀 구현) */}
          {formOpen && (
            <form onSubmit={handleOpenConfirm} className="space-y-4 text-left">
              {/* 달토 페르소나 실시간 반응 말풍선 */}
              {(() => {
                const hasName = name.trim().length > 0;
                const hasBirth = isValidBirthDate(birthDate);
                const bubbleText = !hasName
                  ? "안녕하세요, 사주를 함께 읽어드릴 달토예요. 먼저 불러드릴 이름(또는 닉네임)을 알려주세요."
                  : !hasBirth
                    ? `반가워요, ${name.trim()}님! 이제 태어난 날짜 8자리를 입력해 주세요.`
                    : !knowsTime
                      ? "좋아요! 태어난 시간을 아시면 오행 기운이 더 선명해져요. 모르시면 '아니오'로 넘어가도 괜찮아요."
                      : "준비가 끝났어요! 아래 만세력을 확인하신 뒤 저장해 주세요 ✨";
                const isReady = hasName && hasBirth;
                return (
                  <div
                    className={`sticky top-0 z-10 flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-sm transition-all ${
                      isReady
                        ? "border-violet-200 bg-gradient-to-r from-[#fdf4fc] to-[#fff9f3]"
                        : "border-amber-200/80 bg-[#fffdf5]"
                    }`}
                  >
                    <span className="text-xl shrink-0" aria-hidden="true">
                      🌙
                    </span>
                    <p className="text-xs font-bold text-slate-700 leading-snug">
                      {bubbleText}
                    </p>
                  </div>
                );
              })()}

              {/* 이름 */}
              <div className="space-y-1.5">
                <label
                  htmlFor="dalto-profile-name"
                  className="block rounded-xl bg-[#f3edf8] px-3 py-1.5 text-xs font-extrabold text-[#261e3c]"
                >
                  이름
                </label>
                <input
                  id="dalto-profile-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 김민지"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e9dff2] text-base sm:text-sm font-semibold text-[#261e3c] focus:border-[#6d42c7]"
                />
              </div>

              {/* 관계 */}
              <div className="space-y-1.5">
                <div className="rounded-xl bg-[#f3edf8] px-3 py-1.5 text-xs font-extrabold text-[#261e3c]">
                  관계
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RELATION_OPTIONS.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() => setRelation(rel)}
                      className={`min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-bold border transition ${
                        relation === rel
                          ? "bg-[#291c4d] text-white border-[#291c4d] shadow-2xs"
                          : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>
                {relation === "직접 입력" && (
                  <input
                    type="text"
                    aria-label="관계 직접 입력"
                    value={customRelation}
                    onChange={(e) => setCustomRelation(e.target.value)}
                    placeholder="예: 썸남, 친언니, 팀장님"
                    className="w-full mt-1 px-3 py-2.5 rounded-xl bg-white border border-[#e9dff2] text-base sm:text-sm font-semibold text-[#261e3c] focus:border-[#6d42c7]"
                  />
                )}
              </div>

              {/* 생년월일 */}
              <div className="space-y-1.5">
                <label
                  htmlFor="dalto-profile-birth"
                  className="block rounded-xl bg-[#f3edf8] px-3 py-1.5 text-xs font-extrabold text-[#261e3c]"
                >
                  생년월일
                </label>
                <div className="flex items-center gap-1.5 mb-1.5">
                  {(["solar", "lunar"] as const).map((cal) => (
                    <button
                      key={cal}
                      type="button"
                      onClick={() => setCalendarType(cal)}
                      className={`min-h-[36px] rounded-full px-4 py-1.5 text-xs font-extrabold border transition ${
                        calendarType === cal
                          ? "bg-[#291c4d] text-white border-[#291c4d]"
                          : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                      }`}
                    >
                      {cal === "solar" ? "양력" : "음력"}
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <input
                    id="dalto-profile-birth"
                    type="text"
                    inputMode="numeric"
                    maxLength={10}
                    value={birthDate}
                    onChange={(e) =>
                      setBirthDate(formatBirthDateInput(e.target.value))
                    }
                    placeholder="예: 1996-05-14 (숫자 8자리 입력)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#e9dff2] text-base sm:text-sm font-semibold text-[#261e3c] tracking-wide focus:border-[#6d42c7]"
                  />
                  <p className="text-[11px] text-slate-400 flex items-center justify-between px-0.5">
                    <span>
                      숫자 8자리(YYYYMMDD)를 직접 입력하면 하이픈(-)이 자동으로 들어갑니다.
                    </span>
                    {birthDate.length > 0 && (
                      <span
                        className={
                          isValidBirthDate(birthDate)
                            ? "font-bold text-emerald-600 shrink-0 ml-2"
                            : "font-bold text-amber-600 shrink-0 ml-2"
                        }
                      >
                        {isValidBirthDate(birthDate) ? "✓ 완료" : "8자리 입력"}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {/* 성별 */}
              <div className="space-y-1.5">
                <div className="rounded-xl bg-[#f3edf8] px-3 py-1.5 text-xs font-extrabold text-[#261e3c]">
                  성별
                </div>
                <div className="flex gap-2">
                  {(["female", "male"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      className={`min-h-[38px] rounded-full px-5 py-1.5 text-xs font-extrabold border transition ${
                        gender === g
                          ? "bg-[#291c4d] text-white border-[#291c4d]"
                          : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                      }`}
                    >
                      {g === "female" ? "여자" : "남자"}
                    </button>
                  ))}
                </div>
              </div>

              {/* 태어난 시간을 아시나요? */}
              <div className="space-y-2">
                <div className="rounded-xl bg-[#f3edf8] px-3 py-1.5 text-xs font-extrabold text-[#261e3c]">
                  태어난 시간을 아시나요?
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setKnowsTime(true)}
                    className={`min-h-[38px] rounded-full px-5 py-1.5 text-xs font-extrabold border transition ${
                      knowsTime
                        ? "bg-[#291c4d] text-white border-[#291c4d]"
                        : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                    }`}
                  >
                    예
                  </button>
                  <button
                    type="button"
                    onClick={() => setKnowsTime(false)}
                    className={`min-h-[38px] rounded-full px-5 py-1.5 text-xs font-extrabold border transition ${
                      !knowsTime
                        ? "bg-[#291c4d] text-white border-[#291c4d]"
                        : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                    }`}
                  >
                    아니오
                  </button>
                </div>

                {knowsTime && (
                  <div className="space-y-2.5 pt-1">
                    <div className="rounded-xl bg-[#f3edf8] px-3 py-1.5 text-xs font-extrabold text-[#261e3c]">
                      정확한 시간을 아시나요?
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setKnowsExactTime(true)}
                        className={`min-h-[38px] rounded-full px-5 py-1.5 text-xs font-extrabold border transition ${
                          knowsExactTime
                            ? "bg-[#291c4d] text-white border-[#291c4d]"
                            : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                        }`}
                      >
                        예
                      </button>
                      <button
                        type="button"
                        onClick={() => setKnowsExactTime(false)}
                        className={`min-h-[38px] rounded-full px-5 py-1.5 text-xs font-extrabold border transition ${
                          !knowsExactTime
                            ? "bg-[#291c4d] text-white border-[#291c4d]"
                            : "bg-white text-[#4c435e] border-[#e9dff2] hover:bg-violet-50/70"
                        }`}
                      >
                        아니오 (12시진)
                      </button>
                    </div>

                    {knowsExactTime ? (
                      <WheelTimePicker value={exactTime} onChange={setExactTime} />
                    ) : (
                      <select
                        aria-label="태어난 시진 선택"
                        value={birthHour}
                        onChange={(e) => setBirthHour(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#e9dff2] text-base sm:text-sm font-semibold text-[#261e3c] focus:border-[#6d42c7]"
                      >
                        {BIRTH_HOUR_OPTIONS.filter((o) => o.value !== "unknown").map(
                          (opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          )
                        )}
                      </select>
                    )}

                  </div>
                )}
              </div>

              {/* 출생 지역 (진태양시 자동 보정) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="dalto-profile-city"
                  className="rounded-xl bg-[#f3edf8] px-3 py-1.5 text-xs font-extrabold text-[#261e3c] flex items-center justify-between gap-2"
                >
                  <span>출생 지역</span>
                  <span className="text-[11px] font-bold text-[#4e3a8f]">
                    지역 태양시 자동 보정
                  </span>
                </label>
                <select
                  id="dalto-profile-city"
                  value={birthCity}
                  onChange={(e) => setBirthCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#e9dff2] text-base sm:text-sm font-semibold text-[#261e3c] focus:border-[#6d42c7]"
                >
                  {BIRTH_REGION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 px-0.5 break-keep">
                  출생 지역의 실제 태양 시간에 맞춰 사주 시주를 정밀하게 보정해요.
                </p>
              </div>

              {/* 실시간 만세력 미리보기 */}
              <div className="pt-1 space-y-2 text-center">
                <p className="text-xs font-extrabold text-[#4e3a8f]">
                  ✨ 실시간 사주 만세력 미리보기
                </p>
                <div className="grid grid-cols-4 rounded-2xl overflow-hidden border border-slate-200/80 shadow-xs">
                  {livePillars.map((p) => {
                    const isUnknown = p.hanja === "未詳";
                    return (
                      <div key={p.label} className="flex flex-col">
                        <div className="bg-white py-1 text-[10.5px] font-bold text-slate-500 border-b border-slate-100">
                          {p.label}
                        </div>
                        <div
                          className={`py-3 px-1 flex flex-col items-center justify-center ${
                            isUnknown
                              ? "bg-slate-200 text-slate-500"
                              : PILLAR_BG_BY_ELEMENT[p.stemElement]
                          }`}
                        >
                          <span className="font-serif text-lg font-black leading-none">
                            {p.hanja}
                          </span>
                          <span className="text-[10.5px] font-bold mt-1 opacity-90">
                            {p.hangul}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

                {isChildBirth && relation === "본인" && (
                  <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-700 leading-snug break-keep">
                    개인정보보호법 제22조의2에 따라 달토사주는 만 14세 이상
                    이용자를 대상으로 하며, 만 14세 미만 본인의 생년월일은 등록할
                    수 없습니다.
                  </p>
                )}

                {isChildBirth && relation !== "본인" && (
                  <label className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 cursor-pointer text-[11px] text-amber-900 leading-snug break-keep">
                    <input
                      type="checkbox"
                      checked={guardianConsent}
                      onChange={(e) => {
                        setGuardianConsent(e.target.checked);
                        if (e.target.checked) setFormError(null);
                      }}
                      className="mt-0.5 accent-[#6d4db8] w-3.5 h-3.5 shrink-0 rounded"
                    />
                    <span>
                      <strong>[필수]</strong> 본인이 해당 만 14세 미만 아동의
                      법정대리인(친권자)이며, 사주 조회를 위한 생년월일시 입력 및
                      처리에 동의합니다.
                    </span>
                  </label>
                )}

                {formError && (
                  <p className="text-xs font-bold text-rose-600 text-center">
                    {formError}
                  </p>
                )}

              {/* 하단 취소 / 저장하기 버튼 */}
              <div className="grid grid-cols-12 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => (profiles.length > 0 ? setFormOpen(false) : onClose())}
                  className="col-span-4 py-3.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm font-extrabold transition"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className={`col-span-8 py-3.5 rounded-full text-white text-sm font-black shadow-md transition-all ${
                    name.trim().length > 0 && isValidBirthDate(birthDate)
                      ? "bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 scale-[1.01]"
                      : "bg-[#9f2d5e] hover:brightness-105"
                  }`}
                >
                  {name.trim().length > 0 && isValidBirthDate(birthDate)
                    ? "✨ 준비 완료! 저장하기"
                    : "저장하기"}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 3단계: "입력하신 내용이 맞나요?" 재확인 팝업 (벤치마킹 3번 화면) */}
        {confirmOpen && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/55 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className="w-full max-w-[360px] rounded-3xl bg-white p-6 shadow-2xl space-y-4 text-center"
            >
              <div className="space-y-1">
                <h4 className="font-serif text-lg font-black text-[#261e3c] break-keep text-balance">
                  입력하신 내용이 맞나요?
                </h4>
                <p className="text-xs text-slate-500 break-keep text-balance">
                  정확한 사주 풀이를 위해 생년월일과 시간을 한 번 더 확인해 주세요.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/90 border border-slate-100 p-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">이름</span>
                  <span className="font-black text-slate-900">{name.trim()}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">관계</span>
                  <span className="font-black text-slate-900">
                    {relationDisplayText}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">생년월일</span>
                  <span className="font-black text-slate-900">
                    {birthDate} ({calendarType === "solar" ? "양력" : "음력"})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">태어난 시간</span>
                  <span className="font-black text-slate-900">
                    {timeDisplayText}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">출생 지역</span>
                  <span className="font-black text-slate-900">
                    {birthCity} (진태양시)
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-400 font-semibold">성별</span>
                  <span className="font-black text-slate-900">
                    {gender === "female" ? "여자" : "남자"}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed break-keep text-balance">
                등록한 생년월일과 출생시간은 정확할수록 사주 해석이 잘 맞아요. 한 번 더 확인해 주세요.
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold transition"
                >
                  수정하기
                </button>
                <button
                  type="button"
                  onClick={handleFinalConfirmSave}
                  className="min-h-[44px] py-3 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs font-black shadow-sm transition"
                >
                  맞습니다
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
