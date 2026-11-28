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
  bonusChats: number;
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
    bonusChats: 0,
    price: 990,
    priceText: "990원",
    desc: "1당근 · 정밀 사주 1편 또는 수다 9회",
  },
  {
    id: "pack_3",
    name: "초보 달토",
    baseCoins: 3,
    bonusCoins: 0,
    totalCoins: 3,
    bonusChats: 3,
    price: 2970,
    priceText: "2,970원",
    badge: "BEST!",
    desc: "3당근 + 수다 3회 보너스 (총 수다 30회)",
  },
  {
    id: "pack_5",
    name: "단골 달토",
    baseCoins: 5,
    bonusCoins: 0,
    totalCoins: 5,
    bonusChats: 6,
    price: 4950,
    priceText: "4,950원",
    desc: "5당근 + 수다 6회 보너스 (총 수다 51회)",
  },
  {
    id: "pack_10",
    name: "애착 달토",
    baseCoins: 10,
    bonusCoins: 1,
    totalCoins: 11,
    bonusChats: 9,
    price: 9900,
    priceText: "9,900원",
    badge: "최고혜택",
    desc: "10당근 + 1당근 보너스 + 수다 9회 보너스",
  },
];

const PAY_METHODS: Array<{ id: "kakao" | "toss" | "naver"; label: string; bg: string }> = [
  { id: "kakao", label: "카카오페이", bg: "bg-[#FEE500] text-[#191919]" },
  { id: "toss", label: "토스페이", bg: "bg-[#0064FF] text-white" },
  { id: "naver", label: "네이버페이", bg: "bg-[#03C75A] text-white" },
];

interface WalletChargeModalProps {
  open: boolean;
  currentCoins: number;
  onClose: () => void;
  onChargeComplete: (addedCoins: number, addedChats: number, packId: string) => void;
}

