"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  ImagePlus,
  Link2,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
  ZoomIn,
} from "lucide-react";
import { BUSINESS_INFO } from "@/lib/legal";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { formatPhoneNumber, normalizePhoneDigits } from "@/lib/order-security";
import { MENU_ITEMS } from "@/lib/saju-constants";
import {
  SNS_EVENT_DISPLAY_URL,
  SNS_EVENT_REWARD_COINS,
  SNS_EVENT_SITE_URL,
  isValidKoreanMobileDigits,
} from "@/lib/sns-event";
import {
  buildOrderAuthHeaders,
  loadOrderDraft,
  loadRecentOrderBookmarks,
} from "@/lib/order-client";
import {
  loadLocalArchive,
  type PaymentHistoryRecord,
  type SavedReportRecord,
} from "@/lib/client-storage";
import { buildWalletAuthHeaders } from "@/lib/wallet-client";
import type { ServerChargeHistoryItem } from "@/app/api/wallet/charges/route";

export type SupportInquiryType =
  | "error"
  | "feedback"
  | "review"
  | "refund"
  | "sns_event";
export type SupportInitialView =
  | "hub"
  | "error"
  | "feedback"
  | "review"
  | "refund"
  | "sns_event";
type SupportView =
  | "hub"
  | "error"
  | "feedback"
  | "review"
  | "refund"
  | "sns_event"
  | "detail"
  | "payments";

export interface SupportInquiryRecord {
  id: string;
  type: SupportInquiryType;
  title: string;
  content: string;
  createdAt: string;
  status: string;
  adminReply?: string | null;
  rating?: number;
  marketingAgreed?: boolean;
  contact?: string;
  selectedReportLabels?: string[];
  images?: string[];
}

const SUPPORT_STORAGE_KEY = "sajufact_support_inquiries_v1";

const SNS_EVENT_EXAMPLES = [
  {
    src: "/images/sns-event/example-1-compatibility.jpg",
    shortLabel: "궁합 결과",
    title: "궁합 결과 스토리 예시",
    alt: "궁합 결과 화면과 daltosaju.com 링크 스티커가 포함된 인스타 스토리 인증 예시",
  },
  {
    src: "/images/sns-event/example-2-character-card.jpg",
    shortLabel: "일주 카드",
    title: "일주 캐릭터 카드 스토리 예시",
    alt: "달토사주 일주 캐릭터 카드와 daltosaju.com 링크 스티커가 포함된 인스타 스토리 인증 예시",
  },
  {
    src: "/images/sns-event/example-3-saju-report.jpg",
    shortLabel: "사주 리포트",
    title: "사주 리포트 스토리 예시",
    alt: "990원 사주 결과 화면과 daltosaju.com 링크 스티커가 포함된 인스타 스토리 인증 예시",
  },
] as const;

const TYPE_META: Record<
  SupportInquiryType,
  { label: string; badgeCls: string }
> = {
  error: {
    label: "오류 문의",
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
  },
  feedback: {
    label: "피드백",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
  },
  review: {
    label: "리뷰",
    badgeCls: "bg-violet-50 text-violet-700 border-violet-200",
  },
  refund: {
    label: "환불 요청",
    badgeCls: "bg-sky-50 text-sky-700 border-sky-200",
  },
  sns_event: {
    label: "SNS 인증",
    badgeCls: "bg-[#fff4e8] text-[#c2410c] border-orange-200",
  },
};

