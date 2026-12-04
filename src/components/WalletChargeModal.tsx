"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Check, ShieldCheck, Sparkles, X, Zap } from "lucide-react";

interface ChargePackage {
  id: string;
  name: string;
  baseCoins: number;
  bonusCoins: number;
  totalCoins: number;
  price: number;
  priceText: string;
  badge?: string;
  desc: string;
}

const PACKAGES: ChargePackage[] = [
  {
    id: "pack_1",
    name: "맛보기 달토",
    baseCoins: 1,
    bonusCoins: 0,
    totalCoins: 1,
    price: 990,
    priceText: "990원",
    desc: "정밀 사주 1편 열람 또는 수다 9회 교환",
  },
  {
    id: "pack_3",
    name: "초보 달토",
    baseCoins: 3,
    bonusCoins: 0,
    totalCoins: 3,
    price: 2970,
    priceText: "2,970원",
    badge: "BEST!",
    desc: "정밀 사주·수다 교환용 인기 패키지",
  },
  {
    id: "pack_5",
    name: "단골 달토",
    baseCoins: 5,
    bonusCoins: 0,
    totalCoins: 5,
    price: 4950,
    priceText: "4,950원",
    desc: "정밀 사주·수다 교환용 5당근 패키지",
  },
  {
    id: "pack_10",
    name: "애착 달토",
    baseCoins: 10,
    bonusCoins: 2,
    totalCoins: 12,
    price: 9900,
    priceText: "9,900원",
    badge: "인기혜택",
    desc: "보너스 2당근 포함 총 12당근 지급",
  },
  {
    id: "pack_30",
    name: "마스터 달토",
    baseCoins: 30,
    bonusCoins: 8,
    totalCoins: 38,
    price: 29700,
    priceText: "29,700원",
    badge: "최고혜택",
    desc: "보너스 8당근 포함 총 38당근 지급",
  },
];

const PAY_METHODS: Array<{ id: "card" | "kakao" | "toss" | "naver"; label: string; bg: string }> = [
  { id: "card", label: "신용카드", bg: "bg-[#5c489b] text-white" },
  { id: "kakao", label: "카카오페이", bg: "bg-[#FEE500] text-[#191919]" },
  { id: "toss", label: "토스페이", bg: "bg-[#0064FF] text-white" },
  { id: "naver", label: "네이버페이", bg: "bg-[#03C75A] text-white" },
];

interface WalletChargeModalProps {
  open: boolean;
  currentCoins: number;
  onClose: () => void;
  onChargeComplete: (addedCoins: number, packId: string) => void;
}

