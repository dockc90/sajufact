"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Info,
  KeyRound,
  MessageSquareText,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import {
  buildExternalBrowserUrl,
  clearPendingOtpState,
  detectInAppBrowser,
  extractSixDigitOtp,
  loadPendingOtpState,
  savePendingOtpState,
  type InAppBrowserInfo,
} from "@/lib/in-app-browser";
import {
  formatKoreanPhoneInput,
  isValidKoreanPhone,
  loadOrderDraft,
  saveOrderAccessToken,
  saveOrderDraft,
  upsertRecentOrderBookmark,
} from "@/lib/order-client";
import type { SanitizedOrder } from "@/lib/order-db";
import type { SanitizedWallet } from "@/lib/wallet-db";
import { saveWalletSession } from "@/lib/wallet-client";
import { getStoredUtm } from "@/lib/utm";

export interface OtpVerifiedPayload {
  phoneMasked: string;
  wallet: SanitizedWallet | null;
  walletToken: string | null;
  orders: Array<SanitizedOrder & { accessToken: string }>;
}

interface PhoneOtpAuthBoxProps {
  title?: string;
  submitLabel?: string;
  compact?: boolean;
  showGuidance?: boolean;
  profile?: {
    name?: string;
    birthDate?: string;
    gender?: "female" | "male";
    calendarType?: "solar" | "lunar";
    birthHour?: string;
  };
  onVerified: (result: OtpVerifiedPayload) => void;
}