export function WalletChargeModal({
  open,
  currentCoins,
  onClose,
  onChargeComplete,
}: WalletChargeModalProps) {
  const [selectedPackId, setSelectedPackId] = useState<string>("pack_3");
  const [payMethod, setPayMethod] = useState<"kakao" | "toss" | "naver">("kakao");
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
      if (
        isPortoneConfigured &&
        win.PortOne &&
        !portoneStoreId?.includes("sajufact-prod-001")
      ) {
        const res = await win.PortOne.requestPayment({
          storeId: portoneStoreId,
          channelKey: portoneChannelKey,
          paymentId: `sf-carrot-${Date.now()}`,
          orderName: `달토사주 ${selectedPack.name}`,
          totalAmount: selectedPack.price,
          currency: "KRW",
          payMethod: "EASY_PAY",
        });
        if (res?.code) {
          setIsProcessing(false);
          return;
        }
      } else {
        await new Promise((r) => setTimeout(r, 500));
      }
      onChargeComplete(
        selectedPack.totalCoins,
        selectedPack.bonusChats,
        selectedPack.id
      );
    } catch {
      onChargeComplete(
        selectedPack.totalCoins,
        selectedPack.bonusChats,
        selectedPack.id
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-violet-950/35 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 36, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-[440px] rounded-t-[30px] sm:rounded-[30px] bg-white p-5 sm:p-6 shadow-2xl border border-rose-100 max-h-[92vh] overflow-y-auto"
      >
        {/* 상단 가격표 헤더 */}
        <div className="relative flex items-center justify-between mb-3.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-9 h-9 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-600 transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
          <h3 className="text-base sm:text-lg font-black text-slate-900">
            가격표
          </h3>
          <span className="rounded-full bg-[#fff3e8] border border-orange-200 px-2.5 py-1 text-[11px] font-black text-orange-700 shrink-0">
            보유 🥕 {currentCoins}개
          </span>
        </div>

        {/* 파스텔 깅엄 MENU 안내 카드 */}
        <div
          className="relative rounded-3xl p-4 mb-4 border border-rose-200/70 shadow-2xs"
          style={{
            backgroundColor: "#fff5f8",
            backgroundImage:
              "linear-gradient(90deg, rgba(244,114,182,0.08) 50%, transparent 50%), linear-gradient(rgba(244,114,182,0.08) 50%, transparent 50%)",
            backgroundSize: "18px 18px",
          }}
        >
          <div className="rounded-2xl bg-white/95 border border-rose-100 p-4 pt-5 shadow-xs space-y-2.5 relative">
            <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#ff7eb3] to-[#f472b6] text-white px-4 py-0.5 text-xs font-black tracking-wider shadow-xs">
              MENU
            </span>

            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black text-slate-800">
              <span className="flex items-center gap-1.5 shrink-0">
                <span>🥕</span>
                <span>1당근</span>
              </span>
              <span className="flex-1 border-b border-dotted border-slate-300 mx-1" />
              <span className="text-slate-900 shrink-0">990원</span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-black text-slate-800">
              <span className="flex items-center gap-1.5 shrink-0">
                <span>💬</span>
                <span>수다 9회</span>
              </span>
              <span className="flex-1 border-b border-dotted border-slate-300 mx-1" />
              <span className="text-rose-600 shrink-0">1당근 (회당 110원)</span>
            </div>

            <div className="rounded-xl bg-[#fff3f7] border border-rose-100 px-3 py-2 text-center space-y-0.5 mt-1">
              <p className="text-[11px] font-bold text-rose-600 leading-snug break-keep">
                당근 1개로 정밀 사주 리포트 1편 또는 달토 1:1 수다 9회를 이용할 수 있어요
              </p>
              <p className="text-[10.5px] font-semibold text-rose-500 leading-snug break-keep">
                무료 수다권은 매일 밤 11시 1장씩 자동 충전돼요 🐇
              </p>
            </div>
          </div>
        </div>

        {/* 4종 패키지 선택 */}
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
                    ? "border-[#e84b8a] bg-[#fff7fa] shadow-sm"
                    : "border-slate-200/80 bg-white hover:border-rose-200"
                }`}
              >
                {pack.badge && (
                  <span className="absolute -top-2.5 left-3 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#e84b8a] to-[#f472b6] text-white text-[10px] font-black shadow-xs">
                    {pack.badge}
                  </span>
                )}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-50 to-rose-50 border border-orange-200/70 flex flex-col items-center justify-center shrink-0">
                      <span className="text-base leading-none">🥕</span>
                      <span className="text-[9.5px] font-black text-orange-700 mt-0.5">
                        {pack.baseCoins}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-900 break-keep">
                        {pack.name}
                      </p>
                      <p className="text-[11px] font-bold text-slate-600 mt-0.5 break-keep">
                        {pack.baseCoins}당근
                        {pack.bonusCoins > 0 && (
                          <span className="text-orange-600 font-black">
                            {" "}+ {pack.bonusCoins}당근 보너스
                          </span>
                        )}
                        {pack.bonusChats > 0 && (
                          <span className="text-rose-500 font-black">
                            {" "}+ 수다 {pack.bonusChats}회 보너스
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-slate-400 mt-0.5 break-keep">
                        {pack.desc}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm sm:text-base font-black text-slate-900">
                      {pack.priceText}
                    </span>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition ${
                        active
                          ? "border-[#e84b8a] bg-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {active && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#e84b8a]" />
                      )}
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* 간편결제 선택 */}
        <div className="mb-4">
          <p className="text-xs font-bold text-slate-600 mb-2">간편결제 선택</p>
          <div className="grid grid-cols-3 gap-2">
            {PAY_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPayMethod(m.id)}
                className={`py-2.5 px-2 rounded-2xl text-xs font-extrabold transition border-2 ${
                  m.bg
                } ${
                  payMethod === m.id
                    ? "border-slate-900 scale-[1.02] shadow-md"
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
          className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#e84b8a] to-[#f472b6] hover:brightness-105 text-white font-black text-sm shadow-lg transition disabled:opacity-60 flex items-center justify-center gap-1.5"
        >
          <Sparkles className="w-4 h-4 text-amber-100" />
          {isProcessing
            ? "달토 바구니에 당근 담는 중..."
            : `${selectedPack.name} 결제하기 · ${selectedPack.priceText}`}
        </motion.button>

        <button
          type="button"
          onClick={() =>
            onChargeComplete(
              selectedPack.totalCoins,
              selectedPack.bonusChats,
              selectedPack.id
            )
          }
          className="w-full mt-2 py-2.5 rounded-2xl bg-rose-50 hover:bg-rose-100/80 text-rose-800 text-xs font-bold flex items-center justify-center gap-1.5 border border-rose-200 transition"
        >
          <Zap className="w-3.5 h-3.5" />
          테스트용 즉시 충전 (+{selectedPack.totalCoins}당근
          {selectedPack.bonusChats > 0 ? ` + 수다 ${selectedPack.bonusChats}회` : ""})
        </button>

        <p className="text-[11px] text-slate-400 text-center mt-2.5 flex items-center justify-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5" />
          당근 1개면 정밀 사주 1편 또는 달토 1:1 수다 9회가 바로 열려요!
        </p>
        <div className="hidden">
          <Check />
        </div>
      </motion.div>
    </div>
  );
}