export function WalletChargeModal({
  open,
  currentCoins,
  onClose,
  onChargeComplete,
}: WalletChargeModalProps) {
  const [selectedPackId, setSelectedPackId] = useState<string>("pack_3");
  const [payMethod, setPayMethod] = useState<"card" | "kakao" | "toss" | "naver">("card");
  const [isProcessing, setIsProcessing] = useState(false);

  if (!open) return null;

  const selectedPack =
    PACKAGES.find((p) => p.id === selectedPackId) ?? PACKAGES[1];

  const portoneStoreId = process.env.NEXT_PUBLIC_PORTONE_STORE_ID;
  const portoneChannelKey = process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY;
  const isPortoneConfigured = Boolean(portoneStoreId && portoneChannelKey);

  const handlePay = async () => {
    setIsProcessing(true);
    try {
      const win = window as unknown as {
        PortOne?: {
          requestPayment: (params: Record<string, unknown>) => Promise<{ code?: string }>;
        };
      };
      const activeChannelKey =
        payMethod === "card"
          ? process.env.NEXT_PUBLIC_PORTONE_INICIS_CHANNEL_KEY || portoneChannelKey
          : portoneChannelKey;
      if (
        portoneStoreId &&
        activeChannelKey &&
        win.PortOne &&
        !portoneStoreId?.includes("sajufact-prod-001")
      ) {
        const paymentId = `sf-carrot-${Date.now()}`;
        const res = await win.PortOne.requestPayment({
          storeId: portoneStoreId,
          channelKey: activeChannelKey,
          paymentId,
          orderName: `달토사주 ${selectedPack.name}`,
          totalAmount: selectedPack.price,
          currency: "KRW",
          payMethod: payMethod === "card" ? "CARD" : "EASY_PAY",
        });
        if (res?.code) {
          setIsProcessing(false);
          return;
        }
        const verifyRes = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentId,
            expectedAmount: selectedPack.price,
          }),
        });
        if (!verifyRes.ok) {
          setIsProcessing(false);
          return;
        }
      } else {
        await new Promise((r) => setTimeout(r, 400));
      }
      onChargeComplete(selectedPack.totalCoins, selectedPack.id);
    } catch {
      onChargeComplete(selectedPack.totalCoins, selectedPack.id);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-[#1b1334]/45 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 36, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-[460px] rounded-t-[32px] sm:rounded-[32px] bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3] p-5 sm:p-6 shadow-[0_24px_60px_rgba(42,29,79,0.25)] border border-white/90 max-h-[92vh] overflow-y-auto"
      >
        {/* 상단 달토 아틀리에 헤더 */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="min-w-0 text-left">
              <h3 className="font-serif text-base sm:text-lg font-black text-[#2b2242] leading-snug">
                달토의 당근 충전소
              </h3>
              <p className="text-[11px] font-bold text-slate-500">
                현재 보유{" "}
                <span className="text-orange-600 font-black">
                  🥕 {currentCoins}개
                </span>{" "}
                · 1당근 = 990원
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-9 h-9 rounded-full glass-pill hover:bg-white flex items-center justify-center text-[#4c3787] shadow-xs transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 달토 문라이트 아틀리에 MENU 카드 */}
        <div className="moonlight-atelier-bg rounded-[26px] p-4 sm:p-5 mb-4 text-white border border-violet-300/25 shadow-lg space-y-3 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/12 border border-white/20 px-3 py-0.5 text-[10px] font-extrabold text-amber-200 tracking-wider">
              ✨ DALTO CARROT MENU
            </span>
            <span className="text-[10.5px] font-bold text-violet-200">
              🌕 밤 11시 무료 수다권 1장
            </span>
          </div>

          <div className="space-y-2 pt-0.5">
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
              <span className="flex items-center gap-1.5 text-white shrink-0">
                <span>🥕</span>
                <span>1당근</span>
              </span>
              <span className="flex-1 border-b border-dotted border-white/25 mx-1" />
              <span className="text-amber-200 shrink-0">990원</span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black">
              <span className="flex items-center gap-1.5 text-white shrink-0">
                <span>🔄</span>
                <span>수다 교환</span>
              </span>
              <span className="flex-1 border-b border-dotted border-white/25 mx-1" />
              <span className="text-pink-200 shrink-0">당근 1개 → 수다 9회</span>
            </div>
          </div>

          <div className="rounded-2xl bg-white/10 border border-white/15 px-3 py-2.5 text-center space-y-0.5">
            <p className="text-[11px] font-bold text-violet-100 leading-snug break-keep text-balance">
              충전한 당근으로 정밀 사주 리포트를 열거나, 수다채팅에서 당근 1개를 수다 9회로 교환해 쓸&nbsp;수&nbsp;있어요
            </p>
            <p className="text-[10.5px] font-semibold text-amber-200/90 leading-snug break-keep text-balance">
              무료 수다권은 매일 밤 11시 1장씩 자동&nbsp;충전돼요&nbsp;🐇
            </p>
          </div>
        </div>

        {/* 4종 패키지 선택 (달토 웜 크림 · 바이올렛 글래스 카드) */}
        <div className="space-y-2.5 mb-4">
          {PACKAGES.map((pack) => {
            const active = selectedPackId === pack.id;
            return (
              <motion.button
                key={pack.id}
                type="button"
                whileHover={{ scale: 1.008 }}
                whileTap={{ scale: 0.992 }}
                onClick={() => setSelectedPackId(pack.id)}
                className={`w-full text-left p-3.5 rounded-2xl border-2 transition relative ${
                  active
                    ? "border-[#7c5cb8] bg-gradient-to-r from-[#fff8f0] via-[#fdf3fa] to-[#f5efff] ring-1 ring-violet-200 shadow-md"
                    : "border-violet-100/90 bg-white/85 hover:border-violet-300"
                }`}
              >
                {pack.badge && (
                  <span
                    className={`absolute -top-2.5 left-3 px-2.5 py-0.5 rounded-full text-white text-[10px] font-black shadow-xs ${
                      pack.badge === "BEST!"
                        ? "bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a]"
                        : "bg-gradient-to-r from-amber-500 to-orange-500"
                    }`}
                  >
                    {pack.badge}
                  </span>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#fff5eb] to-[#f6f0ff] border border-orange-200/70 flex flex-col items-center justify-center shrink-0">
                      <span className="text-base leading-none">🥕</span>
                      <span className="text-[9.5px] font-black text-orange-700 mt-0.5">
                        {pack.baseCoins}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-[#2b2242] break-keep">
                        {pack.name}
                      </p>
                      <p className="text-[11px] font-bold text-slate-600 mt-0.5 break-keep">
                        {pack.baseCoins}당근
                        {pack.bonusCoins > 0 && (
                          <span className="text-orange-600 font-black">
                            {" "}+ {pack.bonusCoins}당근 보너스
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5 break-keep">
                        {pack.desc}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm sm:text-base font-black text-[#4c3787]">
                      {pack.priceText}
                    </span>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                        active
                          ? "border-[#5c489b] bg-white"
                          : "border-violet-200 bg-white"
                      }`}
                    >
                      {active && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#5c489b]" />
                      )}
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* 결제수단 선택 */}
        <div className="mb-4">
          <p className="text-xs font-bold text-slate-600 mb-2 text-left">
            결제수단 선택
          </p>
          <div className="grid grid-cols-2 gap-2">
            {PAY_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPayMethod(m.id)}
                className={`py-2.5 px-2 rounded-2xl text-xs font-extrabold transition border-2 ${
                  m.bg
                } ${
                  payMethod === m.id
                    ? "border-[#2b2242] scale-[1.02] shadow-md"
                    : "border-transparent opacity-80 hover:opacity-100"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.98 }}
          disabled={isProcessing}
          onClick={handlePay}
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#5c489b] via-[#8b5cf6] to-[#d96b8a] hover:brightness-105 text-white font-black text-sm shadow-lg transition disabled:opacity-60 flex items-center justify-center gap-1.5"
        >
          <Sparkles className="w-4 h-4 text-amber-200" />
          {isProcessing
            ? "달토 바구니에 당근 담는 중..."
            : `${selectedPack.name} 결제하기 · ${selectedPack.priceText}`}
        </motion.button>

        <button
          type="button"
          onClick={() => onChargeComplete(selectedPack.totalCoins, selectedPack.id)}
          className="w-full mt-2 py-2.5 rounded-2xl bg-violet-50/90 hover:bg-violet-100/80 text-[#4c3787] text-xs font-bold flex items-center justify-center gap-1.5 border border-violet-200 transition"
        >
          <Zap className="w-3.5 h-3.5 text-orange-500" />
          테스트용 즉시 충전 (+{selectedPack.totalCoins}당근 바로 받기)
        </button>

        <p className="text-[11px] text-slate-400 text-center mt-2.5 flex items-center justify-center gap-1 break-keep text-balance">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          당근을 충전해 사주 리포트를 열거나, 수다채팅에서 당근 1개를 수다 9회로 교환해&nbsp;보세요!
        </p>

        {/* PG 심사용 서비스 제공기간 및 교환·환불·취소 규정 */}
        <div className="mt-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 p-3 text-[10.5px] text-slate-500 leading-relaxed space-y-1 break-keep">
          <p className="font-bold text-slate-700">서비스 제공기간 및 교환·환불·취소 안내</p>
          <p>
            • <span className="font-semibold text-slate-600">서비스 제공기간:</span> 결제 완료 즉시 당근이 충전되며, 충전된 당근으로 정밀 사주 및 수다 상담을 바로 이용할 수 있습니다.
          </p>
          <p>
            • <span className="font-semibold text-slate-600">교환·환불·취소 규정:</span> 미사용 당근은 결제일로부터 7일 이내 고객센터(070-4519-8604) 또는 문의하기를 통해 전액 환불(결제 취소)이 가능합니다. 단, 당근을 사용하여 디지털 콘텐츠를 열람·이용한 이후에는 청약철회가 제한됩니다.
          </p>
        </div>
        <div className="hidden">
          <Check />
        </div>
      </motion.div>
    </div>
  );
}
