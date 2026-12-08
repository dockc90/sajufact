"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  BookOpen,
  Check,
  ClipboardCheck,
  Coins,
  Copy,
  CreditCard,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import type { AdminRefundDetailPayload } from "@/app/api/admin/refunds/[id]/route";
import { BUSINESS_INFO } from "@/lib/legal";
import {
  computeRefundChecklistState,
  REFUND_STEPS,
  type RefundPreReclaimRecord,
  type RefundStepId,
} from "@/lib/refund-steps";

const MENU_LABEL_MAP: Record<string, string> = {
  today: "오늘의 운세",
  lifetime: "990원 사주",
  newyear2027: "2027 신년운세",
  newyear: "신년운세",
  love: "연애운",
  compatibility: "연애·인간 궁합",
  daeun: "10년 대운 풀이",
  yeonun: "연운 스캔",
  taekil: "길일 택일",
  exam: "시험·합격운",
  wealth: "재물·직업운",
  career: "직장·진로운",
  health: "건강운",
  tarot: "타로",
};

const REFUND_STATUS_OPTIONS = [
  "접수 완료",
  "확인 중",
  "환불 완료",
  "환불 불가",
  "답변 완료",
] as const;

const REJECT_PRESETS: Array<{
  key: string;
  label: string;
  buildReply: () => string;
}> = [
  {
    key: "expired_7d",
    label: "결제 7일 경과",
    buildReply: () =>
      `안녕하세요, 달토사주입니다. 요청하신 결제건을 확인한 결과 결제일로부터 7일(청약철회 기간)이 경과하여 이용약관 제6조 및 전자상거래법 제17조 제1항에 따라 환불이 어렵습니다.\n시스템 오류·중복 결제 등 별도 확인이 필요한 사유가 있으신 경우 고객센터 이메일(${BUSINESS_INFO.email})로 회신해 주시면 신속히 안내해 드리겠습니다.`,
  },
  {
    key: "all_used",
    label: "유료 당근 전액 사용",
    buildReply: () =>
      `안녕하세요, 달토사주입니다. 요청하신 결제건과 지갑 이용 내역을 확인한 결과 결제하신 유료 당근이 모두 사용되어 환불 가능한 미사용 유료 당근이 0개입니다.\n이용약관 제6조 및 전자상거래법 제17조에 따라 이미 열람·생성된 디지털 콘텐츠 사용분은 청약철회가 제한되어 환불이 어려운 점 양해 부탁드립니다. 추가 문의는 ${BUSINESS_INFO.email}로 회신해 주세요.`,
  },
  {
    key: "bonus_only",
    label: "무상 보너스만 잔여",
    buildReply: () =>
      `안녕하세요, 달토사주입니다. 요청하신 결제건 확인 결과 유료 당근은 모두 사용되었으며 현재 보유 중인 당근은 무상 지급(이벤트·패키지 보너스) 당근에 해당합니다.\n이용약관 제5조·제6조에 따라 유료 당근이 우선 차감되며 무상 보너스 당근은 환불 대상에서 제외되어 환불이 어려운 점 양해 부탁드립니다.`,
  },
  {
    key: "content_opened",
    label: "디지털 콘텐츠 열람 완료",
    buildReply: () =>
      `안녕하세요, 달토사주입니다. 확인 결과 결제하신 당근으로 사주 리포트·카드·1:1 상담 등 디지털 콘텐츠의 생성 및 열람이 이미 완료되었습니다.\n전자상거래법 제17조 제2항 제5호 및 제6항(사전 동의 후 즉시 제공 개시된 디지털 콘텐츠)에 따라 해당 사용분은 청약철회가 제한되어 환불이 어려운 점 양해 부탁드립니다.`,
  },
];

function parseInquiryContent(content: string) {
  const [userPart, rest] = content.split("\n\n[약관 자동 검토:");
  if (!rest) {
    return { userContent: content, autoReview: null, draftReply: "" };
  }
  const [reviewPart, draftPart] = rest.split("\n\n[답변 초안]\n");
  return {
    userContent: userPart,
    autoReview: `[약관 자동 검토:${reviewPart}`,
    draftReply: draftPart ? draftPart.trim() : "",
  };
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR");
}

function getStatusBadgeCls(status: string): string {
  if (status === "환불 완료") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (status === "환불 불가") {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }
  if (status === "확인 중") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  if (status === "답변 완료") {
    return "border-slate-200 bg-slate-100 text-slate-600";
  }
  return "border-sky-200 bg-sky-50 text-sky-700";
}

interface AdminRefundDetailModalProps {
  inquiryId: string | null;
  onClose: () => void;
  onUnauthorized: () => void;
  onToast: (msg: string) => void;
  onJumpToWallet: (walletSearch: string) => void;
  onUpdated: (patch: {
    id: string;
    status: string;
    adminReply: string;
    refundSteps?: RefundStepId[];
    preReclaim?: RefundPreReclaimRecord | null;
  }) => void;
}