export function PhoneOtpAuthBox({
  title = "내 당근 지갑 · 결과지 불러오기",
  submitLabel = "인증 완료",
  compact = false,
  showGuidance = true,
  profile,
  onVerified,
}: PhoneOtpAuthBoxProps) {
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [channelLabel, setChannelLabel] = useState<string>("문자(SMS)");
  const [expiresLeft, setExpiresLeft] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [expiresAtMs, setExpiresAtMs] = useState(0);
  const [cooldownUntilMs, setCooldownUntilMs] = useState(0);

  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [otpConsentAgreed, setOtpConsentAgreed] = useState(false);
  const [canShowAdLogin, setCanShowAdLogin] = useState(
    process.env.NODE_ENV !== "production"
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showAdLogin, setShowAdLogin] = useState(false);
  const [adId, setAdId] = useState("");
  const [adPw, setAdPw] = useState("");
  const [adLoading, setAdLoading] = useState(false);
  const [inAppInfo, setInAppInfo] = useState<InAppBrowserInfo | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [focusTrigger, setFocusTrigger] = useState(0);
  const adRevealTapCountRef = useRef(0);
  const adRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const lastAutoSubmittedCodeRef = useRef<string | null>(null);

  const handleGuidanceSecretTap = () => {
    if (canShowAdLogin) return;
    if (adRevealTimerRef.current) {
      clearTimeout(adRevealTimerRef.current);
      adRevealTimerRef.current = null;
    }
    adRevealTapCountRef.current += 1;
    if (adRevealTapCountRef.current >= 5) {
      adRevealTapCountRef.current = 0;
      setCanShowAdLogin(true);
      return;
    }
    adRevealTimerRef.current = setTimeout(() => {
      adRevealTapCountRef.current = 0;
      adRevealTimerRef.current = null;
    }, 1500);
  };

  const handleAdAccountLogin = async () => {
    if (!adId.trim() || !adPw) {
      setErrorMsg("테스트 계정 아이디와 비밀번호를 모두 입력해 주세요.");
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setAdLoading(true);
    try {
      const res = await fetch("/api/auth/test-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id: adId.trim(), password: adPw, profile }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        phoneMasked?: string;
        wallet?: SanitizedWallet | null;
        walletToken?: string | null;
        orders?: Array<SanitizedOrder & { accessToken: string }>;
      };
      if (!res.ok || !data.ok) {
        setErrorMsg(data.error || "아이디 또는 비밀번호가 올바르지 않습니다.");
        return;
      }
      if (data.wallet && data.walletToken) {
        saveWalletSession({
          walletId: data.wallet.walletId,
          walletToken: data.walletToken,
          phoneMasked: data.wallet.phoneMasked,
        });
      }
      const orders = data.orders || [];
      for (const item of orders) {
        if (item.accessToken) {
          saveOrderAccessToken(item.orderCode, item.accessToken);
        }
        upsertRecentOrderBookmark({
          orderCode: item.orderCode,
          userName: item.userName,
          birthDate: item.birthDate,
          menu: item.menu,
          dominantElement: item.dominantElement,
          oneLineFact: item.report?.oneLineFact,
          paidPlan: item.paidPlan,
          hasPin: item.hasPin,
          phoneMasked: item.phoneMasked,
          createdAt: item.createdAt,
          visitedAt: new Date().toISOString(),
        });
      }
      onVerified({
        phoneMasked: data.phoneMasked || "",
        wallet: data.wallet ?? null,
        walletToken: data.walletToken ?? null,
        orders,
      });
    } catch {
      setErrorMsg("테스트 계정 로그인 요청 중 오류가 발생했습니다.");
    } finally {
      setAdLoading(false);
    }
  };

  useEffect(() => {
    queueMicrotask(() => {
      const draft = loadOrderDraft();
      if (draft.phone) {
        setPhone(formatKoreanPhoneInput(draft.phone));
      }
      if (typeof window !== "undefined") {
        setInAppInfo(detectInAppBrowser());
        const params = new URLSearchParams(window.location.search);
        if (params.get("ad_login") === "1") {
          setCanShowAdLogin(true);
        }
      }
      // 3분 이내에 발송해 둔 OTP 상태가 있으면 새로고침·재진입 시 6자리 입력창 자동 복구
      const pending = loadPendingOtpState();
      if (pending) {
        const now = Date.now();
        const nextExp = Math.max(0, Math.ceil((pending.expiresAtMs - now) / 1000));
        const nextCool =
          pending.cooldownUntilMs > now
            ? Math.ceil((pending.cooldownUntilMs - now) / 1000)
            : 0;
        if (nextExp > 0) {
          setPhone(formatKoreanPhoneInput(pending.phone));
          setOtpConsentAgreed(true);
          setChannelLabel(pending.channelLabel);
          setCodeSent(true);
          setExpiresLeft(nextExp);
          setCooldownLeft(nextCool);
          setExpiresAtMs(pending.expiresAtMs);
          setCooldownUntilMs(nextCool > 0 ? pending.cooldownUntilMs : 0);
          setInfoMsg(
            "이전에 요청한 인증번호 입력 화면을 복구했어요. 받으신 6자리 숫자를 입력해 주세요."
          );
        }
      }
    });
    return () => {
      if (adRevealTimerRef.current) {
        clearTimeout(adRevealTimerRef.current);
        adRevealTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (expiresAtMs <= 0 && cooldownUntilMs <= 0) return;
    const syncTimers = () => {
      const now = Date.now();
      const nextExp = expiresAtMs > now ? Math.ceil((expiresAtMs - now) / 1000) : 0;
      const nextCool =
        cooldownUntilMs > now ? Math.ceil((cooldownUntilMs - now) / 1000) : 0;
      setExpiresLeft(nextExp);
      setCooldownLeft(nextCool);
      if (nextExp === 0) {
        clearPendingOtpState();
      }
      if (nextExp === 0 && nextCool === 0) {
        setExpiresAtMs(0);
        setCooldownUntilMs(0);
      }
    };
    const timer = setInterval(syncTimers, 500);
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncTimers();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [expiresAtMs, cooldownUntilMs]);

  const handlePhoneChange = (raw: string) => {
    const formatted = formatKoreanPhoneInput(raw);
    setPhone(formatted);
    setErrorMsg(null);
    saveOrderDraft({ phone: formatted });
  };

  const handleSendOtp = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (!otpConsentAgreed) {
      setErrorMsg(
        "본인확인 및 지갑 복구를 위한 개인정보 수집·위탁 및 만 14세 이상 확인에 동의해 주세요."
      );
      return;
    }

    if (!isValidKoreanPhone(phone)) {
      setErrorMsg("휴대폰 번호(숫자 10~11자리)를 정확히 입력해 주세요.");
      return;
    }

    setSending(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ phone }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        phoneMasked?: string;
        channel?: "sms" | "test_mock" | "none";
        expiresInSeconds?: number;
        cooldownSeconds?: number;
        retryAfterSeconds?: number;
      };

      if (!res.ok || !data.ok) {
        if (res.status === 429 && data.retryAfterSeconds) {
          const coolSec = Math.min(60, data.retryAfterSeconds);
          setCooldownLeft(coolSec);
          setCooldownUntilMs(Date.now() + coolSec * 1000);
        }
        setErrorMsg(data.error || "인증번호를 발송하지 못했습니다.");
        return;
      }

      const chText = "문자(SMS)";
      const expSec = data.expiresInSeconds ?? 180;
      const coolSec = data.cooldownSeconds ?? 60;
      const now = Date.now();
      setChannelLabel(chText);
      setCodeSent(true);
      setCode("");
      lastAutoSubmittedCodeRef.current = null;
      setExpiresLeft(expSec);
      setCooldownLeft(coolSec);
      setExpiresAtMs(now + expSec * 1000);
      setCooldownUntilMs(now + coolSec * 1000);
      savePendingOtpState({
        phone,
        phoneMasked: data.phoneMasked || undefined,
        channelLabel: chText,
        expiresAtMs: now + expSec * 1000,
        cooldownUntilMs: now + coolSec * 1000,
      });
      setInfoMsg(
        `${data.phoneMasked || phone} 번호로 6자리 인증번호를 발송했어요. (3분 이내 입력)`
      );
      setFocusTrigger((n) => n + 1);
    } catch {
      setErrorMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSending(false);
    }
  };

  const verifyOtpCode = useCallback(
    async (targetCode: string) => {
      setErrorMsg(null);

      if (!isValidKoreanPhone(phone)) {
        setErrorMsg("휴대폰 번호를 정확히 입력해 주세요.");
        return;
      }
      if (!/^\d{6}$/.test(targetCode)) {
        setErrorMsg("수신하신 숫자 6자리 인증번호를 입력해 주세요.");
        return;
      }

      setVerifying(true);
      try {
        const res = await fetch("/api/auth/otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            phone,
            code: targetCode,
            profile,
            utm: getStoredUtm(),
          }),
        });

        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          phoneMasked?: string;
          wallet?: SanitizedWallet | null;
          walletToken?: string | null;
          orders?: Array<SanitizedOrder & { accessToken: string }>;
        };

        if (!res.ok || !data.ok) {
          setErrorMsg(data.error || "인증번호가 일치하지 않습니다.");
          return;
        }

        clearPendingOtpState();

        if (data.wallet && data.walletToken) {
          saveWalletSession({
            walletId: data.wallet.walletId,
            walletToken: data.walletToken,
            phoneMasked: data.wallet.phoneMasked,
          });
        }

        const orders = data.orders || [];
        for (const item of orders) {
          if (item.accessToken) {
            saveOrderAccessToken(item.orderCode, item.accessToken);
          }
          upsertRecentOrderBookmark({
            orderCode: item.orderCode,
            userName: item.userName,
            birthDate: item.birthDate,
            menu: item.menu,
            dominantElement: item.dominantElement,
            oneLineFact: item.report?.oneLineFact,
            paidPlan: item.paidPlan,
            hasPin: item.hasPin,
            phoneMasked: item.phoneMasked,
            createdAt: item.createdAt,
            visitedAt: new Date().toISOString(),
          });
        }

        setCode("");
        onVerified({
          phoneMasked: data.phoneMasked || "",
          wallet: data.wallet ?? null,
          walletToken: data.walletToken ?? null,
          orders,
        });
      } catch {
        setErrorMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
      } finally {
        setVerifying(false);
      }
    },
    [onVerified, phone, profile]
  );

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyOtpCode(code);
  };

  // 인증번호 입력칸이 마운트된 뒤 안전하게 자동 포커스 (모바일 키보드 & 원탭 OTP 자동완성 유도)
  useEffect(() => {
    if (!codeSent || focusTrigger === 0) return;
    const raf = requestAnimationFrame(() => {
      otpInputRef.current?.focus({ preventScroll: false });
    });
    const tid = setTimeout(() => {
      otpInputRef.current?.focus({ preventScroll: false });
    }, 120);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(tid);
    };
  }, [codeSent, focusTrigger]);

  // WebOTP API (Android Chrome / Samsung Internet SMS 자동 수신·입력)
  useEffect(() => {
    if (!codeSent || expiresAtMs <= Date.now()) return;
    if (
      typeof window === "undefined" ||
      !("OTPCredential" in window) ||
      !navigator.credentials?.get
    ) {
      return;
    }

    const abortController = new AbortController();
    const getCredentials = navigator.credentials.get.bind(
      navigator.credentials
    ) as (options: {
      otp: { transport: string[] };
      signal: AbortSignal;
    }) => Promise<{ code?: string } | null>;

    getCredentials({
      otp: { transport: ["sms"] },
      signal: abortController.signal,
    })
      .then((cred) => {
        const extracted = extractSixDigitOtp(cred?.code || "");
        if (extracted.length === 6) {
          setCode(extracted);
          setErrorMsg(null);
        }
      })
      .catch(() => {
        // 사용자 취소·미지원·Abort 시 조용히 무시
      });

    return () => {
      abortController.abort();
    };
  }, [codeSent, expiresAtMs]);

  // 6자리 숫자 완성 시 자동 인증 제출 (중복·실패 무한루프 방지)
  useEffect(() => {
    if (
      !codeSent ||
      verifying ||
      expiresLeft <= 0 ||
      code.length !== 6 ||
      !isValidKoreanPhone(phone)
    ) {
      return;
    }
    if (lastAutoSubmittedCodeRef.current === code) {
      return;
    }
    lastAutoSubmittedCodeRef.current = code;
    void verifyOtpCode(code);
  }, [code, codeSent, expiresLeft, phone, verifyOtpCode, verifying]);

  const handlePasteFromClipboard = async () => {
    setErrorMsg(null);
    if (typeof navigator === "undefined" || !navigator.clipboard?.readText) {
      otpInputRef.current?.focus();
      setErrorMsg("입력창을 길게 눌러 인증번호를 붙여넣어 주세요.");
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      const extracted = extractSixDigitOtp(text);
      if (extracted.length === 6) {
        lastAutoSubmittedCodeRef.current = null;
        setCode(extracted);
      } else {
        otpInputRef.current?.focus();
        setErrorMsg("복사된 내용에서 6자리 숫자를 찾지 못했어요. 직접 입력해 주세요.");
      }
    } catch {
      otpInputRef.current?.focus();
      setErrorMsg("클립보드 접근이 거부되었어요. 입력창을 길게 눌러 붙여넣어 주세요.");
    }
  };

  const handleOpenExternalBrowser = () => {
    if (typeof window === "undefined" || !inAppInfo) return;
    const externalUrl = buildExternalBrowserUrl(window.location.href, inAppInfo);
    if (externalUrl) {
      window.location.href = externalUrl;
    }
  };

  const handleCopyCurrentUrl = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className={compact ? "space-y-2.5 text-left" : "space-y-3 text-left"}>
      {title && (
        <div className="flex items-center justify-between gap-2">
          <p className="font-serif text-xs sm:text-sm font-black text-[#261e3c] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#5c489b] shrink-0" />
            <span>{title}</span>
          </p>
          <span className="rounded-full bg-violet-100 text-violet-800 px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap">
            비밀번호 없음
          </span>
        </div>
      )}

      {showGuidance && (
        <div
          onClick={handleGuidanceSecretTap}
          className="rounded-2xl bg-gradient-to-r from-[#fff4e8] via-[#fdf3fa] to-[#f5efff] border border-violet-200/80 p-3 text-[11px] text-slate-700 leading-relaxed space-y-1 break-keep select-none touch-manipulation"
        >
          <p className="font-black text-[#261e3c] flex items-center gap-1">
            <Info className="w-3.5 h-3.5 text-[#5c489b] shrink-0" />
            <span>달토사주 지갑 자동 보관 · 기기 복구 안내</span>
          </p>
          <p>
            • 첫 결제는 사전 로그인 없이 바로 결제해도{" "}
            <strong className="text-[#4c3787]">
              결제창 인증 번호로 지갑이 자동 연결(180일 유지)
            </strong>
            됩니다.
          </p>
          <p>
            • 다른 기기에서 접속했거나 브라우저 캐시가 초기화된 경우,{" "}
            <strong className="text-[#4c3787]">
              결제했던 번호로 6자리 문자 인증 한 번
            </strong>
            만 하면 보유 당근 · 사주 결과지 · 1:1 상담 내역이 100% 그대로 복구됩니다.
          </p>
          <p>
            • 한 번 연결되면{" "}
            <strong className="text-[#4c3787]">
              이 기기에서 최대 180일간 로그인 상태가 자동 유지
            </strong>
            되어 다시 인증하지 않고 바로 이용하실 수 있어요.
          </p>
        </div>
      )}

      {inAppInfo && (
        <div className="rounded-xl bg-amber-50/90 border border-amber-200/90 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-amber-900 break-keep">
          <span className="font-semibold leading-snug">
            {inAppInfo.kind === "kakaotalk"
              ? "카톡 화면에서 인증번호를 보면 페이지가 닫힐 수 있어요."
              : inAppInfo.canAutoRedirect
                ? `${inAppInfo.label} 화면에서는 로그인 유지가 끊길 수 있어요.`
                : `${inAppInfo.label}에서는 우측 상단 ··· → Safari로 열면 로그인 유지가 더 안정적이에요.`}
          </span>
          {inAppInfo.canAutoRedirect ? (
            <button
              type="button"
              onClick={handleOpenExternalBrowser}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#4e3a8f] text-white px-2.5 py-1 text-[10.5px] font-black hover:brightness-110 transition whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>외부 브라우저</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleCopyCurrentUrl()}
              className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#4e3a8f] text-white px-2.5 py-1 text-[10.5px] font-black hover:brightness-110 transition whitespace-nowrap"
            >
              {linkCopied ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>주소 복사</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-2">
        {/* 1행: 휴대폰 번호 + 인증번호 받기 (320~375px 모바일 잘림 방지) */}
        <div className="flex items-center gap-2 w-full">
          <div className="relative flex-1 min-w-0">
            <Smartphone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-violet-400" />
            <input
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              value={phone}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder="휴대폰 번호 (010-1234-5678)"
              className="w-full min-w-0 pl-9 pr-3 py-2.5 rounded-xl bg-white border border-violet-200 text-xs sm:text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b]"
            />
          </div>
          <button
            type="button"
            disabled={
              sending ||
              cooldownLeft > 0 ||
              !isValidKoreanPhone(phone) ||
              !otpConsentAgreed
            }
            onClick={() => void handleSendOtp()}
            className={`shrink-0 whitespace-nowrap px-3.5 py-2.5 rounded-xl text-xs font-black transition flex items-center gap-1 ${
              codeSent
                ? "bg-[#261e3c] text-[#f7d78c] hover:bg-[#352954] disabled:opacity-75"
                : "border border-violet-300 bg-violet-50 hover:bg-violet-100 disabled:opacity-50 text-[#4c3787]"
            }`}
          >
            {sending
              ? "발송 중..."
              : cooldownLeft > 0
                ? `재전송 (${cooldownLeft}초)`
                : codeSent
                  ? "재전송"
                  : "인증번호 받기"}
          </button>
        </div>

        {/* 개인정보보호법 제15조·제22조·제26조: 휴대폰 OTP 수집·위탁 및 만 14세 확인 동의 */}
        <label className="flex items-start gap-2 rounded-xl bg-violet-50/60 border border-violet-100 px-3 py-2 cursor-pointer text-[10.5px] text-slate-600 leading-snug break-keep">
          <input
            type="checkbox"
            checked={otpConsentAgreed}
            onChange={(e) => {
              setOtpConsentAgreed(e.target.checked);
              if (e.target.checked) setErrorMsg(null);
            }}
            className="mt-0.5 accent-[#6d4db8] w-3.5 h-3.5 shrink-0 rounded"
          />
          <span>
            <strong className="text-[#4c3787]">[필수]</strong> 만 14세 이상이며
            본인확인·당근 지갑 복구(180일 쿠키)를 위한 휴대폰 번호 수집·이용,
            문자 발송 위탁(솔라피) 및 국외 클라우드 보관(Supabase)에 동의합니다.{" "}
            <Link
              href="/privacy"
              target="_blank"
              className="underline font-bold text-[#5c489b]"
            >
              개인정보처리방침
            </Link>
            {" · "}
            <Link
              href="/terms"
              target="_blank"
              className="underline font-bold text-[#5c489b]"
            >
              이용약관
            </Link>
          </span>
        </label>

        {/* 2행: 인증번호 발송 후 나타나는 6자리 입력 강조 카드 (iOS/Android 원탭 자동완성 one-time-code) */}
        {codeSent && (
          <div className="rounded-2xl bg-gradient-to-b from-[#fffaf0] to-[#fff4e8] border-2 border-[#e5c998]/90 p-3 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11.5px] sm:text-xs font-black text-[#261e3c] flex items-center gap-1.5">
                <MessageSquareText className="w-3.5 h-3.5 text-[#b54872] shrink-0" />
                <span>{channelLabel}로 6자리 인증번호를 보냈어요</span>
              </p>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums ${
                  expiresLeft > 0
                    ? "bg-[#261e3c] text-[#f7d78c]"
                    : "bg-rose-600 text-white"
                }`}
              >
                {expiresLeft > 0 ? formatTimer(expiresLeft) : "만료"}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full">
              <input
                ref={otpInputRef}
                name="one-time-code"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                enterKeyHint="done"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  const nextCode = extractSixDigitOtp(e.target.value);
                  if (nextCode !== code) {
                    lastAutoSubmittedCodeRef.current = null;
                  }
                  setCode(nextCode);
                  setErrorMsg(null);
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData("text") || "";
                  const extracted = extractSixDigitOtp(pasted);
                  if (extracted) {
                    e.preventDefault();
                    lastAutoSubmittedCodeRef.current = null;
                    setCode(extracted);
                    setErrorMsg(null);
                  }
                }}
                placeholder="인증번호 6자리 입력"
                className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border-2 border-[#261e3c]/80 text-sm sm:text-base font-black tracking-[0.22em] text-[#261e3c] placeholder:tracking-normal placeholder:font-semibold placeholder:text-slate-400 focus:outline-none focus:border-[#5c489b] focus:ring-2 focus:ring-[#f7d78c]/70"
              />
              <button
                type="submit"
                disabled={verifying || code.length < 6 || expiresLeft === 0}
                className="shrink-0 whitespace-nowrap px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 disabled:opacity-50 text-white text-xs sm:text-sm font-black shadow-sm transition"
              >
                {verifying ? "확인 중..." : submitLabel}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p
                className={`text-[10.5px] leading-snug break-keep flex items-start gap-1 ${
                  expiresLeft === 0
                    ? "text-rose-700 font-bold"
                    : "text-[#5b4c6f] font-semibold"
                }`}
              >
                {expiresLeft > 0 && (
                  <Sparkles className="w-3 h-3 shrink-0 mt-0.5 text-[#c2410c]" />
                )}
                <span>
                  {expiresLeft === 0
                    ? "인증번호 유효시간이 만료되었어요. 위 '재전송' 버튼을 눌러 새 인증번호를 받아주세요."
                    : "문자 알림창의 6자리 숫자를 입력하면 자동으로 인증됩니다."}
                </span>
              </p>
              {expiresLeft > 0 && code.length < 6 && (
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white/90 hover:bg-violet-50 px-2 py-1 text-[10.5px] font-extrabold text-[#4c3787] transition whitespace-nowrap"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  <span>붙여넣기</span>
                </button>
              )}
            </div>
          </div>
        )}
      </form>

      {infoMsg && !errorMsg && (
        <div className="rounded-xl bg-[#f4f0ff] border border-[#ddd2f7] px-3 py-2 text-[11px] font-bold text-[#3f2c7a] flex items-start gap-1.5 break-keep">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#5c489b]" />
          <span>{infoMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11.5px] font-bold text-rose-700 flex items-start gap-1.5 break-keep">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 마케팅·광고 무료계정 로그인 (로컬 개발, ?ad_login=1, 또는 간편 로그인 안내 5회 연속 탭 전용 — 일반 소비자 노출 차단) */}
      {canShowAdLogin && (
        <div className="pt-1 border-t border-violet-100/80">
          <button
            type="button"
            onClick={() => {
              setShowAdLogin((v) => !v);
              setErrorMsg(null);
            }}
            className="w-full py-1.5 text-[11px] font-semibold text-slate-400 hover:text-[#5c489b] inline-flex items-center justify-center gap-1 transition"
          >
            <KeyRound className="w-3 h-3" />
            <span>{showAdLogin ? "테스트 계정 로그인 닫기" : "테스트 계정 로그인"}</span>
          </button>

          {showAdLogin && (
            <div className="mt-2 rounded-xl bg-violet-50/60 border border-violet-200/80 p-3 space-y-2">
              <input
                type="text"
                value={adId}
                onChange={(e) => {
                  setAdId(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="테스트 계정 아이디"
                autoComplete="username"
                className="w-full px-3 py-2 rounded-lg bg-white border border-violet-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#5c489b]"
              />
              <input
                type="password"
                value={adPw}
                onChange={(e) => {
                  setAdPw(e.target.value);
                  setErrorMsg(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAdAccountLogin();
                  }
                }}
                placeholder="테스트 계정 비밀번호"
                autoComplete="current-password"
                className="w-full px-3 py-2 rounded-lg bg-white border border-violet-200 text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#5c489b]"
              />
              <button
                type="button"
                disabled={adLoading}
                onClick={() => void handleAdAccountLogin()}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#4e3a8f] via-[#6d42c7] to-[#b54872] hover:brightness-105 disabled:opacity-50 text-white text-xs font-black shadow-sm transition"
              >
                {adLoading ? "인증 중..." : "테스트 계정 로그인"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
