import { Suspense } from "react";
import { ChargeCompleteClient } from "@/components/ChargeCompleteClient";

export default function ChargeCompletePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-b from-[#fdf6f0] via-[#fdf4fc] to-[#fff9f3] flex items-center justify-center p-4">
          <div className="rounded-3xl bg-white/90 border border-violet-100 px-6 py-8 text-center shadow-sm">
            <p className="font-serif text-sm font-black text-[#2b2242]">
              당근 충전 상태를 확인하는 중...
            </p>
          </div>
        </div>
      }
    >
      <ChargeCompleteClient />
    </Suspense>
  );
}