export function AdminRefundDetailModal({
  inquiryId,
  onClose,
  onUnauthorized,
  onToast,
  onJumpToWallet,
  onUpdated,
}: AdminRefundDetailModalProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminRefundDetailPayload | null>(null);

  // 환불 답변/상태 편집
  const [statusDraft, setStatusDraft] = useState("접수 완료");
  const [replyDraft, setReplyDraft] = useState("");
  const [partialAmountInput, setPartialAmountInput] = useState("");
  const [saving, setSaving] = useState(false);

  // 4단계 체크리스트 상태 + Step 2 당근 선회수
  const [storedSteps, setStoredSteps] = useState<RefundStepId[]>([]);
  const [savingStepId, setSavingStepId] = useState<RefundStepId | null>(null);
  const [reclaimCoinsInput, setReclaimCoinsInput] = useState("");
  const [reclaimingCarrots, setReclaimingCarrots] = useState(false);

  // 인라인 당근 조정 (+/- 토글)
  const [coinSign, setCoinSign] = useState<"+" | "-">("-");
  const [coinQty, setCoinQty] = useState("");
  const [adjustingCoins, setAdjustingCoins] = useState(false);

  // 이미지 확대 라이트박스 (z-[60])
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const fetchDetailData = useCallback(
    async (targetId: string) => {
      const res = await fetch(
        `/api/admin/refunds/${encodeURIComponent(targetId)}`,
        { cache: "no-store" }
      );
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return null;
      }
      const data = (await res.json()) as
        | AdminRefundDetailPayload
        | { ok: false; error?: string };
      return { ok: res.ok && data.ok, data };
    },
    [onUnauthorized]
  );

  const applyFetchedDetail = useCallback((data: AdminRefundDetailPayload) => {
    setDetail(data);
    setStoredSteps(data.inquiry.refundSteps ?? []);
    const parsed = parseInquiryContent(data.inquiry.content);
    setStatusDraft(data.inquiry.status || "접수 완료");
    setReplyDraft(data.inquiry.adminReply || parsed.draftReply || "");

    const matchedTarget =
      data.charges.find((c) => c.isTarget) ?? data.charges[0] ?? null;
    const est = matchedTarget?.liveEstimate ?? data.fallbackEstimate ?? null;
    if (data.preReclaim && data.preReclaim.confirmedRefundAmount > 0) {
      setPartialAmountInput(String(data.preReclaim.confirmedRefundAmount));
    } else if (est?.eligible && est.finalRefundAmount > 0) {
      setPartialAmountInput(String(est.finalRefundAmount));
    } else {
      setPartialAmountInput("");
    }
    if (est && est.coinsToDeduct > 0) {
      setReclaimCoinsInput(String(est.coinsToDeduct));
    } else if (data.wallet && data.wallet.coins > 0) {
      setReclaimCoinsInput(String(data.wallet.coins));
    } else {
      setReclaimCoinsInput("");
    }
  }, []);

  const loadDetail = useCallback(
    async (targetId: string) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const result = await fetchDetailData(targetId);
        if (!result) return;
        if (result.ok && result.data.ok) {
          applyFetchedDetail(result.data);
        } else {
          setErrorMsg(
            ("error" in result.data && result.data.error) ||
              "환불 상세 내역을 불러오지 못했습니다."
          );
        }
      } catch {
        setErrorMsg("네트워크 오류가 발생했습니다.");
      } finally {
        setLoading(false);
      }
    },
    [fetchDetailData, applyFetchedDetail]
  );

  useEffect(() => {
    if (!inquiryId) return;
    let cancelled = false;
    fetchDetailData(inquiryId)
      .then((result) => {
        if (cancelled || !result) return;
        if (result.ok && result.data.ok) {
          setErrorMsg(null);
          applyFetchedDetail(result.data);
        } else {
          setErrorMsg(
            ("error" in result.data && result.data.error) ||
              "환불 상세 내역을 불러오지 못했습니다."
          );
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("네트워크 오류가 발생했습니다.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inquiryId, fetchDetailData, applyFetchedDetail]);

  if (!inquiryId) return null;

  const isInitialLoading = !detail && !errorMsg;

  const copyText = (text: string, label: string) => {
    void navigator.clipboard?.writeText(text);
    onToast(`${label} 복사됨: ${text}`);
  };

  const targetCharge =
    detail?.charges.find((c) => c.isTarget) ??
    detail?.charges[0] ??
    null;
  const activeEstimate =
    targetCharge?.liveEstimate ?? detail?.fallbackEstimate ?? null;
  const parsedContent = detail
    ? parseInquiryContent(detail.inquiry.content)
    : { userContent: "", autoReview: null, draftReply: "" };

  const preReclaim = detail?.preReclaim ?? null;
  const confirmedRefundAmount =
    preReclaim?.confirmedRefundAmount ??
    (activeEstimate?.eligible ? activeEstimate.finalRefundAmount : null);
  const confirmedRefundKind =
    preReclaim?.refundKind ?? activeEstimate?.refundKind ?? null;
  const webhookRefunded =
    targetCharge?.status === "refunded" ||
    targetCharge?.status === "partial_refunded";

  const checklist = detail
    ? computeRefundChecklistState({
        status: detail.inquiry.status,
        adminReply: detail.inquiry.adminReply,
        storedSteps,
        preReclaim,
        linkedChargeStatus: targetCharge?.status ?? null,
        linkedRefundedCoins: targetCharge?.refundedCoins ?? 0,
        hasLinkedCharge: Boolean(targetCharge),
      })
    : null;

  const handleStep2ReclaimCarrots = async () => {
    if (!detail) return;
    const requestedQty = Math.trunc(Number(reclaimCoinsInput));
    if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
      onToast("회수할 당근 수량을 1개 이상 입력해 주세요.");
      return;
    }
    const currentCoins = detail.wallet?.coins ?? 0;
    const actualPlanned = Math.min(currentCoins, requestedQty);
    if (actualPlanned <= 0) {
      onToast("현재 유저 지갑에 보유 당근이 0개입니다.");
      return;
    }
    const ok = window.confirm(
      `[Step 2 당근 선회수]\n${detail.wallet?.userName || "유저"}(${detail.wallet?.walletId}) 지갑에서 당근 ${actualPlanned}개를 먼저 회수하고 그로블 환불 금액을 확정하시겠습니까?\n(현재 ${currentCoins}개 → 회수 후 ${Math.max(0, currentCoins - actualPlanned)}개)\n\n※ 이후 Step 3 그로블 취소 웹훅 도착 시 이미 회수된 당근은 중복 차감되지 않습니다.`
    );
    if (!ok) return;

    setReclaimingCarrots(true);
    try {
      const res = await fetch(
        `/api/admin/refunds/${encodeURIComponent(detail.inquiry.id)}/reclaim-carrots`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            coinsToReclaim: actualPlanned,
            refCode: targetCharge?.refCode ?? undefined,
          }),
        }
      );
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        reclaim?: RefundPreReclaimRecord;
        walletCoins?: number;
        refundSteps?: RefundStepId[];
        guideMessage?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.reclaim) {
        const nextSteps = data.refundSteps ?? [
          ...storedSteps,
          "verify_usage",
          "carrot_synced",
        ];
        setStoredSteps(nextSteps);
        if (data.reclaim.confirmedRefundAmount > 0) {
          setPartialAmountInput(String(data.reclaim.confirmedRefundAmount));
        }
        onUpdated({
          id: detail.inquiry.id,
          status: detail.inquiry.status,
          adminReply: detail.inquiry.adminReply || "",
          refundSteps: nextSteps,
          preReclaim: data.reclaim,
        });
        onToast(
          data.guideMessage ||
            `당근 ${data.reclaim.actualDeductedCoins}개 회수 완료 · 환불액 ${data.reclaim.confirmedRefundAmount.toLocaleString("ko-KR")}원 확정`
        );
        await loadDetail(detail.inquiry.id);
      } else {
        onToast(data.error || "당근 선회수에 실패했습니다.");
      }
    } catch {
      onToast("네트워크 오류로 당근 선회수에 실패했습니다.");
    } finally {
      setReclaimingCarrots(false);
    }
  };

  const handleToggleStep = async (stepId: RefundStepId) => {
    if (!detail || !checklist) return;
    const currentlyChecked = checklist.checkedMap[stepId];
    const nextSteps: RefundStepId[] = currentlyChecked
      ? storedSteps.filter((s) => s !== stepId)
      : Array.from(new Set([...storedSteps, stepId]));

    // 자동 감지된 스텝을 수동 해제하려 할 때 안내
    if (currentlyChecked && checklist.autoDetectedMap[stepId] && !storedSteps.includes(stepId)) {
      onToast("시스템(웹훅/답변 저장)으로 자동 완료 확인된 단계입니다.");
      return;
    }

    setSavingStepId(stepId);
    setStoredSteps(nextSteps);
    try {
      const res = await fetch("/api/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: detail.inquiry.id,
          refund_steps: nextSteps,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                inquiry: { ...prev.inquiry, refundSteps: nextSteps },
              }
            : prev
        );
        onUpdated({
          id: detail.inquiry.id,
          status: detail.inquiry.status,
          adminReply: detail.inquiry.adminReply || "",
          refundSteps: nextSteps,
        });
      } else {
        setStoredSteps(detail.inquiry.refundSteps ?? []);
        onToast(data.error || "체크 상태 저장에 실패했습니다.");
      }
    } catch {
      setStoredSteps(detail.inquiry.refundSteps ?? []);
      onToast("네트워크 오류로 체크 상태 저장에 실패했습니다.");
    } finally {
      setSavingStepId(null);
    }
  };

  const saveInquiryStatus = async (
    nextStatus: string,
    nextReply: string,
    successToast: string,
    nextStepsOverride?: RefundStepId[]
  ) => {
    if (!detail) return;
    setSaving(true);
    const resolvedSteps = nextStepsOverride ?? storedSteps;
    try {
      const res = await fetch("/api/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: detail.inquiry.id,
          status: nextStatus,
          admin_reply: nextReply,
          refund_steps: resolvedSteps,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) {
        setStatusDraft(nextStatus);
        setReplyDraft(nextReply);
        setStoredSteps(resolvedSteps);
        setDetail((prev) =>
          prev
            ? {
                ...prev,
                inquiry: {
                  ...prev.inquiry,
                  status: nextStatus,
                  adminReply: nextReply,
                  refundSteps: resolvedSteps,
                },
              }
            : prev
        );
        onUpdated({
          id: detail.inquiry.id,
          status: nextStatus,
          adminReply: nextReply,
          refundSteps: resolvedSteps,
        });
        onToast(successToast);
      } else {
        onToast(data.error || "저장에 실패했습니다.");
      }
    } catch {
      onToast("네트워크 오류로 저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const handleQuickFullRefund = async () => {
    if (!detail) return;
    const webhookDone =
      targetCharge?.status === "refunded" ||
      targetCharge?.status === "partial_refunded";
    const warn =
      targetCharge && !webhookDone
        ? "⚠️ 아직 그로블 환불 웹훅이 수신되지 않았습니다.\n실제 결제 취소는 그로블 '판매 관리'에서 먼저 실행해 주세요.\n(이 버튼은 고객에게 '환불 완료' 상태와 안내 답변을 저장하며, Step 2·3은 그로블 취소 완료 전까지 미완료로 유지됩니다.)\n\n"
        : "";
    if (
      !window.confirm(
        `${warn}[${detail.inquiry.title}] 건을 전액 환불 완료로 저장하시겠습니까?`
      )
    ) {
      return;
    }
    const amtText =
      preReclaim && preReclaim.confirmedRefundAmount > 0
        ? `${preReclaim.confirmedRefundAmount.toLocaleString("ko-KR")}원`
        : targetCharge
          ? `${(targetCharge.refundedAmount || targetCharge.paidAmount).toLocaleString("ko-KR")}원`
          : activeEstimate?.finalRefundAmount
            ? `${activeEstimate.finalRefundAmount.toLocaleString("ko-KR")}원`
            : null;
    const reply =
      `안녕하세요, 달토사주입니다. 요청하신 결제건의 전액 환불 처리가 완료되었습니다.${
        amtText ? ` (환불 금액: ${amtText})` : ""
      }\n` +
      `[환불 근거] 결제일로부터 7일 이내 청약철회 요건 및 미사용 유료 당근 잔여분이 확인되어 정상 승인되었습니다.\n` +
      `영업일 기준 2~3일 내 기존 결제 수단으로 환불 처리될 예정입니다. 이용해 주셔서 감사합니다.`;
    const autoSteps: RefundStepId[] =
      !targetCharge || webhookDone
        ? ["verify_usage", "carrot_synced", "groble_cancel", "customer_reply"]
        : Array.from(
            new Set<RefundStepId>([
              ...storedSteps,
              "verify_usage",
              ...(preReclaim ? (["carrot_synced"] as RefundStepId[]) : []),
              "customer_reply",
            ])
          );
    await saveInquiryStatus(
      "환불 완료",
      reply,
      "전액 환불 완료 처리 및 안내 답변이 저장되었습니다.",
      autoSteps
    );
  };

  const handleQuickPartialRefund = async () => {
    if (!detail) return;
    const amt = Math.round(Number(partialAmountInput));
    if (!Number.isFinite(amt) || amt <= 0) {
      onToast("부분 환불 금액(원)을 입력해 주세요.");
      return;
    }
    const webhookDone =
      targetCharge?.status === "refunded" ||
      targetCharge?.status === "partial_refunded";
    const warn =
      targetCharge && !webhookDone
        ? "⚠️ 아직 그로블 환불 웹훅이 수신되지 않았습니다.\n실제 부분 취소는 그로블 '판매 관리'에서 먼저 실행해 주세요.\n(Step 2·3은 그로블 취소 완료 전까지 미완료로 유지됩니다.)\n\n"
        : "";
    if (
      !window.confirm(
        `${warn}[${detail.inquiry.title}] 건을 ${amt.toLocaleString("ko-KR")}원 부분 환불 완료로 저장하시겠습니까?`
      )
    ) {
      return;
    }
    const feeMention = (preReclaim?.feeApplied ?? activeEstimate?.feeApplied)
      ? " 약관상 환불 수수료 10% 공제 및 무상 보너스 당근 제외 기준이 적용되었습니다."
      : " 무상 보너스 당근은 환불 금액 산정에서 제외됩니다.";
    const reply =
      `안녕하세요, 달토사주입니다. 요청하신 결제건에 대해 부분 환불(${amt.toLocaleString("ko-KR")}원)이 완료되었습니다.\n` +
      `[환불 근거] 결제하신 유료 당근 중 사용하신 수량을 차감한 잔여 유료 당근 기준으로 산정되었습니다.${feeMention}\n` +
      `영업일 기준 2~3일 내 기존 결제 수단으로 입금/취소 처리될 예정입니다. 이용해 주셔서 감사합니다.`;
    const autoSteps: RefundStepId[] =
      !targetCharge || webhookDone
        ? ["verify_usage", "carrot_synced", "groble_cancel", "customer_reply"]
        : Array.from(
            new Set<RefundStepId>([
              ...storedSteps,
              "verify_usage",
              ...(preReclaim ? (["carrot_synced"] as RefundStepId[]) : []),
              "customer_reply",
            ])
          );
    await saveInquiryStatus(
      "환불 완료",
      reply,
      `부분 환불(${amt.toLocaleString("ko-KR")}원) 완료 처리되었습니다.`,
      autoSteps
    );
  };

  const handleQuickRejectRefund = async () => {
    if (!detail) return;
    const candidateReply =
      replyDraft.trim() ||
      (activeEstimate?.reasonCode === "window_7d_expired"
        ? REJECT_PRESETS[0].buildReply()
        : REJECT_PRESETS[1].buildReply());
    if (
      !window.confirm(
        `[${detail.inquiry.title}] 건을 '환불 불가'로 확정하고 아래 안내 메시지를 고객에게 표시하시겠습니까?\n\n${candidateReply.slice(0, 140)}${candidateReply.length > 140 ? "..." : ""}`
      )
    ) {
      return;
    }
    await saveInquiryStatus(
      "환불 불가",
      candidateReply,
      "환불 불가 처리 및 사유 안내 답변이 저장되었습니다.",
      ["verify_usage", "groble_cancel", "carrot_synced", "customer_reply"]
    );
  };

  const handleInlineAdjustCoins = async () => {
    if (!detail?.wallet) return;
    const qty = Math.trunc(Number(coinQty));
    if (!Number.isFinite(qty) || qty < 1 || qty > 500) {
      onToast("1~500 사이의 수량을 입력해 주세요.");
      return;
    }
    const delta = coinSign === "-" ? -qty : qty;
    const ok = window.confirm(
      `[${detail.wallet.userName} · ${detail.wallet.walletId}] 지갑에 당근 ${delta > 0 ? `+${delta}` : delta}개 적용하시겠습니까?\n(현재 ${detail.wallet.coins}개 → 변경 후 예상 ${Math.max(0, detail.wallet.coins + delta)}개)`
    );
    if (!ok) return;

    setAdjustingCoins(true);
    try {
      const res = await fetch("/api/admin/wallets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletId: detail.wallet.walletId,
          coinDelta: delta,
          ticketDelta: 0,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        wallet?: { coins: number };
        error?: string;
      };
      if (res.ok && data.ok) {
        setCoinQty("");
        onToast(
          `당근 조정 완료 (현재 보유 🥕 ${data.wallet?.coins ?? Math.max(0, detail.wallet.coins + delta)}개)`
        );
        await loadDetail(detail.inquiry.id);
      } else {
        onToast(data.error || "당근 조정에 실패했습니다.");
      }
    } catch {
      onToast("네트워크 오류로 당근 조정에 실패했습니다.");
    } finally {
      setAdjustingCoins(false);
    }
  };

  const parsedCoinQty = Math.trunc(Number(coinQty));
  const coinQtyValid =
    coinQty.trim() !== "" &&
    Number.isFinite(parsedCoinQty) &&
    parsedCoinQty >= 1 &&
    parsedCoinQty <= 500;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1b1334]/55 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl h-[94vh] sm:h-[90vh] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf7f2] via-[#f8f1fb] to-[#fff9f3] border border-white/90 shadow-[0_24px_60px_rgba(42,29,79,0.28)] flex flex-col overflow-hidden"
      >
        {/* 문라이트 스포트라이트 상단 헤더 */}
        <div className="moonlight-atelier-bg px-5 py-4 text-white shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold ${getStatusBadgeCls(
                    detail?.inquiry.status || statusDraft
                  )}`}
                >
                  {detail?.inquiry.status || statusDraft}
                </span>
                {detail?.wallet?.isAdAccount && (
                  <span className="rounded-full bg-amber-300/20 border border-amber-300/50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-200">
                    무제한 테스트계정
                  </span>
                )}
                {detail?.inquiry.createdAt && (
                  <span className="text-[11px] text-violet-200">
                    {formatDateTime(detail.inquiry.createdAt)}
                  </span>
                )}
              </div>
              <h2 className="font-serif text-base sm:text-lg font-black text-white leading-snug break-keep">
                {detail?.inquiry.title || "환불 상세 내역 불러오는 중..."}
              </h2>
              {detail && (
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-violet-100/90">
                  <span>{detail.inquiry.userEmail || "비로그인 고객"}</span>
                  {detail.inquiry.contact && (
                    <button
                      type="button"
                      onClick={() =>
                        copyText(detail.inquiry.contact!, "연락처")
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-2 py-0.5 font-mono text-[10.5px] text-white transition"
                    >
                      연락처: {detail.inquiry.contact}
                      <Copy className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void loadDetail(inquiryId)}
                disabled={loading}
                aria-label="새로고침"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loading ? "animate-spin" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="닫기"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* 그로블 바로가기 + 핵심 주문번호/권장 환불액 원클릭 복사 바 */}
          {detail && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <a
                href={detail.grobleAdminUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#f7d78c] to-[#f5b433] px-3.5 py-1.5 text-xs font-black text-[#1b1334] shadow-xs hover:brightness-105 transition"
              >
                그로블 판매관리 바로가기
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              {targetCharge?.grobleOrderId && (
                <button
                  type="button"
                  onClick={() =>
                    copyText(targetCharge.grobleOrderId!, "그로블 주문번호")
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 px-3 py-1.5 font-mono text-[11px] font-bold text-white transition"
                >
                  그로블 주문: {targetCharge.grobleOrderId}
                  <Copy className="h-3 w-3" />
                </button>
              )}
              {confirmedRefundAmount !== null && confirmedRefundAmount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      String(confirmedRefundAmount),
                      preReclaim ? "확정 환불액" : "권장 환불액"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-400/20 hover:bg-amber-400/30 px-3 py-1.5 text-[11px] font-extrabold text-amber-100 transition"
                >
                  {preReclaim ? "확정 환불액:" : "권장 환불액:"}{" "}
                  {confirmedRefundAmount.toLocaleString("ko-KR")}원 (
                  {confirmedRefundKind === "full" ? "전액" : "부분"})
                  <Copy className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* 본문 스크롤 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {(loading || isInitialLoading) && !detail ? (
            <div className="glass-card rounded-3xl p-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="h-6 w-6 animate-spin text-violet-600" />
              <span>결제·사용 내역과 첨부 스크린샷을 불러오는 중입니다...</span>
            </div>
          ) : errorMsg ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-700">
              {errorMsg}
            </div>
          ) : detail ? (
            <>
              {/* 0. 누락 방지 4단계 처리 체크리스트 */}
              {checklist && (
                <section
                  className={`rounded-3xl p-4 sm:p-5 space-y-3 transition ${
                    checklist.isComplete
                      ? "border border-emerald-200 bg-emerald-50/55"
                      : "border-2 border-rose-400 bg-rose-50/50 shadow-[0_8px_24px_rgba(190,18,60,0.1)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                      <ClipboardCheck
                        className={`h-4 w-4 ${
                          checklist.isComplete
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      />
                      단계별 환불 체크리스트 ({checklist.completedCount}/
                      {checklist.totalCount})
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                        checklist.isComplete
                          ? "border-emerald-300 bg-emerald-100 text-emerald-800"
                          : "border-rose-300 bg-rose-100 text-rose-700"
                      }`}
                    >
                      {checklist.isComplete
                        ? "✓ 모든 단계 완료"
                        : `미완료 · ${checklist.totalCount - checklist.completedCount}단계 남음`}
                    </span>
                  </div>

                  {/* 진행 바 */}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/90 border border-violet-100">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        checklist.isComplete
                          ? "bg-emerald-500"
                          : "bg-gradient-to-r from-rose-500 via-amber-500 to-violet-600"
                      }`}
                      style={{
                        width: `${Math.max(
                          6,
                          Math.round(
                            (checklist.completedCount / checklist.totalCount) *
                              100
                          )
                        )}%`,
                      }}
                    />
                  </div>

                  <div className="space-y-2">
                    {REFUND_STEPS.map((step) => {
                      const checked = checklist.checkedMap[step.id];
                      const autoOk = checklist.autoDetectedMap[step.id];
                      const busy = savingStepId === step.id;
                      const isStep2Carrot = step.id === "carrot_synced";
                      const isStep3Groble = step.id === "groble_cancel";
                      return (
                        <div
                          key={step.id}
                          className={`rounded-2xl border px-3.5 py-2.5 transition space-y-2 ${
                            checked
                              ? "border-emerald-200 bg-white/95"
                              : "border-rose-200/90 bg-white hover:border-rose-300"
                          }`}
                        >
                          <label className="flex items-start justify-between gap-3 cursor-pointer">
                            <div className="flex items-start gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={busy}
                                onChange={() => void handleToggleStep(step.id)}
                                className="mt-0.5 h-4 w-4 rounded accent-[#6d42c7] shrink-0 cursor-pointer"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`rounded-md px-1.5 py-0.2 text-[10px] font-black ${
                                      checked
                                        ? "bg-emerald-100 text-emerald-800"
                                        : "bg-rose-100 text-rose-700"
                                    }`}
                                  >
                                    STEP {step.stepNo}
                                  </span>
                                  <span
                                    className={`text-xs font-extrabold ${
                                      checked
                                        ? "text-slate-500 line-through"
                                        : "text-[#261e3c]"
                                    }`}
                                  >
                                    {step.title}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-500 leading-snug">
                                  {step.description}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {isStep3Groble && !checked && (
                                <a
                                  href={detail.grobleAdminUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-[10.5px] font-bold text-[#4e3a8f] hover:bg-violet-100"
                                >
                                  그로블 열기
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                  checked
                                    ? autoOk
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                      : "border-violet-200 bg-violet-50 text-violet-700"
                                    : "border-rose-200 bg-rose-50 text-rose-600"
                                }`}
                              >
                                {busy
                                  ? "저장..."
                                  : checked
                                    ? autoOk
                                      ? "자동완료"
                                      : "체크완료"
                                    : "미완료"}
                              </span>
                            </div>
                          </label>

                          {/* STEP 2 전용: 당근 선회수 실행 바 OR 회수 결과 + 그로블 환불액 안내 */}
                          {isStep2Carrot && (
                            <div className="ml-6 space-y-2">
                              {preReclaim ? (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 p-3 text-xs space-y-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-black text-emerald-900">
                                      🥕 당근 {preReclaim.actualDeductedCoins}개 회수 완료
                                      <span className="ml-1.5 font-semibold text-emerald-700">
                                        (지갑 {preReclaim.walletCoinsBefore}개 →{" "}
                                        {preReclaim.walletCoinsAfter}개 · 유료{" "}
                                        {preReclaim.reclaimedPaidCoins}
                                        {preReclaim.reclaimedBonusCoins > 0
                                          ? ` + 보너스 ${preReclaim.reclaimedBonusCoins}`
                                          : ""}
                                        )
                                      </span>
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/90 border border-emerald-200/80 px-2.5 py-2">
                                    <div className="font-black text-[#261e3c]">
                                      💰 STEP 3 그로블 환불 안내:{" "}
                                      <span className="text-[#4e3a8f]">
                                        {preReclaim.refundKind === "full"
                                          ? "전액 환불"
                                          : preReclaim.feeApplied
                                            ? "부분 환불 (10% 공제)"
                                            : "부분 환불 (수수료 0%)"}
                                      </span>{" "}
                                      <span className="text-rose-600 text-sm">
                                        {preReclaim.confirmedRefundAmount.toLocaleString(
                                          "ko-KR"
                                        )}
                                        원
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          copyText(
                                            String(
                                              preReclaim.confirmedRefundAmount
                                            ),
                                            "그로블 확정 환불액"
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-extrabold text-[#4e3a8f] hover:bg-violet-100"
                                      >
                                        금액 복사
                                        <Copy className="h-3 w-3" />
                                      </button>
                                      <a
                                        href={detail.grobleAdminUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#4e3a8f] to-[#6d42c7] px-2.5 py-1 text-[11px] font-extrabold text-white hover:brightness-110"
                                      >
                                        그로블 이동
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    </div>
                                  </div>
                                  <p className="text-[10.5px] text-emerald-800/90">
                                    {preReclaim.grobleWebhookMatched
                                      ? "✓ 그로블 환불 웹훅 매칭 완료 (이중 차감 방지됨)"
                                      : "✓ 이후 STEP 3 그로블 환불 웹훅 도착 시 선회수된 당근은 자동 제외되어 이중 차감되지 않습니다."}
                                  </p>
                                </div>
                              ) : !webhookRefunded &&
                                detail.inquiry.status !== "환불 불가" &&
                                detail.wallet ? (
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200/90 bg-[#fff7ef] p-2.5 text-xs">
                                  <div className="space-y-0.5">
                                    <p className="font-extrabold text-[#261e3c]">
                                      현재 보유 🥕 {detail.wallet.coins}개
                                      {activeEstimate && activeEstimate.eligible
                                        ? ` · 약관 회수 예정 ${activeEstimate.coinsToDeduct}개 → 환불 ${activeEstimate.finalRefundAmount.toLocaleString("ko-KR")}원 (${activeEstimate.refundKind === "full" ? "전액" : "부분"})`
                                        : ""}
                                    </p>
                                    <p className="text-[10.5px] text-slate-500">
                                      회수 수량 확인 후 버튼을 누르면 즉시 회수되고 그로블 환불액이 확정됩니다.
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      inputMode="numeric"
                                      placeholder="개수"
                                      value={reclaimCoinsInput}
                                      onChange={(e) =>
                                        setReclaimCoinsInput(
                                          e.target.value
                                            .replace(/\D/g, "")
                                            .slice(0, 3)
                                        )
                                      }
                                      className="w-16 rounded-xl border border-orange-300 bg-white px-2.5 py-1.5 text-center text-xs font-black text-[#c2410c] focus:border-violet-500 focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      disabled={
                                        reclaimingCarrots ||
                                        !reclaimCoinsInput ||
                                        Number(reclaimCoinsInput) <= 0 ||
                                        detail.wallet.coins <= 0
                                      }
                                      onClick={() =>
                                        void handleStep2ReclaimCarrots()
                                      }
                                      className="rounded-xl bg-gradient-to-r from-[#c2410c] to-[#b54872] px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:brightness-110 disabled:opacity-40"
                                    >
                                      {reclaimingCarrots
                                        ? "회수 중..."
                                        : `🥕 ${reclaimCoinsInput || 0}개 선회수 · 환불액 확정`}
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                            </div>
                          )}

                          {/* STEP 3 전용: 그로블에 입력할 확정 금액/주문번호 요약 */}
                          {isStep3Groble &&
                            !checked &&
                            confirmedRefundAmount !== null &&
                            confirmedRefundAmount > 0 && (
                              <div className="ml-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200/90 bg-violet-50/70 px-3 py-2 text-[11.5px]">
                                <span className="font-bold text-[#261e3c]">
                                  그로블 실행 가이드:{" "}
                                  <strong className="text-[#4e3a8f]">
                                    {confirmedRefundKind === "full"
                                      ? "전액 환불"
                                      : "부분 환불"}{" "}
                                    {confirmedRefundAmount.toLocaleString(
                                      "ko-KR"
                                    )}
                                    원
                                  </strong>
                                  {targetCharge?.grobleOrderId
                                    ? ` · 주문 ${targetCharge.grobleOrderId}`
                                    : ""}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  {targetCharge?.grobleOrderId && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyText(
                                          targetCharge.grobleOrderId!,
                                          "그로블 주문번호"
                                        )
                                      }
                                      className="rounded-lg border border-violet-200 bg-white px-2 py-0.5 text-[10.5px] font-bold text-[#261e3c] hover:bg-violet-50"
                                    >
                                      주문번호 복사
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      copyText(
                                        String(confirmedRefundAmount),
                                        "환불 금액"
                                      )
                                    }
                                    className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10.5px] font-extrabold text-rose-700 hover:bg-rose-100"
                                  >
                                    금액 복사
                                  </button>
                                </div>
                              </div>
                            )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 1. 고객 환불 요청 내용 & 첨부 스크린샷 */}
              <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                    <ImageIcon className="h-4 w-4 text-violet-600" />
                    환불 요청 내용 · 첨부 스크린샷
                  </h3>
                  <span className="rounded-full bg-violet-50 border border-violet-200/80 px-2.5 py-0.5 text-[10.5px] font-bold text-violet-700">
                    첨부 {detail.inquiry.images.length}장
                  </span>
                </div>

                <p className="whitespace-pre-wrap rounded-2xl border border-violet-100 bg-white/90 p-3.5 text-xs sm:text-[13px] leading-relaxed text-[#261e3c]">
                  {parsedContent.userContent}
                </p>

                {detail.inquiry.images.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-500">
                      클릭하면 원본 크기로 확대됩니다.
                    </p>
                    <div className="flex flex-wrap gap-2.5">
                      {detail.inquiry.images.map((src, idx) => (
                        <button
                          key={`${idx}-${src.slice(0, 24)}`}
                          type="button"
                          onClick={() => setLightboxImage(src)}
                          className="group relative h-24 w-24 sm:h-28 sm:w-28 overflow-hidden rounded-2xl border border-violet-200 bg-white shadow-2xs transition hover:scale-[1.03] hover:border-violet-400"
                        >
                          <img
                            src={src}
                            alt={`환불 첨부 스크린샷 ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-[#1b1334]/70 py-0.5 text-[10px] font-bold text-white opacity-90">
                            확대 #{idx + 1}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    첨부된 스크린샷이 없습니다.
                  </p>
                )}
              </section>

              {/* 2. 실시간 약관 자동 검토 & 웹훅 상태 */}
              <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-violet-600" />
                    실시간 약관 자동 검토
                  </h3>
                  {activeEstimate && (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                        activeEstimate.eligible
                          ? activeEstimate.refundKind === "full"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      {activeEstimate.eligible
                        ? activeEstimate.refundKind === "full"
                          ? "전액 환불 대상"
                          : activeEstimate.feeApplied
                            ? "부분 환불 (10% 공제)"
                            : "부분 환불 (수수료 0%)"
                        : activeEstimate.reasonCode === "window_7d_expired"
                          ? "환불 불가 (결제 7일 경과)"
                          : "환불 불가"}
                    </span>
                  )}
                </div>

                {targetCharge && (
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 ${
                      targetCharge.status === "refunded" ||
                      targetCharge.status === "partial_refunded"
                        ? "border-emerald-200 bg-emerald-50/90 text-emerald-800"
                        : "border-amber-200 bg-amber-50/85 text-amber-950"
                    }`}
                  >
                    {targetCharge.status === "refunded" ? (
                      <>
                        <Check className="h-4 w-4 shrink-0" />
                        <span>
                          그로블 전액 환불 웹훅 반영 완료 (-
                          {targetCharge.refundedAmount.toLocaleString("ko-KR")}
                          원 · 당근 -{targetCharge.refundedCoins}개 자동 차감됨 ·
                          중복 차감 금지)
                        </span>
                      </>
                    ) : targetCharge.status === "partial_refunded" ? (
                      <>
                        <Check className="h-4 w-4 shrink-0" />
                        <span>
                          그로블 부분 환불 웹훅 반영 완료 (누적 -
                          {targetCharge.refundedAmount.toLocaleString("ko-KR")}
                          원 · 당근 -{targetCharge.refundedCoins}개 자동 차감됨 ·
                          잔여 {targetCharge.remainingAmount.toLocaleString("ko-KR")}
                          원)
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                        <span>
                          그로블 실결제 환불 미실행 상태 — 상단 &lsquo;그로블
                          판매관리 바로가기&rsquo;에서 취소 실행 시 당근·매출이
                          웹훅으로 자동 차감됩니다.
                        </span>
                      </>
                    )}
                  </div>
                )}

                {activeEstimate ? (
                  <div className="rounded-2xl border border-violet-200/80 bg-white/90 p-3.5 space-y-2 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="rounded-xl bg-[#fdf7f2] border border-orange-200/70 p-2.5">
                        <span className="text-[10px] font-bold text-slate-500 block">
                          결제 금액
                        </span>
                        <strong className="text-sm font-black text-[#261e3c]">
                          {activeEstimate.paidAmount.toLocaleString("ko-KR")}원
                        </strong>
                      </div>
                      <div className="rounded-xl bg-[#fdf7f2] border border-orange-200/70 p-2.5">
                        <span className="text-[10px] font-bold text-slate-500 block">
                          유료 / 보너스 / 사용
                        </span>
                        <strong className="text-xs font-black text-[#261e3c]">
                          {activeEstimate.paidCoins} / {activeEstimate.bonusCoins} /{" "}
                          <span className="text-rose-600">
                            -{activeEstimate.usedCoins}개
                          </span>
                        </strong>
                      </div>
                      <div className="rounded-xl bg-violet-50/70 border border-violet-200/70 p-2.5">
                        <span className="text-[10px] font-bold text-slate-500 block">
                          권장 환불액
                        </span>
                        <strong className="text-sm font-black text-[#4e3a8f]">
                          {activeEstimate.finalRefundAmount.toLocaleString(
                            "ko-KR"
                          )}
                          원
                        </strong>
                      </div>
                      <div className="rounded-xl bg-rose-50/70 border border-rose-200/70 p-2.5">
                        <span className="text-[10px] font-bold text-slate-500 block">
                          회수 예정 당근
                        </span>
                        <strong className="text-sm font-black text-rose-700">
                          -{activeEstimate.coinsToDeduct}🥕
                        </strong>
                      </div>
                    </div>

                    <div className="whitespace-pre-wrap rounded-xl bg-amber-50/70 border border-amber-200/80 p-3 text-[11.5px] leading-relaxed text-amber-950">
                      {activeEstimate.summaryLines.join("\n")}
                    </div>
                  </div>
                ) : parsedContent.autoReview ? (
                  <div className="whitespace-pre-wrap rounded-2xl border border-amber-200 bg-amber-50/85 p-3.5 text-xs leading-relaxed text-amber-950">
                    {parsedContent.autoReview}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    자동 검토 데이터가 없어 아래 결제/사용 내역을 확인해 주세요.
                  </p>
                )}
              </section>

              {/* 3. 유저 지갑 & 당근 수동 조정 (인라인 +/- 토글) */}
              <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                    <Wallet className="h-4 w-4 text-violet-600" />
                    유저 지갑 · 실시간 잔액
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const seed =
                        detail.wallet?.walletId ||
                        detail.inquiry.contact?.replace(/\D/g, "") ||
                        "";
                      onClose();
                      onJumpToWallet(seed);
                    }}
                    className="rounded-xl border border-violet-200 bg-white px-2.5 py-1 text-[11px] font-bold text-[#4e3a8f] hover:bg-violet-50"
                  >
                    유저·당근 탭에서 보기 →
                  </button>
                </div>

                {detail.wallet ? (
                  <div className="space-y-3 rounded-2xl border border-violet-100 bg-white/90 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-serif text-sm font-black text-[#261e3c]">
                        {detail.wallet.userName}
                      </span>
                      {detail.wallet.isAdAccount && (
                        <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                          무제한 계정 (DB 실잔액 기준)
                        </span>
                      )}
                      {detail.wallet.keeperPhone && (
                        <button
                          type="button"
                          onClick={() =>
                            copyText(detail.wallet!.keeperPhone, "지갑 휴대폰")
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#4e3a8f]"
                        >
                          {detail.wallet.keeperPhone}
                          <Copy className="h-2.5 w-2.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          copyText(detail.wallet!.walletId, "지갑 ID")
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10.5px] text-slate-600"
                      >
                        {detail.wallet.walletId}
                        <Copy className="h-2.5 w-2.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-[#fff4e8] px-3 py-1 font-extrabold text-[#c2410c]">
                        <Coins className="h-3.5 w-3.5 text-amber-500" />
                        현재 보유 당근 {detail.wallet.coins.toLocaleString()}개
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 font-bold text-violet-700">
                        <MessageCircle className="h-3 w-3" />
                        무료 상담권 {detail.wallet.freeChatTickets}장 · 추가수다{" "}
                        {detail.wallet.chatFollowUpCredits}회
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-600">
                        <Sparkles className="h-3 w-3 text-amber-500" />
                        해금 {detail.wallet.unlockedCount}회
                      </span>
                    </div>

                    {/* 예외 상황용 인라인 당근 +/- 수동 조정 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-violet-100/80 pt-2.5">
                      <span className="text-[11px] font-semibold text-slate-500">
                        예외 수동 당근 조정 (웹훅 자동 차감 건은 중복 차감 주의)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={adjustingCoins}
                          onClick={() =>
                            setCoinSign((prev) => (prev === "+" ? "-" : "+"))
                          }
                          title="클릭하여 지급(+) / 차감(-) 전환"
                          className={`inline-flex h-8 w-9 items-center justify-center rounded-xl border text-xs font-black transition ${
                            coinSign === "+"
                              ? "border-orange-300 bg-[#fff4e8] text-[#c2410c]"
                              : "border-rose-300 bg-rose-50 text-rose-700"
                          }`}
                        >
                          {coinSign === "+" ? "+" : "−"}
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="수량"
                          value={coinQty}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw.includes("-")) setCoinSign("-");
                            else if (raw.includes("+")) setCoinSign("+");
                            setCoinQty(raw.replace(/\D/g, "").slice(0, 3));
                          }}
                          className="w-16 rounded-xl border border-violet-200 bg-white px-2.5 py-1.5 text-center text-xs font-bold text-[#261e3c] focus:border-violet-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={adjustingCoins || !coinQtyValid}
                          onClick={() => void handleInlineAdjustCoins()}
                          className={`rounded-xl px-3 py-1.5 text-xs font-bold text-white transition disabled:opacity-40 ${
                            coinSign === "-"
                              ? "bg-rose-600 hover:bg-rose-700"
                              : "bg-[#261e3c] hover:bg-[#3f3160]"
                          }`}
                        >
                          {adjustingCoins
                            ? "처리 중..."
                            : coinQtyValid
                              ? `${coinSign}${parsedCoinQty} 적용`
                              : "적용"}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white/80 p-3.5 text-xs text-slate-500">
                    연결된 휴대폰 지갑을 자동 찾지 못했습니다. 추가 연락처 번호와
                    실제 로그인 휴대폰 번호가 다를 수 있으니 &lsquo;유저·당근&rsquo;
                    탭에서 이름·생년월일로 검색해 주세요.
                  </div>
                )}
              </section>

              {/* 4. 결제 내역 (carrot_charge_intents) & 웹훅 타임라인 */}
              <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                    <CreditCard className="h-4 w-4 text-violet-600" />
                    결제 내역 ({detail.charges.length}건)
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    서버 충전 원장 기준
                  </span>
                </div>

                {detail.charges.length === 0 ? (
                  <p className="rounded-2xl border border-slate-200 bg-white/80 p-3.5 text-xs text-slate-500">
                    이 지갑에 연결된 서버 충전 원장(carrot_charge_intents) 기록이
                    없습니다. (테스트/로컬 결제 또는 다른 번호로 결제했을 수
                    있습니다.)
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {detail.charges.map((ch) => (
                      <div
                        key={ch.refCode}
                        className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                          ch.isTarget
                            ? "border-violet-400 bg-violet-50/60 ring-1 ring-violet-200"
                            : "border-violet-100 bg-white/90"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {ch.isTarget && (
                              <span className="rounded-full bg-gradient-to-r from-[#4e3a8f] to-[#6d42c7] px-2 py-0.5 text-[10px] font-extrabold text-white">
                                이번 환불 대상
                              </span>
                            )}
                            <span className="font-black text-[#261e3c]">
                              {ch.packName} (+{ch.creditedCoins}🥕) ·{" "}
                              {ch.paidAmount.toLocaleString("ko-KR")}원
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                                ch.status === "refunded"
                                  ? "border-rose-200 bg-rose-50 text-rose-700"
                                  : ch.status === "partial_refunded"
                                    ? "border-amber-200 bg-amber-50 text-amber-800"
                                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {ch.status === "refunded"
                                ? "전액 환불됨"
                                : ch.status === "partial_refunded"
                                  ? `부분 환불 -${ch.refundedAmount.toLocaleString("ko-KR")}원`
                                  : "결제 완료"}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            {formatDateTime(ch.completedAt || ch.createdAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {ch.grobleOrderId && (
                            <button
                              type="button"
                              onClick={() =>
                                copyText(ch.grobleOrderId!, "그로블 주문번호")
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2 py-0.5 font-mono text-[10.5px] text-[#261e3c] hover:bg-violet-50"
                            >
                              그로블: {ch.grobleOrderId}
                              <Copy className="h-2.5 w-2.5 text-slate-400" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => copyText(ch.refCode, "참조번호")}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10.5px] text-slate-600 hover:bg-slate-50"
                          >
                            참조: {ch.refCode}
                            <Copy className="h-2.5 w-2.5 text-slate-400" />
                          </button>
                          {ch.consentedAt && (
                            <span className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                              ✓ 약관·청약철회 동의 (
                              {formatDateTime(ch.consentedAt)}
                              {ch.policyVersion ? ` · v${ch.policyVersion}` : ""})
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {detail.webhookEvents.length > 0 && (
                  <div className="rounded-2xl border border-violet-100 bg-white/80 p-3 space-y-1.5">
                    <p className="text-[11px] font-extrabold text-slate-600">
                      그로블 웹훅 수신 이력 ({detail.webhookEvents.length}건)
                    </p>
                    <div className="space-y-1">
                      {detail.webhookEvents.slice(0, 6).map((wh) => (
                        <div
                          key={wh.idempotencyKey}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600"
                        >
                          <span className="font-mono font-bold text-[#4e3a8f]">
                            {wh.eventType}
                          </span>
                          <span className="text-slate-400">
                            {formatDateTime(wh.processedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* 5. 실제 사용 내역 (리포트 열람 + 1:1 AI 상담 + 해금 요약) */}
              <section className="glass-card rounded-3xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                    <BookOpen className="h-4 w-4 text-violet-600" />
                    당근 사용 내역 (팩트체크)
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
                    <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 text-violet-800">
                      리포트 {detail.usage.reports.length}건
                    </span>
                    <span className="rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[#c2410c]">
                      AI 상담 질문 {detail.usage.chatSummary.userMessages}회
                    </span>
                    <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-slate-700">
                      해금 총 {detail.usage.unlockedBreakdown.total}건 (카드{" "}
                      {detail.usage.unlockedBreakdown.todayCards} · 궁합{" "}
                      {detail.usage.unlockedBreakdown.compat} · 리포트{" "}
                      {detail.usage.unlockedBreakdown.reports})
                    </span>
                  </div>
                </div>

                {detail.usage.reports.length > 0 ? (
                  <div className="divide-y divide-violet-100/80 rounded-2xl border border-violet-100 bg-white/90">
                    {detail.usage.reports.slice(0, 10).map((rep) => (
                      <div
                        key={rep.orderCode}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#261e3c]">
                              {MENU_LABEL_MAP[rep.menu] || rep.menu}
                            </span>
                            <span className="text-slate-500">
                              ({rep.userName})
                            </span>
                            <span className="font-mono text-[10px] text-slate-400">
                              {rep.orderCode}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          {rep.payMethod && (
                            <span className="rounded-md bg-violet-50 px-1.5 py-0.5 font-semibold text-violet-700">
                              {rep.payMethod === "ad_free"
                                ? "무제한계정"
                                : rep.payMethod}
                            </span>
                          )}
                          <span>{formatDateTime(rep.createdAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-2xl border border-slate-200 bg-white/80 p-3 text-xs text-slate-500">
                    생성·열람된 유료 사주 리포트 기록이 없습니다.
                  </p>
                )}

                {detail.usage.chatSummary.recentUserPrompts.length > 0 && (
                  <div className="rounded-2xl border border-violet-100 bg-white/90 p-3 space-y-1.5">
                    <p className="text-[11px] font-extrabold text-slate-600">
                      최근 1:1 AI 상담 질문 (총{" "}
                      {detail.usage.chatSummary.userMessages}회 · 최근{" "}
                      {formatDateTime(detail.usage.chatSummary.lastChatAt)})
                    </p>
                    <ul className="space-y-1 text-[11.5px] text-slate-700">
                      {detail.usage.chatSummary.recentUserPrompts.map(
                        (msg, i) => (
                          <li
                            key={i}
                            className="flex items-start justify-between gap-2"
                          >
                            <span className="truncate">• {msg.content}</span>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {formatDateTime(msg.createdAt)}
                            </span>
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                )}
              </section>

              {/* 6. 환불 처리 액션 & 환불 메시지 발송 */}
              <section className="glass-card rounded-3xl border-violet-200/90 p-4 sm:p-5 space-y-3.5">
                <h3 className="font-serif text-sm font-black text-[#261e3c] flex items-center gap-1.5">
                  <Send className="h-4 w-4 text-violet-600" />
                  환불 처리 · 고객 안내 메시지
                </h3>

                {/* 빠른 원클릭 액션 3종: 전액 환불 완료 / 부분 환불 완료 / 환불 불가 */}
                <div className="rounded-2xl border border-violet-100 bg-white/90 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleQuickFullRefund()}
                      className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-extrabold text-white transition disabled:opacity-50"
                    >
                      ✓ 전액 환불 완료
                    </button>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={100}
                        step={10}
                        placeholder="부분환불 금액(원)"
                        value={partialAmountInput}
                        onChange={(e) => setPartialAmountInput(e.target.value)}
                        className="w-32 rounded-xl border border-violet-200 bg-white px-2.5 py-2 text-xs font-bold text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={
                          saving ||
                          !partialAmountInput ||
                          Number(partialAmountInput) <= 0
                        }
                        onClick={() => void handleQuickPartialRefund()}
                        className="rounded-xl bg-amber-600 hover:bg-amber-700 px-3 py-2 text-xs font-extrabold text-white transition disabled:opacity-40"
                      >
                        부분 환불 완료
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleQuickRejectRefund()}
                      className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-extrabold text-white transition disabled:opacity-50"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      환불 불가
                    </button>
                  </div>

                  {/* 환불 불가 사유 빠른 템플릿 */}
                  <div className="space-y-1.5 border-t border-violet-100/80 pt-2.5">
                    <p className="text-[11px] font-bold text-slate-500">
                      환불 불가 사유 템플릿 (클릭 시 아래 메시지에 자동 입력)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {REJECT_PRESETS.map((preset) => (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => {
                            setStatusDraft("환불 불가");
                            setReplyDraft(preset.buildReply());
                          }}
                          className="rounded-full border border-rose-200 bg-rose-50/70 hover:bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 transition"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 자유 편집 환불 메시지 & 상태 저장 */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-black text-[#261e3c]">
                      고객 표시 답변 (내 문의 내역에 즉시 노출)
                    </label>
                    <select
                      value={statusDraft}
                      onChange={(e) => setStatusDraft(e.target.value)}
                      className="rounded-xl border border-violet-200 bg-white px-3 py-1.5 text-xs font-bold text-[#261e3c]"
                    >
                      {REFUND_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={4}
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder="고객에게 안내할 환불 처리 결과 또는 환불 불가 사유를 입력하세요..."
                    className="w-full rounded-2xl border border-violet-200/90 bg-white/95 p-3.5 text-xs sm:text-[13px] leading-relaxed text-[#261e3c] placeholder:text-slate-400 focus:border-violet-500 focus:outline-none resize-y"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="rounded-xl border border-violet-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-violet-50"
                    >
                      닫기
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        void saveInquiryStatus(
                          statusDraft,
                          replyDraft,
                          `상태(${statusDraft})와 안내 답변이 저장되었습니다.`
                        )
                      }
                      className="rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] px-5 py-2 text-xs font-extrabold text-white shadow-xs hover:brightness-110 disabled:opacity-50"
                    >
                      {saving ? "저장 중..." : "상태 · 메시지 저장"}
                    </button>
                  </div>
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>

      {/* 중첩 이미지 확대 라이트박스 (z-[60] > 상세 모달 z-50) */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="이미지 닫기"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImage}
            alt="첨부 스크린샷 원본"
            data-allow-save="true"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl border border-white/20"
          />
        </div>
      )}
    </div>
  );
}