function loadInquiries(): SupportInquiryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SUPPORT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SupportInquiryRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveInquiries(list: SupportInquiryRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SUPPORT_STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // ignore storage quota errors
  }
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode failed"));
      img.onload = () => {
        const maxW = 960;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("canvas unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function formatKoreanTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function isDateStringWithin7Days(raw?: string | null): boolean | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let ts = new Date(trimmed).getTime();
  if (Number.isNaN(ts)) {
    const m = trimmed.match(
      /(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.(?:\s*(오전|오후)\s*(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
    );
    if (m) {
      let hour = m[5] ? Number(m[5]) : 0;
      const min = m[6] ? Number(m[6]) : 0;
      const sec = m[7] ? Number(m[7]) : 0;
      if (m[4] === "오후" && hour < 12) hour += 12;
      if (m[4] === "오전" && hour === 12) hour = 0;
      ts = new Date(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3]),
        hour,
        min,
        sec
      ).getTime();
    }
  }
  if (Number.isNaN(ts)) return null;
  const diffDays = (Date.now() - ts) / (24 * 60 * 60 * 1000);
  return diffDays >= -1 && diffDays <= 7;
}

interface ScreenshotUploaderProps {
  images: string[];
  onAddImages: (newUrls: string[]) => void;
  onRemoveImage: (index: number) => void;
}

function ScreenshotUploader({
  images,
  onAddImages,
  onRemoveImage,
}: ScreenshotUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(
      0,
      Math.max(0, 3 - images.length)
    );
    e.target.value = "";
    if (files.length === 0) return;

    const compressed: string[] = [];
    for (const file of files) {
      try {
        compressed.push(await compressImageToDataUrl(file));
      } catch {
        // skip invalid image
      }
    }
    if (compressed.length > 0) {
      onAddImages(compressed);
    }
  };

  return (
    <div className="space-y-2 text-left">
      <div className="flex items-center gap-2 flex-wrap">
        {images.map((src, idx) => (
          <div
            key={`${idx}-${src.slice(0, 24)}`}
            className="relative w-20 h-20 rounded-2xl overflow-hidden border border-violet-200 bg-white shadow-2xs shrink-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- base64 data URL attachment preview */}
            <img
              src={src}
              alt={`첨부 스크린샷 ${idx + 1}`}
              loading="lazy"
              decoding="async"
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => onRemoveImage(idx)}
              aria-label="첨부 이미지 삭제"
              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center hover:bg-slate-900 transition"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}

        {images.length < 3 && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-20 h-20 rounded-2xl border-2 border-dashed border-violet-200 hover:border-violet-400 bg-white/80 hover:bg-violet-50/60 flex flex-col items-center justify-center gap-1 text-slate-500 transition shrink-0"
          >
            <ImagePlus className="w-5 h-5 text-violet-500" />
            <span className="text-[11px] font-bold">사진 {images.length}/3</span>
          </button>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => void handleFilesChange(e)}
          className="hidden"
        />
      </div>
      <p className="text-[11px] text-slate-400">
        스크린샷은 3장까지 붙일 수 있어요. 올릴 때 자동으로 작게 줄여요.
      </p>
    </div>
  );
}

interface SupportCenterModalProps {
  open: boolean;
  initialView?: SupportInitialView;
  defaultPhone?: string;
  walletCoins: number;
  unlockedReportIds: string[];
  onClose: () => void;
  onReviewReward?: () => void;
  onOpenReviewBoard?: () => void;
}

export function SupportCenterModal({
  open,
  initialView = "hub",
  defaultPhone,
  walletCoins,
  unlockedReportIds,
  onClose,
  onReviewReward,
  onOpenReviewBoard,
}: SupportCenterModalProps) {
  const [view, setView] = useState<SupportView>(initialView);
  const [inquiryTab, setInquiryTab] = useState<SupportInquiryType>("error");
  const [reviewRewardPopupOpen, setReviewRewardPopupOpen] = useState(false);
  const [inquiries, setInquiries] = useState<SupportInquiryRecord[]>([]);
  const [recentReports, setRecentReports] = useState<SavedReportRecord[]>([]);
  const [selectedDetail, setSelectedDetail] =
    useState<SupportInquiryRecord | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [inquirySubmitting, setInquirySubmitting] = useState(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedSiteUrl, setCopiedSiteUrl] = useState(false);

  // 오류 문의 상태
  const [reportQuery, setReportQuery] = useState("");
  const [checkedReportIds, setCheckedReportIds] = useState<string[]>([]);
  const [errorText, setErrorText] = useState("");
  const [errorImages, setErrorImages] = useState<string[]>([]);

  // 피드백 상태
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackContact, setFeedbackContact] = useState("");
  const [feedbackImages, setFeedbackImages] = useState<string[]>([]);

  // 인스타 스토리 SNS 인증 이벤트 상태
  const [snsPhone, setSnsPhone] = useState("");
  const [snsNote, setSnsNote] = useState("");
  const [snsImages, setSnsImages] = useState<string[]>([]);
  const [snsSubmitting, setSnsSubmitting] = useState(false);
  const [snsError, setSnsError] = useState<string | null>(null);
  const [snsPreviewIndex, setSnsPreviewIndex] = useState<number | null>(null);

  // 리뷰 남기기 상태
  const [rating, setRating] = useState(5);
  const [reviewBadge, setReviewBadge] = useState("연애·궁합 + 달토 1:1 상담실");
  const [reviewAuthor, setReviewAuthor] = useState("");
  const [reviewText, setReviewText] = useState("");
  const [marketingAgreed, setMarketingAgreed] = useState(false);

  // 환불 요청 상태
  const [serverCharges, setServerCharges] = useState<ServerChargeHistoryItem[]>([]);
  const [serverChargesAuth, setServerChargesAuth] = useState(false);
  const [loadingServerCharges, setLoadingServerCharges] = useState(false);
  const [serverWalletCoins, setServerWalletCoins] = useState<number | null>(null);
  const [chargeHistory, setChargeHistory] = useState<PaymentHistoryRecord[]>([]);
  const [selectedRefundPaymentId, setSelectedRefundPaymentId] = useState<string | null>(null);
  const [refundContact, setRefundContact] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundImages, setRefundImages] = useState<string[]>([]);
  const [todayDatePrefix, setTodayDatePrefix] = useState("");

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (snsPreviewIndex !== null) {
        if (e.key === "Escape") {
          setSnsPreviewIndex(null);
          return;
        }
        if (e.key === "ArrowLeft") {
          setSnsPreviewIndex(
            (prev) =>
              prev === null
                ? null
                : (prev - 1 + SNS_EVENT_EXAMPLES.length) %
                  SNS_EVENT_EXAMPLES.length
          );
          return;
        }
        if (e.key === "ArrowRight") {
          setSnsPreviewIndex(
            (prev) =>
              prev === null ? null : (prev + 1) % SNS_EVENT_EXAMPLES.length
          );
          return;
        }
        return;
      }
      if (e.key !== "Escape") return;
      if (reviewRewardPopupOpen) {
        setReviewRewardPopupOpen(false);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, reviewRewardPopupOpen, snsPreviewIndex, onClose]);

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => {
      const kst = new Date(Date.now() + 9 * 3600000);
      setTodayDatePrefix(
        `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(
          2,
          "0"
        )}-${String(kst.getUTCDate()).padStart(2, "0")}`
      );
      setView(initialView);
      setInquiryTab(initialView === "sns_event" ? "sns_event" : "error");
      setReviewRewardPopupOpen(false);
      setSnsPreviewIndex(null);
      setSnsError(null);
      const seedPhone = (defaultPhone || loadOrderDraft().phone || "").trim();
      if (seedPhone) {
        setSnsPhone((prev) => prev || formatPhoneNumber(seedPhone));
        setFeedbackContact((prev) => prev || formatPhoneNumber(seedPhone));
      }
      const localList = loadInquiries();
      setInquiries(localList);
      const reports = loadLocalArchive();
      setRecentReports(reports);
      setChargeHistory([]);
      setServerCharges([]);
      setServerChargesAuth(false);
      setServerWalletCoins(null);
      setSelectedRefundPaymentId(null);
      setSelectedDetail(null);
      setToastMsg(null);
      setLoadingServerCharges(true);

      // 서버 충전 원장(carrot_charge_intents) 조회 — 로그인 계정의 실제 충전 내역만 표시 (타 계정 로컬 기록 혼선 차단)
      void (async () => {
        try {
          const chargeRes = await fetch("/api/wallet/charges", {
            headers: buildWalletAuthHeaders(),
            credentials: "include",
            cache: "no-store",
          });
          if (!chargeRes.ok) return;
          const chargeData = (await chargeRes.json()) as {
            ok?: boolean;
            authenticated?: boolean;
            walletCoins?: number | null;
            charges?: ServerChargeHistoryItem[];
          };
          if (chargeData.ok) {
            const isAuthed = Boolean(chargeData.authenticated);
            setServerChargesAuth(isAuthed);
            if (!isAuthed) {
              setServerCharges([]);
              setChargeHistory([]);
              setServerWalletCoins(null);
              setSelectedRefundPaymentId(null);
              return;
            }
            if (typeof chargeData.walletCoins === "number") {
              setServerWalletCoins(chargeData.walletCoins);
            }
            const list = Array.isArray(chargeData.charges)
              ? chargeData.charges
              : [];
            setServerCharges(list);
            setChargeHistory([]);
            const firstRefundable =
              list.find(
                (c) =>
                  c.status !== "refunded" &&
                  c.refundPreview.within7Days !== false &&
                  isDateStringWithin7Days(c.completedAt || c.createdAt) !== false
              ) ?? null;
            setSelectedRefundPaymentId(
              firstRefundable ? `srv:${firstRefundable.refCode}` : null
            );
          }
        } catch {
          // keep empty when network fails
        } finally {
          setLoadingServerCharges(false);
        }
      })();

      void (async () => {
        try {
          // 보안 강화: URL에 휴대폰 번호(PII)를 노출하지 않고 HttpOnly OTP 세션 쿠키(또는 주문 토큰)로 본인 문의만 조회
          const latestOrderCode = loadRecentOrderBookmarks()[0]?.orderCode || "";
          const url = latestOrderCode
            ? `/api/inquiries?orderCode=${encodeURIComponent(latestOrderCode)}`
            : "/api/inquiries";
          const res = await fetch(url, {
            headers: buildWalletAuthHeaders(
              latestOrderCode
                ? buildOrderAuthHeaders(latestOrderCode)
                : undefined
            ),
            credentials: "include",
            cache: "no-store",
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            ok: boolean;
            inquiries?: Array<{
              id: string;
              type: SupportInquiryType;
              title: string;
              content: string;
              created_at: string;
              status: string;
              admin_reply?: string | null;
              rating?: number | null;
              images?: string[] | null;
            }>;
          };
          if (!data.ok || !Array.isArray(data.inquiries) || data.inquiries.length === 0) return;

          const serverRecords: SupportInquiryRecord[] = data.inquiries.map((s) => ({
            id: s.id,
            type: s.type,
            title: s.title,
            content: s.content,
            createdAt: s.created_at,
            status: s.status || "접수 완료",
            adminReply: s.admin_reply ?? null,
            rating: s.rating ?? undefined,
            images: s.images ?? undefined,
          }));

          // Merge server records with any local-only records (deduplicated by id)
          const seenIds = new Set<string>();
          const merged: SupportInquiryRecord[] = [];
          for (const s of serverRecords) {
            if (seenIds.has(s.id)) continue;
            seenIds.add(s.id);
            merged.push(s);
          }
          for (const loc of localList) {
            if (seenIds.has(loc.id)) continue;
            const exists = serverRecords.some(
              (s) =>
                s.id === loc.id ||
                (s.title === loc.title &&
                  s.content.split("\n\n[약관 자동 검토:")[0] ===
                    loc.content.split("\n\n[약관 자동 검토:")[0])
            );
            if (!exists) {
              seenIds.add(loc.id);
              merged.push(loc);
            }
          }
          merged.sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
          setInquiries(merged);
          saveInquiries(merged);
        } catch {}
      })();
    });
  }, [open, initialView, defaultPhone]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const handleCopySiteUrl = async () => {
    try {
      await navigator.clipboard.writeText(SNS_EVENT_SITE_URL);
      setCopiedSiteUrl(true);
      showToast(`${SNS_EVENT_DISPLAY_URL} 링크가 복사되었어요!`);
      window.setTimeout(() => setCopiedSiteUrl(false), 2000);
    } catch {
      showToast(`링크를 직접 입력해 주세요: ${SNS_EVENT_DISPLAY_URL}`);
    }
  };

  const handleCopySupportEmail = async () => {
    try {
      await navigator.clipboard.writeText(BUSINESS_INFO.email);
      setCopiedEmail(true);
      showToast(`고객센터 이메일(${BUSINESS_INFO.email})이 복사되었어요.`);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      showToast(`고객센터 이메일: ${BUSINESS_INFO.email}`);
    }
  };

  const isReportUnlocked = (rec: SavedReportRecord): boolean => {
    if (rec.paidPlan) return true;
    const rid = rec.report.id;
    if (rec.report.input.menu === "today") {
      return (
        unlockedReportIds.includes(`unlock_today_${rid}`) ||
        unlockedReportIds.includes(`today_card_${todayDatePrefix}_${rid}`) ||
        unlockedReportIds.includes(`today_card_${rid}`)
      );
    }
    return unlockedReportIds.includes(rid);
  };

  const getReportRowLabel = (rec: SavedReportRecord): string => {
    const menuMeta = MENU_ITEMS.find((m) => m.id === rec.report.input.menu);
    if (rec.report.input.menu === "today") {
      const kst = new Date(rec.savedAt || rec.report.createdAt);
      const y = kst.getFullYear();
      const m = String(kst.getMonth() + 1).padStart(2, "0");
      const d = String(kst.getDate()).padStart(2, "0");
      return `${rec.report.input.name}님 ${y}-${m}-${d}`;
    }
    return `${rec.report.input.name}님 ${menuMeta?.title ?? "사주해설"}`;
  };

  const filteredReports = useMemo(() => {
    const q = reportQuery.trim().toLowerCase();
    if (!q) return recentReports;
    return recentReports.filter((rec) => {
      const menuMeta = MENU_ITEMS.find((m) => m.id === rec.report.input.menu);
      const label = getReportRowLabel(rec).toLowerCase();
      const menuTitle = (menuMeta?.title ?? "").toLowerCase();
      const dateStr = formatKoreanTimestamp(
        rec.savedAt || rec.report.createdAt
      ).toLowerCase();
      return (
        label.includes(q) || menuTitle.includes(q) || dateStr.includes(q)
      );
    });
  }, [recentReports, reportQuery]);

  if (!open) return null;

  const unresolvedInquiryCount = inquiries.filter(
    (i) =>
      i.status !== "답변 완료" &&
      i.status !== "해결 완료" &&
      i.status !== "등록완료" &&
      i.status !== "확인 완료" &&
      i.status !== "지급 완료" &&
      i.status !== "환불 완료" &&
      i.status !== "환불 불가" &&
      i.status !== "처리 완료"
  ).length;
  const errorInquiryCount = inquiries.filter((i) => i.type === "error").length;

  const appendInquiry = async (
    rec: SupportInquiryRecord,
    successNotice: string,
    extraPayload?: { chargeRefCode?: string }
  ): Promise<boolean> => {
    if (inquirySubmitting) return false;
    setInquirySubmitting(true);
    setInquiryError(null);

    try {
      const draftPhone = loadOrderDraft().phone?.trim() || "";
      const latestOrder = loadRecentOrderBookmarks()[0];
      const orderCode = latestOrder?.orderCode || "";
      const userLabel = latestOrder?.userName
        ? `${latestOrder.userName} (비로그인 주문)`
        : "비로그인 고객";

      const postRes = await fetch("/api/inquiries", {
        method: "POST",
        headers: buildWalletAuthHeaders({
          "Content-Type": "application/json",
        }),
        credentials: "include",
        body: JSON.stringify({
          type: rec.type,
          title: rec.title,
          content: rec.content,
          rating: rec.rating,
          marketingAgreed: rec.marketingAgreed,
          contact: rec.contact || draftPhone || undefined,
          orderCode: orderCode || undefined,
          chargeRefCode: extraPayload?.chargeRefCode || undefined,
          userLabel,
          selectedReportLabels: rec.selectedReportLabels,
          images: rec.images,
          remainingCoins: serverWalletCoins ?? walletCoins,
        }),
      });

      const postData = (await postRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        inquiry?: { id?: string; status?: string; created_at?: string };
      };

      if (!postRes.ok || !postData.ok) {
        setInquiryError(
          postData.error ||
            "서버에 접수를 저장하지 못했어요. 잠시 후 다시 시도하거나 이메일로 문의해 주세요."
        );
        return false;
      }

      const savedRec: SupportInquiryRecord = {
        ...rec,
        id: postData.inquiry?.id || rec.id,
        status: postData.inquiry?.status || rec.status,
        createdAt: postData.inquiry?.created_at || rec.createdAt,
      };
      const next = [savedRec, ...inquiries];
      setInquiries(next);
      saveInquiries(next);
      setView("hub");
      showToast(successNotice);
      return true;
    } catch {
      setInquiryError(
        "네트워크 연결이 불안정해 접수에 실패했어요. 인터넷 상태를 확인한 뒤 다시 눌러주세요."
      );
      return false;
    } finally {
      setInquirySubmitting(false);
    }
  };

  const handleSubmitError = async () => {
    const clean = errorText.trim();
    if (!clean || inquirySubmitting) return;
    const selectedLabels = recentReports
      .filter((r) => checkedReportIds.includes(r.report.id))
      .map(getReportRowLabel);

    const ok = await appendInquiry(
      {
        id: `inq-${Date.now()}`,
        type: "error",
        title:
          selectedLabels.length > 0
            ? `[오류] ${selectedLabels[0]}${
                selectedLabels.length > 1 ? ` 외 ${selectedLabels.length - 1}건` : ""
              }`
            : "해설 오류 문의",
        content: clean,
        createdAt: new Date().toISOString(),
        status: "접수 완료",
        selectedReportLabels: selectedLabels,
        images: errorImages,
      },
      "오류 문의가 접수되었어요! 빠르게 확인해 드릴게요."
    );
    if (ok) {
      setCheckedReportIds([]);
      setErrorText("");
      setErrorImages([]);
      setReportQuery("");
    }
  };

  const handleSubmitFeedback = async () => {
    const clean = feedbackText.trim();
    if (!clean || inquirySubmitting) return;
    const cleanContact = feedbackContact.trim();
    const ok = await appendInquiry(
      {
        id: `inq-${Date.now()}`,
        type: "feedback",
        title: clean.length > 26 ? `${clean.slice(0, 26)}…` : clean,
        content: clean,
        createdAt: new Date().toISOString(),
        status: "등록완료",
        contact: cleanContact || undefined,
        images: feedbackImages,
      },
      "소중한 피드백이 달토 팀에 전달되었어요!"
    );
    if (ok) {
      setFeedbackText("");
      setFeedbackImages([]);
    }
  };

  const handleSubmitSnsEvent = async () => {
    const phoneDigits = normalizePhoneDigits(snsPhone);
    if (!isValidKoreanMobileDigits(phoneDigits)) {
      setSnsError("당근을 받으실 휴대폰 번호(010-0000-0000)를 정확히 입력해 주세요.");
      return;
    }
    if (snsImages.length === 0) {
      setSnsError("daltosaju.com 링크가 포함된 인스타 스토리 캡처 이미지를 첨부해 주세요.");
      return;
    }

    setSnsSubmitting(true);
    setSnsError(null);

    const formattedPhone = formatPhoneNumber(phoneDigits);
    const cleanNote = snsNote.trim();
    const contentText = cleanNote
      ? `[인스타 스토리 인증 · ${formattedPhone}]\n${cleanNote}`
      : `[인스타 스토리 인증 · ${formattedPhone}]\ndaltosaju.com 링크가 포함된 인스타 스토리 인증샷을 제출합니다.`;
    const titleText = `[인스타 스토리 인증] ${formattedPhone}`;

    try {
      const latestOrder = loadRecentOrderBookmarks()[0];
      const userLabel = latestOrder?.userName
        ? `${latestOrder.userName} (SNS 이벤트)`
        : "인스타 스토리 이벤트 참여자";

      const postRes = await fetch("/api/inquiries", {
        method: "POST",
        headers: buildWalletAuthHeaders({
          "Content-Type": "application/json",
        }),
        credentials: "include",
        body: JSON.stringify({
          type: "sns_event",
          title: titleText,
          content: contentText,
          contact: formattedPhone,
          userLabel,
          images: snsImages,
          remainingCoins: serverWalletCoins ?? walletCoins,
        }),
      });

      const postData = (await postRes.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        inquiry?: { id?: string; status?: string; created_at?: string };
      };

      if (!postRes.ok || !postData.ok) {
        setSnsError(
          postData.error || "인증 접수 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요."
        );
        return;
      }

      const savedRec: SupportInquiryRecord = {
        id: postData.inquiry?.id || `inq-${Date.now()}`,
        type: "sns_event",
        title: titleText,
        content: contentText,
        createdAt: postData.inquiry?.created_at || new Date().toISOString(),
        status: postData.inquiry?.status || "접수 완료",
        contact: formattedPhone,
        images: snsImages,
      };
      const next = [savedRec, ...inquiries];
      setInquiries(next);
      saveInquiries(next);
      setSnsNote("");
      setSnsImages([]);
      setInquiryTab("sns_event");
      setView("hub");
      showToast(
        `인스타 스토리 인증이 접수되었어요! 확인 후 당근 ${SNS_EVENT_REWARD_COINS}개를 지급해 드릴게요 🥕`
      );
    } catch {
      setSnsError("네트워크 연결이 불안정해요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSnsSubmitting(false);
    }
  };

  const handleSubmitReview = async () => {
    if (inquirySubmitting) return;
    const clean = reviewText.trim();
    const cleanAuthor = reviewAuthor.trim();
    const cleanBadge = reviewBadge.trim() || "달토사주 이용자 후기";
    const ok = await appendInquiry(
      {
        id: `inq-${Date.now()}`,
        type: "review",
        title: cleanAuthor ? `${cleanAuthor} (${rating}점)` : `별점 ${rating}점 리뷰`,
        content: clean || `별점 ${rating}점 / 5점으로 평가해 주셨습니다.`,
        createdAt: new Date().toISOString(),
        status: "등록완료",
        rating,
        selectedReportLabels: [cleanBadge],
        marketingAgreed,
      },
      "소중한 리뷰 감사합니다! 🐇💛"
    );
    if (ok) {
      setRating(5);
      setReviewAuthor("");
      setReviewText("");
      setMarketingAgreed(false);
    }
    void onReviewReward;
  };

  const handleSubmitRefund = async () => {
    const cleanReason = refundReason.trim();
    const cleanContact = refundContact.trim();
    if (!cleanReason || inquirySubmitting) return;

    const selectedServerCharge = selectedRefundPaymentId?.startsWith("srv:")
      ? serverCharges.find(
          (c) => `srv:${c.refCode}` === selectedRefundPaymentId
        ) ?? null
      : null;

    const selectedPayment = !selectedServerCharge
      ? chargeHistory.find((p) => p.id === selectedRefundPaymentId)
      : null;

    const paymentSummary = selectedServerCharge
      ? `[선택한 결제건] ${formatKoreanTimestamp(selectedServerCharge.completedAt || selectedServerCharge.createdAt)} · ${selectedServerCharge.packName} (+${selectedServerCharge.creditedCoins}당근) · ${selectedServerCharge.paidAmount.toLocaleString("ko-KR")}원 · 참조번호 ${selectedServerCharge.refCode}${
          selectedServerCharge.refundedAmount > 0
            ? ` (기환불 ${selectedServerCharge.refundedAmount.toLocaleString("ko-KR")}원)`
            : ""
        }\n\n`
      : selectedPayment
        ? `[선택한 결제건] ${selectedPayment.createdAt} · ${selectedPayment.title} (${selectedPayment.amountText}) · ${selectedPayment.detail}\n\n`
        : "";

    const refundTitle = selectedServerCharge
      ? `당근 환불 요청 (${selectedServerCharge.packName} · ${selectedServerCharge.paidAmount.toLocaleString("ko-KR")}원)`
      : selectedPayment
        ? `당근 환불 요청 (${selectedPayment.title} · ${selectedPayment.amountText})`
        : `당근 환불 요청 (현재 보유 ${serverWalletCoins ?? walletCoins}개)`;

    const ok = await appendInquiry(
      {
        id: `inq-${Date.now()}`,
        type: "refund",
        title: refundTitle,
        content: `${paymentSummary}${cleanReason}`,
        contact: cleanContact || undefined,
        createdAt: new Date().toISOString(),
        status: "접수 완료",
        images: refundImages,
      },
      "환불 요청이 접수되었어요. 내 문의 내역에서 처리 상태를 바로 확인하실 수 있어요.",
      selectedServerCharge
        ? { chargeRefCode: selectedServerCharge.refCode }
        : undefined
    );
    if (ok) {
      setRefundContact("");
      setRefundReason("");
      setRefundImages([]);
    }
  };

  const viewTitleMap: Record<SupportView, string> = {
    hub: "문의하기",
    error: "오류 문의",
    feedback: "피드백",
    review: "리뷰 남기기",
    refund: "환불 요청",
    sns_event: "인스타 스토리 인증",
    detail: "문의 상세 내역",
    payments: "결제 내역 · 환불 현황",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-violet-950/35 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 28, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] h-[92vh] sm:h-[85vh] rounded-t-[30px] sm:rounded-[30px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] shadow-[0_24px_60px_rgba(42,29,79,0.22)] border border-[#e9dff2] flex flex-col overflow-hidden"
      >
        {/* 상단 헤더 */}
        <div className="bg-[#fffcf9]/90 border-b border-[#e9dff2] px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
          <div className="w-8 flex items-center justify-start">
            {view !== "hub" && (
              <button
                type="button"
                onClick={() => {
                  setInquiryError(null);
                  setView("hub");
                }}
                aria-label="뒤로 가기"
                className="p-1.5 rounded-full hover:bg-violet-50 text-slate-700 transition"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
          </div>
          <h3 className="font-serif text-base font-black text-slate-900">
            {viewTitleMap[view]}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-full hover:bg-violet-50 flex items-center justify-center text-slate-500 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {toastMsg && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 py-2 text-xs font-extrabold text-emerald-800 flex items-center justify-center gap-1.5 shrink-0">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {inquiryError && (
          <div className="bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs font-extrabold text-rose-700 flex items-center justify-center gap-1.5 shrink-0 text-center break-keep">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{inquiryError}</span>
          </div>
        )}

        {/* 본문 스크롤 */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {view === "hub" && (
            <div className="divide-y divide-violet-100/80">
              <div className="bg-gradient-to-r from-[#fff3d6] via-[#ffe9df] to-[#fce7f3] px-4 py-4 text-center border-b border-amber-200/70">
                <p className="text-sm font-black text-slate-800">
                  문의 유형을 선택해주세요
                </p>
              </div>

              {(
                [
                  {
                    id: "sns_event" as const,
                    icon: Gift,
                    iconCls: "text-[#c2410c]",
                    title: `인스타 스토리 인증 (🥕 ${SNS_EVENT_REWARD_COINS}개 무료)`,
                    sub: `결과 화면 + daltosaju.com 링크 올리고 당근 ${SNS_EVENT_REWARD_COINS}개 받기 (1인 1회)`,
                  },
                  {
                    id: "error" as const,
                    icon: AlertTriangle,
                    iconCls: "text-amber-600",
                    title: "오류 문의",
                    sub: "해설이 나오지 않나요?",
                  },
                  {
                    id: "feedback" as const,
                    icon: MessageSquare,
                    iconCls: "text-violet-600",
                    title: "피드백 보내기",
                    sub: "서비스 개선 의견이 있으신가요?",
                  },
                  {
                    id: "review" as const,
                    icon: Star,
                    iconCls: "text-amber-500",
                    title: "리뷰 남기기 (첫 1회 🥕 1개)",
                    sub: "비공개 후기 게시판에서 당근 1개를 받아보세요.",
                  },
                  {
                    id: "refund" as const,
                    icon: RefreshCw,
                    iconCls: "text-rose-500",
                    title: "환불 요청",
                    sub: "당근 환불을 원하시나요?",
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === "review" && onOpenReviewBoard) {
                        onClose();
                        onOpenReviewBoard();
                        return;
                      }
                      setView(item.id);
                    }}
                    className="w-full px-5 py-4 bg-white hover:bg-[#fdfaff] transition flex items-center justify-between gap-3 text-left"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon className={`w-5 h-5 shrink-0 ${item.iconCls}`} />
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-sm font-black text-slate-900">
                          {item.title}
                        </p>
                        <p className="text-xs text-slate-500">{item.sub}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}

              <div className="bg-gradient-to-br from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] px-4 py-4 space-y-2.5 text-left">
                <div className="space-y-1">
                  <p className="text-[10.5px] font-extrabold tracking-wide text-[#5c489b]">
                    이메일 고객센터 · {BUSINESS_INFO.companyName}
                  </p>
                  <p className="text-xs font-black text-[#261e3c]">
                    이메일로도 편하게 문의해 주세요
                  </p>
                  <p className="text-[11px] text-slate-600 leading-relaxed break-keep">
                    결제·주문 확인, 휴대폰 번호 변경, 환불 등 정확한 기록 기반 처리를 위해{" "}
                    <strong className="text-[#261e3c]">1:1 문의 및 이메일 고객센터</strong>로
                    안내해 드리고 있어요.
                  </p>
                  <p className="text-[10.5px] text-slate-500">
                    {BUSINESS_INFO.supportHours}
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  <a
                    href={BUSINESS_INFO.emailInquiryHref}
                    className="w-full py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white text-xs font-extrabold shadow-xs transition flex items-center justify-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 shrink-0" />
                    <span>이메일로 문의하기 · {BUSINESS_INFO.email}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopySupportEmail()}
                    className="w-full py-2 px-3 rounded-xl bg-white/90 hover:bg-violet-50 border border-violet-200/90 text-[#4c3787] text-[11.5px] font-bold transition flex items-center justify-center gap-1.5"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>이메일 주소 복사 완료! ({BUSINESS_INFO.email})</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#5c489b] shrink-0" />
                        <span>이메일 주소 복사하기</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-4 py-3 text-center text-white flex items-center justify-center gap-1.5">
                <p className="text-sm font-black">내 문의 내역</p>
                {unresolvedInquiryCount > 0 && (
                  <span className="rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-black text-white">
                    {unresolvedInquiryCount}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-5 gap-1 bg-violet-50/90 p-1.5 border-b border-violet-100/70">
                {(
                  [
                    { id: "sns_event", label: "SNS인증" },
                    { id: "error", label: "오류" },
                    { id: "feedback", label: "피드백" },
                    { id: "review", label: "리뷰" },
                    { id: "refund", label: "환불" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setInquiryTab(tab.id)}
                    className={`py-1.5 rounded-xl text-[10.5px] font-black transition ${
                      inquiryTab === tab.id
                        ? "bg-white text-violet-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="bg-white/90 px-4 py-2 text-center border-b border-violet-100/70">
                <p className="text-[11px] text-slate-500">
                  클릭하시면 상세 내용을 보실 수 있습니다.
                </p>
              </div>

              {(() => {
                const filteredInquiries = inquiries.filter(
                  (inq) => inq.type === inquiryTab
                );
                if (filteredInquiries.length === 0) {
                  return (
                    <div className="py-14 px-4 text-center bg-white/60">
                      <p className="text-xs font-semibold text-slate-400">
                        아직 해당 내역이 없습니다.
                      </p>
                    </div>
                  );
                }
                return (
                <div className="divide-y divide-violet-100/70 bg-white">
                  {filteredInquiries.map((inq) => {
                    const meta = TYPE_META[inq.type];
                    return (
                      <button
                        key={inq.id}
                        type="button"
                        onClick={() => {
                          setSelectedDetail(inq);
                          setView("detail");
                        }}
                        className="w-full px-4 py-3.5 hover:bg-violet-50/50 transition flex items-center justify-between gap-3 text-left"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-extrabold ${meta.badgeCls}`}
                            >
                              {meta.label}
                            </span>
                            <span className="text-[10.5px] text-slate-400">
                              {formatKoreanTimestamp(inq.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs sm:text-[13px] font-bold text-slate-900 truncate">
                            {inq.title}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                            inq.status === "답변 완료"
                              ? "bg-slate-100 border-slate-300 text-slate-500"
                              : inq.status === "환불 불가"
                                ? "bg-slate-100 border-slate-300 text-slate-600"
                                : inq.status === "접수 완료"
                                  ? "bg-rose-50 border-rose-200 text-rose-600"
                                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
                          }`}
                        >
                          {inq.status}
                        </span>
                      </button>
                    );
                  })}
                </div>
                );
              })()}
            </div>
          )}

          {view === "error" && (
            <div className="space-y-0">
              {/* 전체 / 오류 카운트 요약 */}
              <div className="grid grid-cols-2 divide-x divide-violet-100 bg-white border-b border-violet-100">
                <div className="py-4 text-center space-y-1">
                  <span className="text-xs font-bold text-slate-500 block">
                    전체
                  </span>
                  <strong className="text-xl font-black text-slate-900">
                    {recentReports.length}
                  </strong>
                </div>
                <div className="py-4 text-center space-y-1">
                  <span className="text-xs font-bold text-slate-500 block">
                    오류
                  </span>
                  <strong className="text-xl font-black text-rose-500">
                    {errorInquiryCount}
                  </strong>
                </div>
              </div>

              {/* 최근 이용한 해설 */}
              <div className="bg-white p-4 space-y-3 border-b border-violet-100 text-left">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-slate-900">
                      최근 이용한 해설
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {filteredReports.length}건 표시
                    </p>
                  </div>
                  <span className="rounded-lg border border-violet-200 bg-violet-50/60 px-2.5 py-1 text-[11px] font-extrabold text-violet-700">
                    최근 {Math.min(recentReports.length, 20)}건
                  </span>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reportQuery}
                    onChange={(e) => setReportQuery(e.target.value)}
                    placeholder="이름, 해설 유형, 날짜 검색"
                    className="w-full rounded-xl bg-[#fdfaff] border border-violet-200/80 pl-9 pr-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-violet-400"
                  />
                </div>

                <div className="divide-y divide-violet-100/70 max-h-52 overflow-y-auto rounded-2xl border border-violet-100 bg-white">
                  {filteredReports.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      최근 이용한 해설 기록이 없습니다.
                    </p>
                  ) : (
                    filteredReports.slice(0, 20).map((rec) => {
                      const checked = checkedReportIds.includes(rec.report.id);
                      const unlocked = isReportUnlocked(rec);
                      const isToday = rec.report.input.menu === "today";
                      return (
                        <label
                          key={rec.report.id}
                          className="flex items-center justify-between gap-2.5 px-3 py-2.5 hover:bg-violet-50/40 cursor-pointer transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setCheckedReportIds((prev) =>
                                  prev.includes(rec.report.id)
                                    ? prev.filter((id) => id !== rec.report.id)
                                    : [...prev, rec.report.id]
                                )
                              }
                              className="w-4 h-4 rounded accent-[#5c489b] shrink-0"
                            />
                            <span
                              className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-extrabold border ${
                                isToday
                                  ? "bg-sky-50 text-sky-600 border-sky-200"
                                  : "bg-violet-50 text-violet-700 border-violet-200"
                              }`}
                            >
                              {isToday ? "일일 운세" : "사주"}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-black text-slate-900 truncate">
                                {getReportRowLabel(rec)}
                              </p>
                              <p className="text-[10.5px] text-slate-400">
                                {formatKoreanTimestamp(
                                  rec.savedAt || rec.report.createdAt
                                )}
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-md px-2 py-0.5 text-[10.5px] font-extrabold border ${
                              unlocked
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-50 text-slate-500 border-slate-200"
                            }`}
                          >
                            {unlocked ? "정상" : "미구매"}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* 상세 설명 + 이미지 + 제출 */}
              <div className="bg-white p-4 space-y-3 text-left">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black text-slate-900">
                    상세 설명
                  </span>
                  <span className="text-xs font-bold text-rose-500">(필수)</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={300}
                  value={errorText}
                  onChange={(e) => setErrorText(e.target.value)}
                  placeholder="어떤 오류가 발생했는지 적어주시면 빠르게 처리해드리겠습니다."
                  className="w-full rounded-2xl bg-[#fdfaff] border border-violet-200/80 p-3.5 text-xs sm:text-[13px] text-slate-900 leading-relaxed outline-none focus:border-violet-400 resize-none"
                />
                <p className="text-right text-[11px] font-semibold text-slate-400">
                  {errorText.length}/300
                </p>

                <ScreenshotUploader
                  images={errorImages}
                  onAddImages={(urls) =>
                    setErrorImages((prev) => [...prev, ...urls].slice(0, 3))
                  }
                  onRemoveImage={(idx) =>
                    setErrorImages((prev) => prev.filter((_, i) => i !== idx))
                  }
                />

                <button
                  type="button"
                  disabled={!errorText.trim() || inquirySubmitting}
                  onClick={() => void handleSubmitError()}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#f6c445] via-[#f59e0b] to-[#f97316] hover:brightness-105 text-slate-900 font-black text-sm shadow-md transition disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {inquirySubmitting ? "접수 중..." : "제출하기"}
                </button>
              </div>
            </div>
          )}

          {view === "sns_event" && (
            <div className="space-y-4">
              <div className="moonlight-atelier-bg px-4 py-4 text-center border-b border-violet-300/20 space-y-1 text-white">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-amber-200/40 px-2.5 py-0.5 text-[10.5px] font-extrabold text-[#f7d78c]">
                  🥕 계정(휴대폰 번호)당 1회 한정
                </span>
                <p className="font-serif text-sm sm:text-[15px] font-black text-white break-keep text-balance">
                  인스타 스토리 인증하면 당근 {SNS_EVENT_REWARD_COINS}개 무료 지급!
                </p>
                <p className="text-[11.5px] font-medium text-violet-100/90 break-keep text-balance">
                  사주·궁합 결과 화면과 <strong className="text-[#f7d78c]">{SNS_EVENT_DISPLAY_URL}</strong> 링크 스티커를 함께 올려주세요.
                </p>
              </div>

              <div className="px-4 pb-5 space-y-4 text-left">
                {/* 3단계 참여 안내 + daltosaju.com 원클릭 복사 */}
                <div className="glass-card rounded-2xl p-3.5 space-y-2.5 border border-orange-200/70">
                  <p className="text-xs font-black text-[#261e3c]">
                    ✨ 30초 참여 방법
                  </p>
                  <ol className="space-y-1.5 text-[11.5px] text-[#4c435e] leading-relaxed break-keep">
                    <li>
                      <strong className="text-[#4e3a8f]">1.</strong> 달토사주 결과 화면(사주·신년운세·궁합 등)을 캡처해 주세요.
                    </li>
                    <li>
                      <strong className="text-[#4e3a8f]">2.</strong> 인스타 스토리에{" "}
                      <strong className="text-[#c2410c]">{SNS_EVENT_DISPLAY_URL}</strong> 링크 스티커를 붙여 업로드해 주세요.
                    </li>
                    <li>
                      <strong className="text-[#4e3a8f]">3.</strong> 올린 스토리 캡처와 당근 받을 휴대폰 번호를 아래에 제출해 주세요!
                    </li>
                  </ol>
                  <button
                    type="button"
                    onClick={() => void handleCopySiteUrl()}
                    className="w-full py-2 px-3 rounded-xl bg-[#fff4e8] hover:bg-orange-100/80 border border-orange-200/90 text-[#c2410c] text-xs font-extrabold transition flex items-center justify-center gap-1.5"
                  >
                    {copiedSiteUrl ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{SNS_EVENT_DISPLAY_URL} 복사 완료! 스토리 링크에 붙여넣으세요</span>
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{SNS_EVENT_DISPLAY_URL} 링크 복사하기</span>
                      </>
                    )}
                  </button>
                </div>

                {/* 인스타 스토리 인증 예시 3종 (한 줄 축소 썸네일 + 터치/클릭 확대) */}
                <div className="glass-card rounded-2xl p-3.5 space-y-2.5 border border-violet-200/70">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-black text-[#261e3c]">
                      📸 인증 스토리 예시
                    </p>
                    <span className="text-[10.5px] font-semibold text-[#6a5f7d]">
                      터치하면 크게 볼 수 있어요
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {SNS_EVENT_EXAMPLES.map((example, idx) => (
                      <button
                        key={example.src}
                        type="button"
                        onClick={() => setSnsPreviewIndex(idx)}
                        aria-label={`${example.title} 크게 보기`}
                        className="group relative overflow-hidden rounded-xl border border-violet-200/80 bg-[#f8f1fb] shadow-2xs transition hover:border-violet-400 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-violet-400"
                      >
                        <div className="aspect-[2/3] w-full overflow-hidden">
                          <img
                            src={example.src}
                            alt={example.alt}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover object-top transition duration-200 group-hover:scale-105"
                          />
                        </div>
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
                        >
                          <ZoomIn className="h-3 w-3" />
                        </span>
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-1.5 pt-4 pb-1.5 text-center">
                          <span className="block truncate text-[10px] font-bold text-white">
                            예시 {idx + 1} · {example.shortLabel}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 휴대폰 번호 입력 (필수) */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="sns-event-phone-input"
                    className="block text-xs font-black text-[#261e3c]"
                  >
                    당근 받으실 휴대폰 번호 <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="sns-event-phone-input"
                    type="tel"
                    inputMode="tel"
                    value={snsPhone}
                    onChange={(e) => {
                      setSnsPhone(e.target.value);
                      if (snsError) setSnsError(null);
                    }}
                    placeholder="010-1234-5678"
                    className="w-full rounded-2xl bg-white border border-violet-200/80 px-3.5 py-3 text-xs sm:text-[13px] font-semibold text-slate-900 outline-none focus:border-violet-500 shadow-2xs"
                  />
                  <p className="text-[11px] text-[#6a5f7d]">
                    입력하신 번호의 달토 당근 지갑으로 지급되며, 번호당 1회만 참여할 수 있어요.
                  </p>
                </div>

                {/* 스토리 캡처 첨부 (필수) */}
                <div className="space-y-1.5">
                  <p className="text-xs font-black text-[#261e3c]">
                    인스타 스토리 캡처 이미지 <span className="text-rose-600">*</span>
                  </p>
                  <ScreenshotUploader
                    images={snsImages}
                    onAddImages={(urls) => {
                      setSnsImages((prev) => [...prev, ...urls].slice(0, 3));
                      if (snsError) setSnsError(null);
                    }}
                    onRemoveImage={(idx) =>
                      setSnsImages((prev) => prev.filter((_, i) => i !== idx))
                    }
                  />
                </div>

                {/* 선택 메모 / 인스타 아이디 */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="sns-event-note-input"
                    className="block text-xs font-black text-[#261e3c]"
                  >
                    인스타 아이디 또는 짧은 한마디{" "}
                    <span className="text-[#6a5f7d] font-semibold">(선택)</span>
                  </label>
                  <textarea
                    id="sns-event-note-input"
                    rows={2}
                    maxLength={250}
                    value={snsNote}
                    onChange={(e) => setSnsNote(e.target.value)}
                    placeholder="예) @my_insta / 궁합 결과 재밌어서 스토리 올렸어요!"
                    className="w-full rounded-2xl bg-white border border-violet-200/80 p-3 text-xs sm:text-[13px] text-slate-900 leading-relaxed outline-none focus:border-violet-500 resize-none shadow-2xs"
                  />
                </div>

                {snsError && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 leading-relaxed break-keep">
                    {snsError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={snsSubmitting}
                  onClick={() => void handleSubmitSnsEvent()}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white font-black text-sm shadow-md transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {snsSubmitting
                    ? "인증 접수 중..."
                    : `인스타 스토리 인증하고 당근 ${SNS_EVENT_REWARD_COINS}개 신청하기`}
                </button>

                <p className="text-[10.5px] text-center text-[#6a5f7d] leading-relaxed break-keep">
                  확인 후 영업일 기준 24시간 내 지갑에 지급됩니다. 무상 프로모션 당근은 환불 대상에서 제외되며, 링크 미포함·삭제된 스토리는 지급이 제한될 수 있어요.
                </p>
              </div>
            </div>
          )}

          {view === "feedback" && (
            <div className="space-y-4">
              <div className="bg-gradient-to-r from-[#fff3d6] via-[#ffe9df] to-[#fce7f3] px-4 py-4 text-center border-b border-amber-200/70 space-y-0.5">
                <p className="text-xs sm:text-[13px] font-black text-slate-800 break-keep text-balance">
                  달토사주에게 전하고 싶은 의견이 있나요?
                </p>
                <p className="text-xs font-semibold text-slate-600 break-keep text-balance">
                  더 좋은 서비스를 만들기 위해 소중한 의견을 들려주세요.
                </p>
              </div>

              <div className="px-4 pb-5 space-y-4 text-left">
                <textarea
                  rows={5}
                  maxLength={500}
                  value={feedbackText}
                  onChange={(e) => setFeedbackText(e.target.value)}
                  placeholder="예) 재회운을 추가해주세요!"
                  className="w-full rounded-2xl bg-white border border-violet-200/80 p-3.5 text-xs sm:text-[13px] text-slate-900 leading-relaxed outline-none focus:border-violet-400 resize-none shadow-2xs"
                />

                <div className="space-y-1">
                  <label
                    htmlFor="feedback-contact-input"
                    className="block text-[11.5px] font-bold text-[#4c435e]"
                  >
                    연락처 (휴대폰 번호 · 이벤트/답변 확인용, 선택)
                  </label>
                  <input
                    id="feedback-contact-input"
                    type="tel"
                    inputMode="tel"
                    value={feedbackContact}
                    onChange={(e) => setFeedbackContact(e.target.value)}
                    placeholder="010-1234-5678"
                    className="w-full rounded-2xl bg-white border border-violet-200/80 px-3.5 py-2.5 text-xs sm:text-[13px] text-slate-900 outline-none focus:border-violet-400 shadow-2xs"
                  />
                </div>

                <ScreenshotUploader
                  images={feedbackImages}
                  onAddImages={(urls) =>
                    setFeedbackImages((prev) => [...prev, ...urls].slice(0, 3))
                  }
                  onRemoveImage={(idx) =>
                    setFeedbackImages((prev) => prev.filter((_, i) => i !== idx))
                  }
                />

                <button
                  type="button"
                  disabled={!feedbackText.trim() || inquirySubmitting}
                  onClick={() => void handleSubmitFeedback()}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#f6c445] via-[#f59e0b] to-[#f97316] hover:brightness-105 text-slate-900 font-black text-sm shadow-md transition disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {inquirySubmitting ? "전송 중..." : "피드백 보내기"}
                </button>
              </div>
            </div>
          )}

          {view === "review" && (
            <div className="space-y-4">
              <div className="bg-gradient-to-r from-[#fff3d6] via-[#ffe9df] to-[#fce7f3] px-4 py-4 text-center border-b border-amber-200/70 space-y-0.5">
                <p className="text-xs sm:text-[13px] font-black text-slate-800 break-keep text-balance">
                  달토사주를 이용해보신 느낌은 어떠셨나요?
                </p>
                <p className="text-xs font-semibold text-slate-600 break-keep text-balance">
                  여러분의 솔직한 리뷰는 더 좋은 달토사주를 만드는 데 큰 힘이 됩니다.
                </p>
              </div>

              <div className="px-4 pb-5 space-y-4 text-left">
                {/* 별점 평가 */}
                <div className="rounded-2xl bg-white border border-violet-100 p-4 text-center space-y-2.5 shadow-2xs">
                  <p className="text-sm font-black text-slate-900">별점 평가</p>
                  <div className="flex items-center justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((starVal) => {
                      const active = starVal <= rating;
                      return (
                        <button
                          key={starVal}
                          type="button"
                          onClick={() => setRating(starVal)}
                          aria-label={`${starVal}점`}
                          className="p-0.5 transition hover:scale-110 active:scale-95"
                        >
                          <Star
                            className={`w-8 h-8 ${
                              active
                                ? "fill-amber-400 text-amber-400"
                                : "text-slate-200"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs font-semibold text-slate-500">
                    {rating}점 / 5점
                  </p>
                </div>

                {/* 이용한 서비스 태그 */}
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-slate-900 block">
                    이용한 서비스 태그
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "연애·궁합 + 달토 1:1 상담실",
                      "계약·이직 길일 택일",
                      "내 사주 원국 + 4:5 피드",
                      "달토 사주 카드 9:16",
                    ].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setReviewBadge(tag)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition ${
                          reviewBadge === tag
                            ? "bg-amber-100 border-amber-400 text-amber-900"
                            : "bg-white border-violet-200 text-slate-600 hover:bg-violet-50"
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 작성자 표기 */}
                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900 block">
                    표시될 작성자 정보{" "}
                    <span className="text-slate-400 font-normal">(선택)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={reviewAuthor}
                    onChange={(e) => setReviewAuthor(e.target.value)}
                    placeholder="예: 이*은 · 26세 프리랜서"
                    className="w-full rounded-xl bg-white border border-violet-200/80 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-violet-400"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-black text-slate-900">
                      리뷰 내용
                    </span>
                    <span className="text-xs font-semibold text-slate-400">
                      (선택)
                    </span>
                  </div>
                  <textarea
                    rows={4}
                    maxLength={400}
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="서비스 이용 경험을 자유롭게 적어주세요 😊"
                    className="w-full rounded-2xl bg-white border border-violet-200/80 p-3.5 text-xs sm:text-[13px] text-slate-900 leading-relaxed outline-none focus:border-violet-400 resize-none shadow-2xs"
                  />
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={marketingAgreed}
                    onChange={(e) => setMarketingAgreed(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#5c489b] shrink-0"
                  />
                  <span className="text-xs text-slate-600 leading-relaxed break-keep">
                    <strong className="text-[#5c489b]">[선택]</strong> 작성한
                    리뷰 내용이{" "}
                    <strong className="underline text-slate-800">
                      서비스 소개 및 마케팅에 활용
                    </strong>
                    되는 것에 동의합니다.
                    <br />
                    <span className="text-[11px] text-slate-400">
                      (동의하지 않으셔도 리뷰를 등록할 수 있으며, 작성하신 내용 외 개인정보는 공개되지 않습니다.)
                    </span>
                  </span>
                </label>

                <button
                  type="button"
                  disabled={inquirySubmitting}
                  onClick={() => void handleSubmitReview()}
                  className="w-full py-3.5 rounded-full font-black text-sm transition bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white shadow-md disabled:opacity-45"
                >
                  {inquirySubmitting ? "등록 중..." : "리뷰 등록하기"}
                </button>
              </div>
            </div>
          )}

          {view === "refund" && (() => {
            const effectiveCoins = serverWalletCoins ?? walletCoins;
            const selectedServerCharge = selectedRefundPaymentId?.startsWith("srv:")
              ? serverCharges.find(
                  (c) => `srv:${c.refCode}` === selectedRefundPaymentId
                ) ?? null
              : null;
            const selectedLocalCharge =
              !selectedServerCharge && selectedRefundPaymentId
                ? chargeHistory.find((p) => p.id === selectedRefundPaymentId) ?? null
                : null;

            const hasAnyCharges =
              serverCharges.length > 0 || chargeHistory.length > 0;
            const selectableServerCount = serverCharges.filter(
              (c) =>
                c.status !== "refunded" &&
                c.refundPreview.within7Days !== false &&
                isDateStringWithin7Days(c.completedAt || c.createdAt) !== false
            ).length;
            const selectableLocalCount = chargeHistory.filter(
              (c) => isDateStringWithin7Days(c.createdAt) !== false
            ).length;
            const hasSelectableCharge =
              serverCharges.length > 0
                ? selectableServerCount > 0
                : selectableLocalCount > 0;
            const isSelectionBlockedByExpiry =
              hasAnyCharges && !hasSelectableCharge;
            const hasActiveSelection = Boolean(
              selectedServerCharge || selectedLocalCharge
            );
            const canSubmitRefund =
              Boolean(refundReason.trim()) &&
              !isSelectionBlockedByExpiry &&
              (!hasAnyCharges || hasActiveSelection);

            return (
            <div className="space-y-4">
              {/* 사주아이식 한눈에 보는 환불 체크리스트 (달토사주 약관 제5조·제6조 기준) */}
              <div className="bg-gradient-to-r from-[#fff3d6] via-[#ffe9df] to-[#fce7f3] px-4 py-4 border-b border-amber-200/70 space-y-2 text-left">
                <p className="text-xs sm:text-[13px] font-black text-[#261e3c]">
                  환불 전 꼭 확인해 주세요
                </p>
                <ul className="space-y-1.5 text-[11.5px] font-semibold text-[#4c435e] leading-snug break-keep">
                  <li className="flex items-start gap-1.5">
                    <span className="shrink-0">✅</span>
                    <span>
                      <strong className="underline decoration-amber-500/80 text-[#261e3c]">
                        결제 후 7일 이내
                      </strong>
                      ,{" "}
                      <strong className="underline decoration-amber-500/80 text-[#261e3c]">
                        사용하지 않은 유료 당근
                      </strong>
                      만 환불 가능합니다.
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="shrink-0">❌</span>
                    <span>
                      무료·이벤트·보너스 당근 및 이미 열람한{" "}
                      <strong className="text-[#261e3c]">디지털 콘텐츠 사용분</strong>은
                      환불이 불가합니다.
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="shrink-0">⏰</span>
                    <span>
                      결제일로부터{" "}
                      <strong className="underline decoration-rose-400/80 text-rose-700">
                        7일이 경과한 결제건
                      </strong>
                      은 청약철회 기간 만료로 환불이 제한됩니다.
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="shrink-0">➗</span>
                    <span>
                      7일 이내 <strong className="text-[#261e3c]">일부 사용</strong> 시
                      유료 당근이 우선 차감되며, 잔여 유료 당근만 약관 기준(기준 미만
                      사용 시 10% 공제)으로 부분 환불됩니다.
                    </span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="shrink-0">🥕</span>
                    <span>
                      환불 승인 시 구매하신 당근(보너스 포함)은 지갑에서 자동 차감됩니다.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="px-4 pb-5 space-y-3.5 text-left">
                <div className="rounded-2xl bg-[#fff7ef] border border-orange-200/80 px-3.5 py-2.5 flex items-center justify-between text-xs font-extrabold">
                  <span className="text-orange-900">현재 보유 당근</span>
                  <span className="text-orange-600 font-black">
                    🥕 {effectiveCoins}개
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-black text-slate-900 block">
                      환불할 결제건 선택
                    </label>
                    {serverChargesAuth && (
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                        서버 결제내역 연동됨
                      </span>
                    )}
                  </div>

                  {loadingServerCharges && serverCharges.length === 0 && chargeHistory.length === 0 ? (
                    <div className="rounded-xl bg-white border border-violet-200/80 px-3.5 py-3 text-xs text-slate-400 text-center">
                      결제 내역을 불러오는 중이에요...
                    </div>
                  ) : serverCharges.length > 0 ? (
                    <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5">
                      {serverCharges.map((item) => {
                        const key = `srv:${item.refCode}`;
                        const isSelected = selectedRefundPaymentId === key;
                        const isFullyRefunded = item.status === "refunded";
                        const isPartialRefunded = item.status === "partial_refunded";
                        const isExpired7d =
                          item.refundPreview.within7Days === false ||
                          isDateStringWithin7Days(item.completedAt || item.createdAt) ===
                            false;
                        const isDisabled = isFullyRefunded || isExpired7d;
                        return (
                          <button
                            key={key}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => setSelectedRefundPaymentId(key)}
                            className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition flex items-center justify-between gap-2 ${
                              isDisabled
                                ? "bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed"
                                : isSelected
                                  ? "bg-violet-50 border-violet-400 ring-1 ring-violet-300"
                                  : "bg-white border-violet-200/80 hover:bg-violet-50/40"
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-xs font-black text-slate-900 truncate">
                                  {item.packName} (+{item.creditedCoins}당근) ·{" "}
                                  {item.paidAmount.toLocaleString("ko-KR")}원
                                </p>
                                {isFullyRefunded && (
                                  <span className="rounded-full bg-rose-50 border border-rose-200 px-1.5 py-0.2 text-[10px] font-extrabold text-rose-700">
                                    전액 환불 완료
                                  </span>
                                )}
                                {!isFullyRefunded && isExpired7d && (
                                  <span className="rounded-full bg-slate-100 border border-slate-300 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-600">
                                    7일 경과 · 환불 불가
                                  </span>
                                )}
                                {!isFullyRefunded && !isExpired7d && isPartialRefunded && (
                                  <span className="rounded-full bg-amber-50 border border-amber-200 px-1.5 py-0.2 text-[10px] font-extrabold text-amber-800">
                                    부분 환불 -{item.refundedAmount.toLocaleString("ko-KR")}원
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {formatKoreanTimestamp(item.completedAt || item.createdAt)} ·{" "}
                                <span className="font-mono text-[10px]">{item.refCode}</span>
                              </p>
                            </div>
                            <span
                              className={`shrink-0 w-4 h-4 rounded-full border flex items-center justify-center ${
                                isSelected && !isDisabled
                                  ? "bg-violet-600 border-violet-600 text-white"
                                  : "border-slate-300 bg-white"
                              }`}
                            >
                              {isSelected && !isDisabled && (
                                <Check className="w-2.5 h-2.5" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : chargeHistory.length > 0 ? (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                      {chargeHistory.map((item) => {
                        const isSelected = selectedRefundPaymentId === item.id;
                        const isExpired7d =
                          isDateStringWithin7Days(item.createdAt) === false;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={isExpired7d}
                            onClick={() => setSelectedRefundPaymentId(item.id)}
                            className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition flex items-center justify-between gap-2 ${
                              isExpired7d
                                ? "bg-slate-50 border-slate-200 opacity-60 cursor-not-allowed"
                                : isSelected
                                  ? "bg-violet-50 border-violet-400 ring-1 ring-violet-300"
                                  : "bg-white border-violet-200/80 hover:bg-violet-50/40"
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-xs font-black text-slate-900 truncate">
                                  {item.title} · {item.amountText}
                                </p>
                                {isExpired7d && (
                                  <span className="rounded-full bg-slate-100 border border-slate-300 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-600">
                                    7일 경과 · 환불 불가
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {item.createdAt} · {item.detail}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 w-4 h-4 rounded-full border flex items-center justify-center ${
                                isSelected && !isExpired7d
                                  ? "bg-violet-600 border-violet-600 text-white"
                                  : "border-slate-300 bg-white"
                              }`}
                            >
                              {isSelected && !isExpired7d && (
                                <Check className="w-2.5 h-2.5" />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-white border border-violet-200/80 px-3.5 py-3 text-xs text-slate-500 text-center space-y-1 break-keep">
                      <p className="font-bold text-slate-600">
                        확인되는 충전 결제 내역이 없습니다.
                      </p>
                      {!serverChargesAuth && (
                        <p className="text-[11px] text-slate-400">
                          마이페이지에서 휴대폰 6자리 문자 인증을 완료하면 다른 기기에서 결제한 내역도 자동으로 불러와져요. 인증 없이도 아래에 결제 정보를 적어 접수하실 수 있어요.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {isSelectionBlockedByExpiry && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/85 p-3 text-[11.5px] leading-relaxed text-rose-900 break-keep space-y-1">
                    <p className="font-black text-xs">
                      ⏰ 환불 가능한 7일 이내 결제건이 없습니다
                    </p>
                    <p className="text-[11px] opacity-90">
                      결제일로부터 7일이 경과하였거나 이미 환불 완료된 결제건은 이용약관 제6조에 따라 인앱 환불 요청이 제한됩니다. 중복 결제·시스템 오류 등 예외 사유는 고객센터 이메일(
                      <a
                        href={BUSINESS_INFO.emailInquiryHref}
                        className="font-bold underline"
                      >
                        {BUSINESS_INFO.email}
                      </a>
                      )로 문의해 주세요.
                    </p>
                  </div>
                )}

                {selectedServerCharge &&
                  selectedServerCharge.status !== "refunded" &&
                  !isSelectionBlockedByExpiry && (
                  <div
                    className={`rounded-2xl border p-3 text-[11.5px] leading-relaxed break-keep space-y-1 ${
                      selectedServerCharge.refundPreview.eligible
                        ? "bg-emerald-50/80 border-emerald-200 text-emerald-950"
                        : "bg-amber-50/85 border-amber-200 text-amber-950"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-black text-xs">
                      <span>
                        {selectedServerCharge.refundPreview.refundKind === "full"
                          ? "✨ 예상 환불: 전액 환불 대상"
                          : selectedServerCharge.refundPreview.refundKind === "partial"
                            ? `✨ 예상 환불: 부분 환불${selectedServerCharge.refundPreview.feeApplied ? " (수수료 10% 공제)" : " (수수료 없음)"}`
                            : "⚠️ 약관상 환불 불가 예상"}
                      </span>
                      {selectedServerCharge.refundPreview.eligible && (
                        <span className="text-emerald-700">
                          {selectedServerCharge.refundPreview.finalRefundAmount.toLocaleString("ko-KR")}원
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] opacity-90">
                      {selectedServerCharge.refundPreview.customerSummary}
                    </p>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900 block">
                    추가 연락처{" "}
                    <span className="text-slate-400 font-normal">(선택 · 답변은 내 문의 내역에서 바로 확인)</span>
                  </label>
                  <input
                    type="text"
                    value={refundContact}
                    onChange={(e) => setRefundContact(e.target.value)}
                    placeholder="선택 입력 (예: 회신받을 이메일 또는 휴대폰 번호)"
                    className="w-full rounded-xl bg-white border border-violet-200/80 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-violet-400"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-black text-slate-900 block">
                    {hasActiveSelection ? "환불 요청 사유" : "환불 사유 및 결제 정보"}{" "}
                    <span className="text-rose-500">(필수)</span>
                  </label>
                  <textarea
                    rows={4}
                    maxLength={400}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder={
                      hasActiveSelection
                        ? "환불 요청 사유를 적어주세요. (선택하신 결제건 정보는 자동으로 함께 전달돼요.)"
                        : "결제 일시, 결제 수단(카카오페이/토스/네이버페이), 결제자명과 환불 사유를 적어주세요."
                    }
                    className="w-full rounded-2xl bg-white border border-violet-200/80 p-3.5 text-xs sm:text-[13px] text-slate-900 leading-relaxed outline-none focus:border-violet-400 resize-none"
                  />
                </div>

                <ScreenshotUploader
                  images={refundImages}
                  onAddImages={(urls) =>
                    setRefundImages((prev) => [...prev, ...urls].slice(0, 3))
                  }
                  onRemoveImage={(idx) =>
                    setRefundImages((prev) => prev.filter((_, i) => i !== idx))
                  }
                />

                <button
                  type="button"
                  disabled={!canSubmitRefund || inquirySubmitting}
                  onClick={() => void handleSubmitRefund()}
                  className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 text-white font-black text-sm shadow-md transition disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {inquirySubmitting
                    ? "환불 요청 접수 중..."
                    : isSelectionBlockedByExpiry
                      ? "7일 경과 결제건은 환불 불가"
                      : "환불 요청 제출하기"}
                </button>

                <p className="text-[11px] text-slate-400 text-center break-keep">
                  환불 요청은 접수 후 영업일 기준 순차 처리되며, 진행 현황은 &lsquo;내 문의 내역&rsquo; 또는 고객센터 이메일(
                  <a
                    href={BUSINESS_INFO.emailInquiryHref}
                    className="font-semibold text-[#5c489b] underline"
                  >
                    {BUSINESS_INFO.email}
                  </a>
                  )로 확인하실 수 있어요.
                </p>
              </div>
            </div>
            );
          })()}

          {view === "detail" && selectedDetail && (
            <div className="p-4 space-y-3.5 text-left">
              <div className="rounded-2xl bg-white border border-violet-100 p-4 space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-extrabold ${
                      TYPE_META[selectedDetail.type].badgeCls
                    }`}
                  >
                    {TYPE_META[selectedDetail.type].label}
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                      selectedDetail.status === "답변 완료"
                        ? "bg-slate-100 border-slate-300 text-slate-500"
                        : selectedDetail.status === "환불 불가"
                          ? "bg-slate-100 border-slate-300 text-slate-600"
                          : selectedDetail.status === "접수 완료"
                            ? "bg-rose-50 border-rose-200 text-rose-600"
                            : "bg-emerald-50 border-emerald-200 text-emerald-700"
                    }`}
                  >
                    {selectedDetail.status}
                  </span>
                </div>

                <h4 className="text-sm font-black text-slate-900">
                  {selectedDetail.title}
                </h4>
                <p className="text-[11px] text-slate-400">
                  {formatKoreanTimestamp(selectedDetail.createdAt)}
                </p>

                {selectedDetail.rating && (
                  <div className="flex items-center gap-1 pt-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-4 h-4 ${
                          s <= (selectedDetail.rating ?? 0)
                            ? "fill-amber-400 text-amber-400"
                            : "text-slate-200"
                        }`}
                      />
                    ))}
                  </div>
                )}

                {selectedDetail.selectedReportLabels &&
                  selectedDetail.selectedReportLabels.length > 0 && (
                    <div className="rounded-xl bg-violet-50/70 border border-violet-100 p-2.5 space-y-1">
                      <span className="text-[10.5px] font-extrabold text-violet-700 block">
                        선택한 해설
                      </span>
                      <p className="text-xs font-semibold text-slate-700">
                        {selectedDetail.selectedReportLabels.join(", ")}
                      </p>
                    </div>
                  )}

                {selectedDetail.contact && (
                  <p className="text-xs text-slate-600">
                    연락처: <strong className="text-slate-900">{selectedDetail.contact}</strong>
                  </p>
                )}

                <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap break-keep bg-[#fdfaff] rounded-xl p-3 border border-violet-100">
                  {selectedDetail.content.split("\n\n[약관 자동 검토:")[0]}
                </p>

                {selectedDetail.images && selectedDetail.images.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap pt-1">
                    {selectedDetail.images.map((img, i) => (
                      // eslint-disable-next-line @next/next/no-img-element -- base64 data URL attachment preview
                      <img
                        key={i}
                        src={img}
                        alt={`첨부 이미지 ${i + 1}`}
                        loading="lazy"
                        decoding="async"
                        className="w-20 h-20 rounded-xl object-cover border border-violet-200"
                      />
                    ))}
                  </div>
                )}

                {selectedDetail.adminReply && (
                  <div
                    className={`mt-3 rounded-xl border p-3.5 space-y-1 ${
                      selectedDetail.status === "환불 불가"
                        ? "border-slate-200 bg-slate-50/90"
                        : "border-emerald-200 bg-emerald-50/80"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-black ${
                          selectedDetail.status === "환불 불가"
                            ? "text-slate-700"
                            : "text-emerald-800"
                        }`}
                      >
                        🐇 달토사주 관리자 답변
                      </span>
                      <span
                        className={`text-[10px] font-semibold ${
                          selectedDetail.status === "환불 불가"
                            ? "text-slate-600"
                            : "text-emerald-700"
                        }`}
                      >
                        {selectedDetail.status}
                      </span>
                    </div>
                    <p
                      className={`text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                        selectedDetail.status === "환불 불가"
                          ? "text-slate-800"
                          : "text-emerald-950"
                      }`}
                    >
                      {selectedDetail.adminReply}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = inquiries.filter(
                    (i) => i.id !== selectedDetail.id
                  );
                  setInquiries(next);
                  saveInquiries(next);
                  setSelectedDetail(null);
                  setView("hub");
                  showToast("문의 내역을 삭제했습니다.");
                }}
                className="w-full py-2.5 rounded-xl bg-white hover:bg-rose-50 border border-rose-200 text-rose-600 text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                문의 내역 삭제
              </button>
            </div>
          )}
        </div>
      </motion.div>

      {reviewRewardPopupOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setReviewRewardPopupOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[320px] rounded-3xl bg-white p-6 text-center shadow-2xl border border-amber-200 space-y-3"
          >
            <div className="text-3xl">🥕</div>
            <h4 className="text-base font-black text-slate-900">
              당근 1개가 지급되었어요!
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed break-keep">
              소중한 리뷰를 작성해 주셔서 감사해요.
              <br />
              결제내역 &gt; 충전 탭에서 확인하실 수 있어요.
            </p>
            <button
              type="button"
              onClick={() => setReviewRewardPopupOpen(false)}
              className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] text-xs font-black text-white shadow-sm"
            >
              확인
            </button>
          </div>
        </div>
      )}

      {snsPreviewIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={SNS_EVENT_EXAMPLES[snsPreviewIndex].title}
          className="fixed inset-0 z-[75] flex flex-col items-center justify-center bg-black/85 backdrop-blur-xs p-4"
          onClick={() => setSnsPreviewIndex(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex w-full max-w-[420px] flex-col items-center gap-3"
          >
            <div className="flex w-full items-center justify-between gap-2 px-1 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <span className="inline-flex shrink-0 items-center rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#f7d78c]">
                  {snsPreviewIndex + 1} / {SNS_EVENT_EXAMPLES.length}
                </span>
                <p className="truncate text-xs sm:text-sm font-bold text-white">
                  {SNS_EVENT_EXAMPLES[snsPreviewIndex].title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSnsPreviewIndex(null)}
                aria-label="예시 이미지 닫기"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative flex w-full items-center justify-center">
              <button
                type="button"
                onClick={() =>
                  setSnsPreviewIndex(
                    (prev) =>
                      prev === null
                        ? null
                        : (prev - 1 + SNS_EVENT_EXAMPLES.length) %
                          SNS_EVENT_EXAMPLES.length
                  )
                }
                aria-label="이전 예시 보기"
                className="absolute left-1 sm:-left-11 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white border border-white/20 transition hover:bg-black/75"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <img
                src={SNS_EVENT_EXAMPLES[snsPreviewIndex].src}
                alt={SNS_EVENT_EXAMPLES[snsPreviewIndex].alt}
                className="max-h-[75vh] w-auto max-w-full rounded-2xl border border-white/15 object-contain shadow-2xl"
              />

              <button
                type="button"
                onClick={() =>
                  setSnsPreviewIndex(
                    (prev) =>
                      prev === null
                        ? null
                        : (prev + 1) % SNS_EVENT_EXAMPLES.length
                  )
                }
                aria-label="다음 예시 보기"
                className="absolute right-1 sm:-right-11 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white border border-white/20 transition hover:bg-black/75"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {SNS_EVENT_EXAMPLES.map((example, idx) => (
                <button
                  key={example.src}
                  type="button"
                  onClick={() => setSnsPreviewIndex(idx)}
                  aria-label={`${example.title} 선택`}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    idx === snsPreviewIndex
                      ? "bg-white text-[#261e3c] shadow-sm"
                      : "bg-white/15 text-white/85 hover:bg-white/25"
                  }`}
                >
                  예시 {idx + 1} · {example.shortLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
